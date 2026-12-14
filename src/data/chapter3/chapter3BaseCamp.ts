import type { BaseCampMapDefinition, BaseCampNpcView } from "../../types/baseCamp";
import { BASECAMP_TRAM, CHAPTER3_ASSETS, CHAPTER3_MAP_SIZE } from "./chapter3Assets";
import { CHAPTER3_STAGE_SPRITES, STAGE_SPRITE_SCALE, type Chapter3ActorId } from "./chapter3Actors";
import kaidenStanding from "../../assets/story/npcs/chapter3/kaiden/standing_L.png";
import kaidenBlink from "../../assets/story/npcs/chapter3/kaiden/blink_L.png";

/**
 * Unit 3 base camp (arrival only in Phase 1). Layer order:
 * sky → cloud (loop) → background → foreground → dungeon entrance (scenery, not clickable) → NPC → tram → ground.
 */
export const CHAPTER3_BASE_CAMP_MAP: BaseCampMapDefinition = {
  id: "chapter3-base-camp",
  worldWidth: CHAPTER3_MAP_SIZE.width,
  worldHeight: CHAPTER3_MAP_SIZE.height,
  layers: {
    sky: CHAPTER3_ASSETS.sky,
    background: CHAPTER3_ASSETS.basecamp.background,
    foreground: CHAPTER3_ASSETS.basecamp.foreground,
    dungeonEntrance: CHAPTER3_ASSETS.basecamp.dungeonEntrance,
    ground: CHAPTER3_ASSETS.basecamp.ground,
  },
  cloudLoop: { src: CHAPTER3_ASSETS.basecamp.cloud, speed: 12 },
  tram: { src: CHAPTER3_ASSETS.basecamp.tram, ...BASECAMP_TRAM, crossingSeconds: 12.5,
    // Phase 3 hotfix: shorter, still random gaps so students notice the tram — first pass 4–8 s after entering
    // the camp, then 12–22 s after the car has fully left the screen (a pass itself takes 12.5 s).
    firstDelaySeconds: [4, 8], intervalSeconds: [12, 22] },
  // Phase 4: supplied 12-frame portal loop (8 fps). Only the animated 338×199 region (frame coordinates) is drawn
  // over the static entrance PNG — see DungeonEntranceAnimation.
  dungeonEntranceAnimation: {
    strip: `${import.meta.env.BASE_URL}assets/chapter3/maps/basecamp/dungeon-entrance-loop-strip.png`,
    frames: 12, fps: 8, region: { x: 661, y: 551, w: 338, h: 199 },
  },
  focusPoints: {
    campCenter: { id: "campCenter", x: 836, y: 470.5, zoom: 1 },
  },
  // Phase 2: interactions are Unit 3 hitboxes (see CHAPTER3_BASE_CAMP_HITBOXES), not Unit 2 regions.
  interactionRegions: [],
};

export const CHAPTER3_BASE_CAMP_FOOT_Y = 772;

const idle = (standingImage: string, blinkSpriteSheet = standingImage, blinkFrameCount = 1) => ({
  standingImage, blinkSpriteSheet, blinkFrameCount, blinkFrameDurationMs: 200, minBlinkIntervalMs: 5000, maxBlinkIntervalMs: 10000,
});

function placement(id: Chapter3ActorId, x: number) {
  const sprite = CHAPTER3_STAGE_SPRITES[id];
  // Whole pixels: the blink sheet is positioned in px steps of this width, so a fractional width
  // (600 × 0.3 = 180.00000000000003) would shift the frames by sub-pixels.
  const width = Math.round(sprite.frameWidth * STAGE_SPRITE_SCALE);
  const height = Math.round(sprite.frameHeight * STAGE_SPRITE_SCALE);
  return { x: Math.round(x - sprite.cx * width), y: Math.round(CHAPTER3_BASE_CAMP_FOOT_Y - sprite.foot * height), width, height };
}

/**
 * Supply crates (shop npc.png, 1568x1003; visible pixels 161..1524 x 31..979) standing on the ground line.
 * Phase 2 hotfix: shown 2× larger (scale 0.0844 → 0.1688, ratio kept) and moved slightly right so the
 * visible crates (≈1205–1435) stay clear of Kaiden (visible ≈1059–1171).
 */
const SUPPLY_SCALE = 0.1688;
const SUPPLY_CENTER_X = 1320;
const supplyPlacement = {
  x: Math.round(SUPPLY_CENTER_X - (842 / 1568) * 1568 * SUPPLY_SCALE),
  y: Math.round(CHAPTER3_BASE_CAMP_FOOT_Y - (979 / 1003) * 1003 * SUPPLY_SCALE),
  width: Math.round(1568 * SUPPLY_SCALE),
  height: Math.round(1003 * SUPPLY_SCALE),
};

export type Chapter3CampTargetId = "deneb" | "kaiden" | "supply" | "dungeonEntrance" | "kaf" | "luna" | "aron" | "theo";
type CampBox = { x: number; y: number; width: number; height: number };

/**
 * Click/hover hitboxes in map pixels, fitted to the visible pixels of each sprite (PNG bounding boxes),
 * not to the transparent frame. The dungeon entrance box is the bounding box of the gate layer.
 */
export function createChapter3BaseCampHitboxes(npcs: readonly BaseCampNpcView[]): Record<Exclude<Chapter3CampTargetId, "kaf" | "luna" | "aron" | "theo">, CampBox> & { kaf?: CampBox; luna?: CampBox; aron?: CampBox; theo?: CampBox } {
  const box = (id: string, left: number, right: number, top: number, bottom: number) => {
    const placement = npcs.find((npc) => npc.id === id)!.placement;
    return {
      x: placement.x + placement.width * left,
      y: placement.y + placement.height * top,
      width: placement.width * (right - left),
      height: placement.height * (bottom - top),
    };
  };
  return {
    deneb: box("deneb", 0.14, 0.86, 0.054, 0.974),
    kaiden: box("kaiden", 0.2, 0.83, 0.033, 0.959),
    supply: box("supply", 161 / 1568, 1524 / 1568, 31 / 1003, 979 / 1003),
    dungeonEntrance: { x: 629, y: 312, width: 401, height: 457 },
    // Phase 4: 카프 (after the Floor 3 rescue) — kapp standing_R visible pixels 32..379 × 132..681 of 400×700.
    ...(npcs.some((npc) => npc.id === "kaf") ? { kaf: box("kaf", 32 / 400, 379 / 400, 132 / 700, 681 / 700) } : {}),
    // Phase 5: 루나 (after Floor 4) — chapter3 luna standing_L visible pixels 112..517 × 51..667 of 600×700.
    ...(npcs.some((npc) => npc.id === "luna") ? { luna: box("luna", 112 / 600, 517 / 600, 51 / 700, 667 / 700) } : {}),
    // Phase 8 Hotfix 1: 아론 (chapter2 standing_R visible 37..383 × 96..687 of 400×700) · 테오 (chapter3 standing_R 129..459 × 102..665 of 600×700)
    ...(npcs.some((npc) => npc.id === "aron") ? { aron: box("aron", 37 / 400, 383 / 400, 96 / 700, 687 / 700) } : {}),
    ...(npcs.some((npc) => npc.id === "theo") ? { theo: box("theo", 129 / 600, 459 / 600, 102 / 700, 665 / 700) } : {}),
  };
}

/**
 * NPCs at the base camp after the intro: Deneb and Kaiden on either side of the entrance, plus the supply
 * crates ("보급물품") that open the existing shop. The player is the viewer (first person) and is not drawn.
 */
export const CHAPTER3_BASE_CAMP_KAF_X = 405;
/** Phase 5: right of the supply crates (visible ≈1504–1625; crates end ≈1435), facing the camp centre. */
export const CHAPTER3_BASE_CAMP_LUNA_X = 1565;
/**
 * Phase 8 Hotfix 1: after a successful Floor 7, 아론 and 테오 stand at the camp as two separate NPCs in their
 * original Adventure Academy outfits (the intro / chapter standings, same body scale and ground line as every
 * camp NPC), left of 카프 (visible ≈ 78–182 and ≈ 219–318; 카프 from ≈ 353). Clickable like the others.
 */
export const CHAPTER3_BASE_CAMP_ARON_X = 130;
export const CHAPTER3_BASE_CAMP_THEO_X = 270;
/** `aron` / `theo` default to `aronTheo` (Phase 10: the Floor 9 return scene shows 테오 before 아론). */
export function createChapter3BaseCampNpcs(options: { kaf?: boolean; luna?: boolean; aronTheo?: boolean; aron?: boolean; theo?: boolean } = {}): BaseCampNpcView[] {
  const aron = options.aron ?? options.aronTheo, theo = options.theo ?? options.aronTheo;
  return [
    ...(aron ? [
      { id: "aron", displayName: "아론", displayRole: "정예 요원", placement: placement("aron", CHAPTER3_BASE_CAMP_ARON_X), idle: idle(CHAPTER3_STAGE_SPRITES.aron.images.R!) },
    ] : []),
    ...(theo ? [
      { id: "theo", displayName: "테오", displayRole: "보급 담당", placement: placement("theo", CHAPTER3_BASE_CAMP_THEO_X),
        idle: { ...idle(CHAPTER3_STAGE_SPRITES.theo.images.R!, CHAPTER3_STAGE_SPRITES.theo.blink!.images.R!, CHAPTER3_STAGE_SPRITES.theo.blink!.frames), blinkFrameDurationMs: CHAPTER3_STAGE_SPRITES.theo.blink!.frameMs } },
    ] : []),
    // Phase 4: 카프 joins after the Floor 3 rescue — her original Adventure Academy outfit (Chapter 2 standing_R),
    // left of 데네브, facing the camp centre. No blink sheet exists for this standing, so she idles without one.
    ...(options.kaf ? [{ id: "kaf", displayName: "카프", displayRole: "부지휘관", placement: placement("kapp", CHAPTER3_BASE_CAMP_KAF_X),
      idle: idle(CHAPTER3_STAGE_SPRITES.kapp.images.R!) }] : []),
    { id: "deneb", displayName: "데네브", displayRole: "지휘관", placement: placement("deneb", 545),
      idle: idle(`${import.meta.env.BASE_URL}assets/npcs/chapter2/deneb/standing_R.png`, `${import.meta.env.BASE_URL}assets/npcs/chapter2/deneb/blink_R.png`, 7) },
    { id: "kaiden", displayName: "카이든", displayRole: "지휘관", placement: placement("kaiden", 1115), idle: idle(kaidenStanding, kaidenBlink, 4) },
    // Phase 5: 루나 joins after Floor 4 as 정찰요원 — Adventure Academy outfit (chapter3 standing + 4-frame blink).
    ...(options.luna ? [{ id: "luna", displayName: "루나", displayRole: "정찰요원", placement: placement("luna", CHAPTER3_BASE_CAMP_LUNA_X),
      idle: { ...idle(CHAPTER3_STAGE_SPRITES.luna.images.L!, CHAPTER3_STAGE_SPRITES.luna.blink!.images.L!, CHAPTER3_STAGE_SPRITES.luna.blink!.frames), blinkFrameDurationMs: CHAPTER3_STAGE_SPRITES.luna.blink!.frameMs } }] : []),
    { id: "supply", displayName: "보급물품", displayRole: "상점", nameTagVariant: "shop", placement: supplyPlacement, idle: idle(`${import.meta.env.BASE_URL}assets/chapter3/floor1/shop/supply-crates.png`) },
  ];
}
