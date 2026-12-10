import { HIDEOUT_MAP, HIDEOUT_POSES, HIDEOUT_RESTING, hideoutRestingBox } from "../eventMap/provisionalGovernmentHideout";
import { U3EM_POSES } from "../eventMap/Unit3Floor3EventMap";
import { poseWidth, type EventMapPose } from "../eventMap/eventMapActor";
import { ESCAPE_MAP, LIBERATION_MAP, clampCamera } from "./parallaxConfig";

/**
 * Phase 8 · Floor 7 screen settings (poses, layouts, VFX specs) — data only, so the checks can test the layout
 * without rendering. Body scale = the Floor 6 hideout's (카이든 300 map px); the supplied composite PNGs are
 * drawn at 카이든's own source-px ratio (the composite's 카이든 is the same height as his standing), period
 * standings at the party's mean ratio (as the Floor 6 resting PNG) — so nobody changes size on a swap.
 */
const F7 = `${import.meta.env.BASE_URL}assets/chapter3/floor7/`;
const pose = (src: string, w: number, h: number, box: [number, number, number, number], visibleH: number, natural: "L" | "R" = "R"): EventMapPose =>
  ({ src, w, h, left: box[0], top: box[1], right: box[2], bottom: box[3], natural, visibleH });
/** map px per source px of 카이든's standing (= his composite) and of the party (mean; Floor 6 resting ratio) */
export const KAIDEN_RATIO = HIDEOUT_POSES.kaiden.visibleH / (HIDEOUT_POSES.kaiden.bottom - HIDEOUT_POSES.kaiden.top);
export const PARTY_RATIO = HIDEOUT_RESTING.scale;
/** support composites (alpha > 128 boxes measured from the supplied PNGs) */
const SUPPORT_BOX: [number, number, number, number] = [94, 22, 775, 670];
const SUPPORT_DOWN_BOX: [number, number, number, number] = [10, 129, 881, 676];
export const U3F7_POSES = {
  luna: HIDEOUT_POSES.luna,
  kaiden: HIDEOUT_POSES.kaiden,
  kaf: HIDEOUT_POSES.kaf,
  deneb: HIDEOUT_POSES.deneb,
  theoPeriod: pose(`${F7}standing/theo-period.png`, 600, 700, [139, 99, 445, 666], (666 - 99) * PARTY_RATIO),
  aronPeriod: pose(`${F7}standing/aron-period.png`, 600, 700, [137, 60, 461, 667], (667 - 60) * PARTY_RATIO),
  /** 카이든 · 아론 · 카프 (front facing: never mirrored) */
  support: pose(`${F7}standing/support-group.png`, 900, 700, SUPPORT_BOX, (SUPPORT_BOX[3] - SUPPORT_BOX[1]) * KAIDEN_RATIO),
  supportDown: pose(`${F7}standing/support-group-down.png`, 900, 700, SUPPORT_DOWN_BOX, (SUPPORT_DOWN_BOX[3] - SUPPORT_DOWN_BOX[1]) * KAIDEN_RATIO),
  /** 침묵하는 검은 인영 (Hotfix 1: the supplied Silent_Shadow_Standing, about as tall as the people) */
  figure: pose(`${F7}standing/silent-shadow-standing.png`, 400, 700, [55, 120, 347, 681], 290),
  /** 광복을 맞은 시민들 (one supplied group PNG) */
  citizens: pose(`${F7}standing/liberation-citizens.png`, 1641, 700, [27, 46, 1628, 674], (674 - 46) * PARTY_RATIO),
} satisfies Record<string, EventMapPose>;
export type U3F7PoseId = keyof typeof U3F7_POSES;
export const u3f7Width = (id: U3F7PoseId) => poseWidth(U3F7_POSES[id]);

/** 아론's bandaged leg inside the composites (source px) → offset from the composite's x / feet line (map px). */
const legOffset = (box: [number, number, number, number], leg: { x: number; y: number }) =>
  ({ dx: (leg.x - (box[0] + box[2]) / 2) * KAIDEN_RATIO, dy: (box[3] - leg.y) * KAIDEN_RATIO });
export const U3F7_LEGS = {
  support: legOffset(SUPPORT_BOX, { x: 487, y: 600 }),
  supportDown: legOffset(SUPPORT_DOWN_BOX, { x: 440, y: 573 }),
} as const;
/** where 카이든 / 아론 / 카프 stand inside the support composite (source px x) → offsets for the split (the swap
 *  itself shows them exactly where the composite drew them: no jump) */
export const U3F7_SUPPORT_SPLIT = {
  kaiden: (230 - (SUPPORT_BOX[0] + SUPPORT_BOX[2]) / 2) * KAIDEN_RATIO,
  aron: (487 - (SUPPORT_BOX[0] + SUPPORT_BOX[2]) / 2) * KAIDEN_RATIO,
  kaf: (650 - (SUPPORT_BOX[0] + SUPPORT_BOX[2]) / 2) * KAIDEN_RATIO,
} as const;
/**
 * Hotfix 1: after 카이든 has stepped away, 아론 and 카프 step apart so neither covers the other (visible bounds:
 * 아론 ≈ −114…34, 카프 ≈ 41…209; 테오 ends at −200, 루나 starts at 271). Formation units (× the map scale).
 */
export const U3F7_SUPPORT_APART = { aron: -40, kaf: 125 } as const;
/** 카이든's / 카프's heads inside the support composite (source px) → x offset and height above the feet (map px) */
const headOffset = (x: number, y: number) => ({ dx: (x - (SUPPORT_BOX[0] + SUPPORT_BOX[2]) / 2) * KAIDEN_RATIO, h: (SUPPORT_BOX[3] - y) * KAIDEN_RATIO });
export const U3F7_SUPPORT_HEADS = { kaiden: headOffset(227, 30), kaf: headOffset(655, 90) } as const;

/* ------------------------------------------------------------------ A · the Floor 6 hideout (camera fixed on the room) */
const rest = hideoutRestingBox();
export const U3F7_HIDEOUT = {
  camera: 4800,
  /** the party at the start, left of the bed (bed from ≈ 5228), right of the pillar (≤ 3891) */
  party: { deneb: 4430, kaiden: 4620, kaf: 4800, luna: 4985 },
  /** Hotfix 1: they walk in from outside the left of the screen (room view 3840…5760), all the same distance */
  entryOffset: 1300,
  /** 카이든 · 카프 walk to 아론's sides, then the composite replaces them */
  supportSides: { kaiden: 5470, kaf: 5660 },
  support: 5560,
  /** 테오 stands up next to his chair (chair ≈ 5410, left of the composite) */
  theo: 5300,
  /** resting / empty bed: the same box (same canvas, same ratio as Floor 6) */
  rest,
  emptyBed: `${F7}standing/empty-bed-chair.png`,
  heads: { theo: rest.toMap({ x: 530, y: 290 }), aron: rest.toMap({ x: 870, y: 400 }) },
  /** the entrance (the pillar doorway, left of the room) — black fog and the fading pillar */
  entranceX: 3840,
  /** 데네브's protection (Escort_Protection_Loop ×6) round the bed and the people near it */
  shield: { x: 5200, scale: 6 },
  /** collapse VFX spots (map px): wall cracks (upper wall), dust from the ceiling, a floor-edge crack on the path behind */
  cracks: [{ x: 4060, y: 260 }, { x: 4720, y: 210 }, { x: 5330, y: 250 }],
  dust: [{ x: 4290, y: 110 }, { x: 4930, y: 90 }, { x: 5520, y: 120 }],
  floorCrack: { x: 3930, y: HIDEOUT_MAP.feetY - 3 },
} as const;

/* ------------------------------------------------------------------ B · 무너지는 귀환로 (escort, parallax) */
/** formation offsets from the composite's x (moving right): 루나 front · composite centre · 테오 close · 데네브 rear */
export const U3F7_FORMATION = { luna: 360, support: 0, theo: -270, deneb: -460 } as const;
export const U3F7_ESCORT = {
  /** party (composite) x at the start and at each section end — staging positions, NOT checkpoints */
  start: 760,
  sectionEnds: [2260, 3760, 5760] as const,
  /** one correct answer walks this far (never past the section end) */
  step: 500,
  /** supported walking pace for everyone (map px / s) */
  speed: 170,
  /** the exit (chains across the path) and the walk-out after the success */
  exitX: 6360,
  walkOut: 7350,
  /** camera aims between the centre and the leader */
  lead: 200,
  shieldScale: 3,
  /** the threat fog's left edge ahead of the leader / behind the rear */
  fogAhead: 320,
  fogBehind: -1150,
} as const;

/**
 * Hotfix 1 · the escort protection (Escort_Protection_Loop v2, 184 × 114, dome floor 4…180, anchor 92,112) round
 * EVERYONE from 데네브 to 루나: centre and size from their visible bounds plus a margin, the sheet's own ratio.
 */
export function u3f7ShieldSpec(margin = 28) {
  const left = U3F7_FORMATION.deneb - u3f7Width("deneb") / 2;
  const right = U3F7_FORMATION.luna + u3f7Width("luna") / 2;
  return { x: (left + right) / 2, scale: (right - left + margin * 2) / 176, left, right };
}

/* ------------------------------------------------------------------ C · 광복을 맞은 거리 (parallax) */
/** Hotfix 1: every standing on the street is drawn at this share of its usual size (one ratio for everyone). */
export const U3F7_LIB_SCALE = 0.78;
/**
 * Hotfix 1 layout (all × U3F7_LIB_SCALE sizes): the party starts at the street's far left (camera 0); the citizens
 * stand right of the middle — off the first screen — and come into view as the camera follows the walk; the party
 * stops left of them; 카이든 steps forward; for the figure shot 데네브 is at the screen's right edge and everyone else
 * beyond it; at the end everyone walks right past the citizens (in front of them) to the exit.
 */
export const U3F7_LIBERATION = {
  start: 460,
  stop: 2200,
  citizens: 2960,
  /** the silent figure in the alley left of the cherry tree, facing the citizens (right) */
  figure: 700,
  kaidenForward: 2625,
  exitX: 3140,
  walkOut: 3240 + 600,
} as const;
/** Camera for the figure shot: 데네브 at the right edge of the screen, the figure in view, everyone else beyond. */
export function u3f7FigureCameraX(): number {
  const k = U3F7_LIB_SCALE;
  const denebRight = U3F7_LIBERATION.stop + U3F7_FORMATION.deneb * k + (u3f7Width("deneb") * k) / 2;
  return Math.max(0, denebRight + 12 - 1920);
}
export const u3f7FollowCamera = (partyX: number, mapWidth: number) => clampCamera(partyX + U3F7_ESCORT.lead, mapWidth);

/* ------------------------------------------------------------------ VFX specs (supplied sheets) */
const V = `${F7}vfx/`;
export const U3F7_VFX = {
  protection: { src: `${V}escort-protection-loop-24f.png`, cols: 6, rows: 4, frames: 24, fps: 16, w: 184, h: 114, ax: 92, ay: 112 },
  intrusion: { src: `${V}dark-intrusion-12f.png`, cols: 4, rows: 3, frames: 12, fps: 16, w: 40, h: 32, ax: 20, ay: 18, scale: 3 },
  dust: { src: `${V}collapse-dust-16f.png`, cols: 8, rows: 2, frames: 16, fps: 16, w: 32, h: 96, ax: 16, ay: 2, scale: 3 },
  crackWall: { src: `${V}space-crack-wall-12f.png`, last: `${V}space-crack-wall-last.png`, cols: 6, rows: 2, frames: 12, fps: 16, w: 88, h: 126, ax: 5, ay: 5, scale: 3 },
  crackFloor: { src: `${V}space-crack-flooredge-12f.png`, last: `${V}space-crack-flooredge-last.png`, cols: 3, rows: 4, frames: 12, fps: 16, w: 200, h: 28, ax: 6, ay: 8, scale: 3 },
  chainClosed: `${V}dark-chain-closed.png`,
  chainPush: { src: `${V}dark-chain-pushback-8f.png`, cols: 4, rows: 2, frames: 8, fps: 16 },
  chainRelease: { src: `${V}dark-chain-release-12f.png`, cols: 6, rows: 2, frames: 12, fps: 16 },
  chain: { w: 128, h: 176, ax: 64, ay: 88, scale: 2 },
} as const;
export const U3F7_ILLUST = {
  relief: `${F7}illust/returning-compatriots-relief.png`,
  classroom: `${F7}illust/korean-classroom.png`,
} as const;

/** Map feet lines (for the checks / renderer). */
export const U3F7_FEET = { hideout: HIDEOUT_MAP.feetY, escape: ESCAPE_MAP.feetY, liberation: LIBERATION_MAP.feetY } as const;
export const U3F7_KAIDEN_POSE = U3EM_POSES.kaiden;
