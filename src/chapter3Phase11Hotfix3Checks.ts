import { readFileSync } from "node:fs";
import { FLOOR10_CONFIG } from "./game/chapter3/floor10/floor10Config";
import { FLOOR10_ENDING_LAYOUT } from "./game/chapter3/floor10/floor10EndingLayout";
import { UNIT3_FLOOR10_REVIVE_LINES, unit3Floor10ReviveLine } from "./data/chapter3/floor10Stories";
import {
  GAVEL_IMPACT_HIT_VFX, GRID_ATTACK_VFX, LUNCHBOX_BURST_HIT_VFX, TAEGEUK_FLAG_HIT_VFX, FOUNTAIN_PEN_INK_HIT_VFX, UIBYEONG_HWANDO_SLASH_VFX,
  WEAPON_SKIN_ATTACK_VFX, resolveWeaponAttackVfxId,
} from "./game/combat/attackVfxDefinitions";
import { getItemDefinition } from "./game/inventory/itemDefinitions";

/**
 * Phase 11 hotfix 3 checks: the encounter map layer order, the battle BGM volume after the shatter (P1–2 and P3
 * the same), the six revive lines with the player name, the souls removed before 루나's line, the section skips
 * (credits not skippable), the epilogue foot lines / HQ zoom ×1.2, and the weapon-skin → hit VFX table.
 */
function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`[chapter3Phase11Hotfix3Checks] ${message}`);
}
const src = (path: string) => readFileSync(`${process.cwd()}/src/${path}`, "utf8");

export function runChapter3Phase11Hotfix3Checks() {
  const screen = src("game/chapter3/floor10/Unit3Floor10Screen.tsx");
  const ending = src("game/chapter3/floor10/Floor10Ending.tsx");
  const css = src("game/chapter3/floor10/unit3Floor10.css");
  const dungeon = src("screens/DungeonScreen/DungeonScreen.tsx");

  // 1 · encounter map: mid · foreground · ground · party
  const enc = screen.slice(screen.indexOf('{v.scene === "encounter" && ('), screen.indexOf("{/* ---------------- boss field"));
  const order = ["final.mid", "final.foreground", "final.ground", "v.encWalk && ENC_ORDER"].map((k) => enc.indexOf(k));
  assert(order.every((i) => i > 0) && order.every((v, i) => i === 0 || v > order[i - 1]), "encounter: foreground right behind the ground, party in front");

  // 2 · boss BGM volume
  const B = FLOOR10_CONFIG.bgm;
  assert(B.battleVolume > B.sceneVolume && B.battleVolume <= 1 && B.battleVolume * 0.891 <= 1, "battle volume above the scene volume, never above 1");
  assert(/onShatter: \(\) => \{ sfx\("screenShatter"\); setBgmBaseVolume\("unit3-boss12", FLOOR10_CONFIG\.bgm\.battleVolume/.test(screen), "P1–2 BGM rises at the shatter (same element, no restart)");
  assert(!/volume: 0\.42/.test(screen) && (screen.match(/playBgm\("unit3-boss3", undefined, \{ loop: true, volume: FLOOR10_CONFIG\.bgm\.battleVolume/g) ?? []).length === (screen.match(/playBgm\("unit3-boss3"/g) ?? []).length
    && (screen.match(/playBgm\("unit3-boss3"/g) ?? []).length === 4, "P3 uses the same battle volume on every path (final release hotfix: + the Phase 3 checkpoint start)");
  assert(/bgm\("unit3-boss12", 200, \{ fadeInMs: 1800 \}\);/.test(screen), "before the shatter the encounter keeps the old volume");
  // hotfix 4: the white space now plays its own seamless loop asset — still at the scene volume / white-space level
  assert(/bgm\(FLOOR10_CONFIG\.bgm\.whiteSpaceTrack, 0, \{ level: FLOOR10_CONFIG\.bgm\.whiteSpaceLevel/.test(screen), "white space BGM at the scene volume");

  // 3 · revive lines
  const expected: Record<string, string> = {
    luna: "일어나, 하늘! 모두가 너를 믿고 있어!", theo: "아직입니다, 하늘! 제가 지원하겠습니다!", aron: "하늘, 여기서 멈출 순 없습니다!",
    kaiden: "아직 포기하기엔 이르다!", kapp: "아직 할 수 있어요, 하늘!", deneb: "하늘, 당신을 믿습니다!",
  };
  assert(Object.keys(UNIT3_FLOOR10_REVIVE_LINES).length === 6, "six revive lines");
  for (const [ally, text] of Object.entries(expected)) assert(unit3Floor10ReviveLine(ally as keyof typeof UNIT3_FLOOR10_REVIVE_LINES, "하늘") === text, `revive line ${ally}`);
  assert(unit3Floor10ReviveLine("luna", "$&{playerName}") === "일어나, $&{playerName}! 모두가 너를 믿고 있어!", "plain interpolation (no regex replacement patterns, no recursion)");
  assert(/playerName=\{playerName\} onClick=/.test(screen) && /data-testid="u3f10-revive-text"/.test(screen), "the overlay shows the line with the saved player name");

  // 4 · souls
  assert(/\.u3f10-soul\.is-ending\.is-fading \{[^}]*animation: u3f10-soul-vanish/.test(css) && /@keyframes u3f10-soul-vanish \{ from \{ opacity: 1;[^}]*\} to \{ opacity: 0;/.test(css), "the fade replaces the fill-mode map-in animation and ends at 0");
  assert(/map\.removed\.includes\(i\) \? null/.test(ending) && ending.indexOf("await Promise.all(fades);") < ending.indexOf('await say("endB3");'), "faded souls are removed; 루나's line waits for all of them");

  // 5 · skip sections
  assert(/if \(p === "common"\) return \(\) => playStory\(\);/.test(ending) && /if \(p === "map"\) return \(\) => playCredits\(\);/.test(ending), "disappearance → story → credits");
  assert(/const canSkip = \(part === "common" \|\| part === "map" \|\| \(part === "epilogue" && epiSectionView < 4\)\);/.test(ending) && /\{canSkip && <button/.test(ending), "no skip button in the credits, the world lines or the closing screen");
  assert(/skipLockUntil\.current = now \+ \d+/.test(ending), "a double click skips one section only");
  assert(/void runEnding\(ending, "story"\);/.test(screen), "the boss-defeat skip enters the ending story");
  assert((ending.match(/playEpilogue\([234]\);/g) ?? []).length === 3, "each epilogue section hands over to the next");

  // 6 · epilogue
  const E = FLOOR10_ENDING_LAYOUT.epilogue;
  // hotfix 4 moved them up once more, onto the golden edge above the dark-blue strip (ground rows 929–940)
  assert(E.office.kapp.feetY >= 929 && E.office.kapp.feetY <= 940 && E.office.aron.feetY >= 929 && E.office.aron.feetY <= 940, "office feet on the golden floor edge (ground rows 929–940)");
  assert(E.cinema.feetY >= 933 && E.cinema.feetY <= 959, "cinema feet on the sidewalk paving");
  assert(E.hq.feetY < 1012 && E.hq.feetY > 961, "HQ feet moved up onto the pavement");
  assert(Math.abs(E.hq.camDeneb.zoom - 1.6 * 1.2) < 1e-9 && Math.abs(E.hq.camGate.zoom - 1.6 * 1.2) < 1e-9, "HQ camera zoom = hotfix 2 × 1.2");
  const half = 960 / E.hq.camGate.zoom;
  const xs = [...Object.values(E.hq.gate), E.hq.deneb.x, E.hq.kaiden.x];
  assert(xs.every((x) => x - 40 > E.hq.camGate.x - half && x + 40 < E.hq.camGate.x + half), "HQ: all six inside the gate framing");
  assert(E.hq.kaiden.from < E.hq.camDeneb.x - 960 / E.hq.camDeneb.zoom, "카이든 starts outside the first framing (walks in from the left)");

  // 7 · weapon VFX
  const want: Record<string, string> = {
    "weapon-uibyeong-hwando": UIBYEONG_HWANDO_SLASH_VFX.id, "weapon-learning-fountain-pen": FOUNTAIN_PEN_INK_HIT_VFX.id,
    "weapon-taegeuk-flag": TAEGEUK_FLAG_HIT_VFX.id, "weapon-lunchbox-bomb": LUNCHBOX_BURST_HIT_VFX.id, "weapon-constitution-gavel": GAVEL_IMPACT_HIT_VFX.id,
  };
  for (const [weapon, vfx] of Object.entries(want)) {
    assert(getItemDefinition(weapon)?.type === "weaponSkin", `${weapon} exists`);
    assert(WEAPON_SKIN_ATTACK_VFX[weapon] === vfx && resolveWeaponAttackVfxId(weapon, getItemDefinition(weapon)?.attackVfxId) === vfx, `${weapon} → ${vfx}`);
  }
  assert(resolveWeaponAttackVfxId("weapon-unknown", null) === "fire-attack" && resolveWeaponAttackVfxId(null) === "fire-attack", "unknown skins fall back to the default VFX");
  const sizes: Record<string, [number, number, number]> = { "fountain-pen-ink-hit": [1024, 1024, 16], "taegeuk-flag-hit": [1024, 1024, 16], "lunchbox-burst-hit": [1024, 1024, 16], "gavel-impact-hit": [1024, 768, 12] };
  for (const spec of Object.values(GRID_ATTACK_VFX)) {
    const [w, h, n] = sizes[spec.id];
    const png = readFileSync(`${process.cwd()}/public/assets/combat/vfx/${spec.assetFile}`);
    assert(png.readUInt32BE(16) === w && png.readUInt32BE(20) === h, `${spec.assetFile} is ${w}×${h}`);
    assert(spec.cols * spec.frameWidth === w && spec.rows * spec.frameHeight === h && spec.frameCount === n && spec.fps === 24 && spec.hitFrame < spec.frameCount, `${spec.id} grid / frames / fps`);
  }
  assert(/GRID_ATTACK_VFX\[attackVfxId\]/.test(dungeon) && /<GridAttackVfx key=\{gridAttackVfx\.key\}/.test(dungeon), "the 3D dungeon plays the grid VFX once per attack");
  assert(/const grid = GRID_ATTACK_VFX\[vfxId\];/.test(screen) && /sheet\.meta\.hitFrame/.test(screen), "Floor 10 uses the same table and the sheet's own hit frame");
}
