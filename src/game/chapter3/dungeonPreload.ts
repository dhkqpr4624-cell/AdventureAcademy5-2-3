import { getItemDefinition } from "../inventory/itemDefinitions";
import { GRID_ATTACK_VFX, resolveWeaponAttackVfxId } from "../combat/attackVfxDefinitions";

/**
 * Phase 3 hotfix: base-camp preloading of what a dungeon entry needs, in priority order —
 *   1. the dungeon screen code chunk (lazy-loaded by App),
 *   2. the Gyeongseong street assets (building meshes + textures, road tiles; parsed once and cached for the
 *      session by GyeongseongEnvironment),
 *   3. the monster images of the floors that can currently be entered,
 *   4. the equipped weapon's attack VFX sheet,
 *   5. the story illustrations of floors whose story is still running (download only — decoded at entry).
 *      Before, Floor 2 started downloading ~15 MB of illustrations at the moment of entry, competing with the
 *      street models for bandwidth.
 * It starts a few seconds after the camp is shown and only runs in idle time, one asset at a time, so NPC talk,
 * the shop and popups stay responsive. Nothing is preloaded on the title screen or during the intro.
 * Everything goes through the normal browser / module caches, so a later dungeon entry simply finds it ready;
 * leaving the camp stops scheduling (in-flight loads finish and stay cached).
 */
const WEAPON_VFX_FILES: Readonly<Record<string, string>> = {
  "fire-attack": "fire-attack.png",
  "water-thunderbolt": "water-blade-slash.png",
  "ink-brush-attack": "ink-brush-attack.png",
  "powerful-impact": "powerful-impact.png",
  "uibyeong-hwando-slash": "uibyeong-hwando-slash.png",
  "independence-rifle-hit": "independence-rifle-hit.png",
  ...Object.fromEntries(Object.values(GRID_ATTACK_VFX).map((spec) => [spec.id, spec.assetFile])),
};
const UNIT3_FLOOR_MONSTERS: Readonly<Record<string, readonly string[]>> = {
  "unit3-floor-1": ["unit3-inked-treaty-document", "unit3-informant-shadow", "unit3-residency-general-watcher"],
  "unit3-floor-2": ["unit3-f2-sycophant", "unit3-f2-informing-shadow", "unit3-f2-ito-phantom"],
  "unit3-floor-3": ["unit3-f3-kenpei", "unit3-f3-governor-watcher"],
  "unit3-floor-5": ["unit3-f5-censorship-ink", "unit3-f5-watching-sunsa", "unit3-f5-imperial-pursuer"],
  "unit3-floor-6": ["unit3-f6-name-change-register", "unit3-f6-assimilation-enforcer"],
  "unit3-floor-8": ["unit3-f8-trusteeship-hand", "unit3-f8-parallel-38"],
  "unit3-floor-9": ["unit3-f9-armed-black-figure", "unit3-f9-shadow-of-shellfire"],
};
const preloadedImages = new Set<string>();

function preloadImage(url: string, decode = true): Promise<void> {
  if (preloadedImages.has(url) || typeof Image === "undefined") return Promise.resolve();
  preloadedImages.add(url);
  return new Promise((resolve) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => { if (!decode) { resolve(); return; } void (image.decode?.() ?? Promise.resolve()).catch(() => undefined).finally(resolve); };
    image.onerror = () => { preloadedImages.delete(url); resolve(); };
    image.src = url;
  });
}

const whenIdle = () => new Promise<void>((resolve) => {
  const idle = (window as Window & { requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number }).requestIdleCallback;
  if (idle) idle(() => resolve(), { timeout: 1500 }); else window.setTimeout(resolve, 200);
});

/** Starts the preload after `delayMs`; returns a cancel function (call it when leaving the base camp). */
export function scheduleUnit3DungeonPreload(enterableFloorIds: readonly string[], equippedWeaponSkinId: string | null, storyFloorIds: readonly string[] = [], delayMs = 2500): () => void {
  let cancelled = false;
  const timer = window.setTimeout(() => { void run(); }, delayMs);
  const run = async () => {
    const steps: (() => Promise<unknown>)[] = [
      () => import("../../screens/DungeonScreen/DungeonScreen"),
      () => import("../../three/dungeon/gyeongseong/GyeongseongEnvironment").then((module) => module.preloadGyeongseongAssets()),
      () => import("../monster/monsterDefinitions").then(async ({ getMonsterVisualDefinition }) => {
        for (const floorId of enterableFloorIds) {
          for (const monsterId of UNIT3_FLOOR_MONSTERS[floorId] ?? []) {
            if (cancelled) return;
            try { await preloadImage(getMonsterVisualDefinition(monsterId).image); } catch { /* unknown id: skip */ }
          }
        }
      }),
      async () => {
        const weapon = equippedWeaponSkinId ? getItemDefinition(equippedWeaponSkinId) : null;
        const file = weapon?.type === "weaponSkin" ? WEAPON_VFX_FILES[resolveWeaponAttackVfxId(weapon.id, weapon.attackVfxId)] : undefined;
        if (file) await preloadImage(`${import.meta.env.BASE_URL}assets/combat/vfx/${file}`);
      },
      async () => {
        const urls: string[] = [];
        if (storyFloorIds.includes("unit3-floor-1")) urls.push(...(await import("./Unit3Floor1Stage")).UNIT3_FLOOR1_STAGE_IMAGE_URLS);
        if (storyFloorIds.includes("unit3-floor-2")) urls.push(...(await import("./Unit3Floor2Stage")).UNIT3_FLOOR2_STAGE_IMAGE_URLS);
        // Phase 4: Floor 3 story illustrations + every event-map layer, standing and VFX sheet (download only).
        if (storyFloorIds.includes("unit3-floor-3")) {
          urls.push(...(await import("./Unit3Floor3Stage")).UNIT3_FLOOR3_STAGE_IMAGE_URLS);
          urls.push(...(await import("./eventMap/Unit3Floor3EventMap")).U3EM_IMAGE_URLS);
        }
        // Phase 6: Floor 5 illustrations, records, standing and portraits (download only) + its story SFX.
        if (storyFloorIds.includes("unit3-floor-5")) {
          const stage = await import("./Unit3Floor5Stage");
          urls.push(...stage.UNIT3_FLOOR5_STAGE_IMAGE_URLS, ...stage.UNIT3_FLOOR5_PORTRAIT_URLS);
          (await import("./floor5Sfx")).preloadUnit3Floor5Sfx();
        }
        // Phase 7: Floor 6 illustrations, records, portraits and the hideout event map (download only) + its SFX.
        if (storyFloorIds.includes("unit3-floor-6")) {
          const stage = await import("./Unit3Floor6Stage");
          urls.push(...stage.UNIT3_FLOOR6_STAGE_IMAGE_URLS, ...stage.UNIT3_FLOOR6_PORTRAIT_URLS);
          urls.push(...(await import("./eventMap/Unit3Floor6EventMap")).UNIT3_FLOOR6_EVENT_MAP_IMAGE_URLS);
          (await import("./floor6Sfx")).preloadUnit3Floor6Sfx();
        }
        // Phase 9: Floor 8 illustrations, records, maps and portraits (download only) + its SFX.
        if (storyFloorIds.includes("unit3-floor-8")) {
          const stage = await import("./Unit3Floor8Stage");
          urls.push(...stage.UNIT3_FLOOR8_STAGE_IMAGE_URLS, ...stage.UNIT3_FLOOR8_PORTRAIT_URLS);
          (await import("./floor8Sfx")).preloadUnit3Floor8Sfx();
        }
        // Phase 10: Floor 9 illustrations, maps and portraits (download only) + its SFX.
        if (storyFloorIds.includes("unit3-floor-9")) {
          const stage = await import("./Unit3Floor9Stage");
          urls.push(...stage.UNIT3_FLOOR9_STAGE_IMAGE_URLS, ...stage.UNIT3_FLOOR9_PORTRAIT_URLS);
          (await import("./floor9Sfx")).preloadUnit3Floor9Sfx();
        }
        for (const url of urls) {
          if (cancelled) return;
          await whenIdle();
          await preloadImage(url, false);
        }
      },
    ];
    // Phase 5: Floor 4 (event map + defense, every entry) — its screen chunk first, then its images (download
    // only; the screen decodes the event-map set at entry) and the SFX files.
    // Phase 6: Floor 4 goes first only while its story is the current one (otherwise after the other floors).
    if (enterableFloorIds.includes("unit3-floor-4")) steps[storyFloorIds.includes("unit3-floor-4") ? "unshift" : "push"](async () => {
      const module = await import("./floor4/Unit3Floor4Screen");
      const urls = storyFloorIds.includes("unit3-floor-4") ? module.U4_ALL_PRELOAD_URLS : module.U4_IMAGE_URLS;
      for (const url of urls) {
        if (cancelled) return;
        await whenIdle();
        await preloadImage(url, false);
      }
      const { preloadUnit3SfxFile } = await import("../audio/chapter3ProceduralSfx");
      Object.values(module.U4_SFX).forEach((url) => void preloadUnit3SfxFile(url));
    });
    for (const step of steps) {
      if (cancelled) return;
      await whenIdle();
      if (cancelled) return;
      await step().catch(() => undefined);
    }
  };
  return () => { cancelled = true; window.clearTimeout(timer); };
}
