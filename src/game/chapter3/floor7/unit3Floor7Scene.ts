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
  /** 침묵하는 검은 인영: a plain human shape about as tall as the people */
  figure: pose(`${F7}standing/silent-figure.png`, 1073, 1466, [240, 173, 811, 1325], 300),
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
/** where 카이든 / 아론 / 카프 stand inside the support composite (source px x) → offsets for the split */
export const U3F7_SUPPORT_SPLIT = {
  kaiden: (230 - (SUPPORT_BOX[0] + SUPPORT_BOX[2]) / 2) * KAIDEN_RATIO,
  aron: (487 - (SUPPORT_BOX[0] + SUPPORT_BOX[2]) / 2) * KAIDEN_RATIO,
  kaf: (650 - (SUPPORT_BOX[0] + SUPPORT_BOX[2]) / 2) * KAIDEN_RATIO,
} as const;

/* ------------------------------------------------------------------ A · the Floor 6 hideout (camera fixed on the room) */
const rest = hideoutRestingBox();
export const U3F7_HIDEOUT = {
  camera: 4800,
  /** the party at the start, left of the bed (bed from ≈ 5228), right of the pillar (≤ 3891) */
  party: { deneb: 4430, kaiden: 4620, kaf: 4800, luna: 4985 },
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

/* ------------------------------------------------------------------ C · 광복을 맞은 거리 (parallax) */
export const U3F7_LIBERATION = {
  start: 560,
  /** the party stops here (the street's right half), the citizens cheer in the middle of the street */
  stop: 2450,
  citizens: 1350,
  /** the silent figure in the alley between the station and the trees, facing the citizens (right) */
  figure: 700,
  /** 카이든 steps forward (front of 루나); 데네브 stays the rear and turns back */
  kaidenForward: 2450 + 560,
  /** the exit (light fog) at the street's end; everyone walks out past it */
  exitX: 3140,
  walkOut: 3240 + 900,
} as const;
/** Camera for the figure shot: 데네브 at the right edge of the screen, the figure and the citizens in view, everyone
 *  else (테오 first) beyond the right edge. */
export function u3f7FigureCameraX(): number {
  const denebRight = U3F7_LIBERATION.stop + U3F7_FORMATION.deneb + u3f7Width("deneb") / 2;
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
