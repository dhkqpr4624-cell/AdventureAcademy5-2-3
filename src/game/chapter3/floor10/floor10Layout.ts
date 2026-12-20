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
    p1: { eyeX: 960, eyeY: 300, scale: 1.55 },
    p2: { eyeX: 960, eyeY: 300, scale: 1.6 },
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

/** the encounter map (Final): where the party stands */
export const FLOOR10_ENCOUNTER = {
  partyX: [1180, 1030, 880, 730, 580, 430] as const,
  visibleH: 236,
  lookUp: { y: 330, scale: 0.84, ms: 2000 },
  boss: { eyeX: 960, eyeY: 250, scale: 2.1 },
};

/** the barrier (Giant_Barrier, 480 × 270 frames on a 4 px grid): drawn ×4 full screen, centred a little low */
export const FLOOR10_BARRIER = { x: 960, y: 600, scale: 4 };
