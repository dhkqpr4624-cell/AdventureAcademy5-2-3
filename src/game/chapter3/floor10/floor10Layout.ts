import type { AllyId } from "./floor10Battle";

/**
 * Phase 11 hotfix 1 · Floor 10 positions in logical stage px (1920 × 1080) — one place to tune them.
 *
 * Boss field: the replacement BossField ground (1672 × 941, floor from row ≈ 0.8) is drawn 1.32× the screen
 * height, bottom-aligned, so its floor runs from y ≈ 810 to the bottom edge (no side gaps). The six back sprites
 * stand on it in two rows (front / back) with a light perspective scale, higher than before so the combat panel
 * leaves their heads and upper bodies visible.
 */
export const FLOOR10_FIELD = {
  ground: { scale: 1.32 },
  boss: {
    /** phase 1 (hooded) and phases 2–3 (clawed): eye position and scale of the @0.5x frames */
    // hotfix 2: 1.5 × the hotfix-1 size (1.55 / 1.6), the eye a little lower so the head and halo stay in frame
    p1: { eyeX: 960, eyeY: 345, scale: 2.33 },
    p2: { eyeX: 960, eyeY: 345, scale: 2.4 },
  },
} as const;

/** feet centre (x, y) and scale of each companion (left → right order kept: 테오 · 아론 · 카프 · 데네브 · 카이든 · 루나) */
export const FLOOR10_FORMATION: Record<AllyId, { x: number; feetY: number; scale: number; row: "front" | "back" }> = {
  theo: { x: 330, feetY: 930, scale: 0.8, row: "front" },
  aron: { x: 590, feetY: 830, scale: 0.68, row: "back" },
  kapp: { x: 830, feetY: 945, scale: 0.82, row: "front" },
  deneb: { x: 1095, feetY: 825, scale: 0.68, row: "back" },
  kaiden: { x: 1350, feetY: 935, scale: 0.8, row: "front" },
  luna: { x: 1600, feetY: 835, scale: 0.69, row: "back" },
};
/** draw order: back row first */
export const FLOOR10_FORMATION_ORDER: readonly AllyId[] = ["aron", "deneb", "luna", "theo", "kapp", "kaiden"];

/** the encounter map (Final): where the party stands (hotfix 2: smaller, they walk in from the left) */
export const FLOOR10_ENCOUNTER = {
  partyX: [1130, 1000, 870, 740, 610, 480] as const,
  visibleH: 200,
  denebH: 212,
  /** the walk-in: start just outside the left edge, px / s, delay between two companions (ms) */
  walk: { fromX: -140, speed: 420, staggerMs: 430 },
  lookUp: { y: 330, scale: 0.84, ms: 2000 },
  boss: { eyeX: 960, eyeY: 250, scale: 2.1 },
};

/**
 * The barrier (Giant_Barrier, 480 × 270 frames): start / loop / break all use this one placement — ×4.5 (2160 ×
 * 1215) centred on the screen, so it covers the whole view with no empty band at the top. Drawn behind the ground.
 */
export const FLOOR10_BARRIER = { x: 960, y: 548, scale: 4.5 };

/**
 * Hotfix 2 · the boss intro as hard cuts (no camera travel between shots). Each shot is set before its first frame,
 * then drifts down by `driftY` (stage px) linearly while its lines play. Shot 3 then zooms out fast to the full boss.
 */
export const FLOOR10_INTRO_SHOTS = {
  right: { x: 1290, y: 470, zoom: 2.0, driftY: 34, driftMs: 9000 },
  left: { x: 630, y: 480, zoom: 2.0, driftY: 34, driftMs: 9000 },
  center: { x: 960, y: 420, zoom: 1.75, driftY: 24, driftMs: 7000 },
  zoomOutMs: 520,
} as const;
