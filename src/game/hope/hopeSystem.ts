import type { GameSaveState } from "../../save/saveStateAdapter";

/**
 * Phase 6 · 소망 (Hope) — the Unit 3 common gauge for Floors 1–9 (base camp only).
 *
 * One rule everywhere (UI, save, absorb animation, future endings): each floor contributes
 *   floorHope = clamp(floor(bestCorrect / targetQuestionCount × 10), 0, 10)
 * where bestCorrect is the floor's best number of DISTINCT questions answered correctly in one CLEARED run
 * (failed / abandoned runs never count; a re-asked question counts once). Total = Σ floorHope (max 9 × 10 = 90).
 *
 * Storage (no schema change, Unit 3 save namespace from Phase 5): `floorBestCorrect["hope:<floorId>"]` = that raw
 * best (only ever raised), `floorBestCorrect["hope:shown"]` = the total the base camp last showed (drives the
 * one-time absorb animation; missing = never shown → set without animation, so old clears never replay), and the
 * flag `hope:intro-seen` (the 소망 explanation, once per player). Debug Mode runs on the session-only save, so
 * none of this reaches the real save from there.
 *
 * Floors 6–9 only need `recordUnit3HopeClear(state, floorId, runDistinctCorrect)` when their clear is confirmed.
 */
export const HOPE_MAX_PER_FLOOR = 10;
export const HOPE_FLOOR_IDS = Array.from({ length: 9 }, (_, index) => `unit3-floor-${index + 1}`);
export const HOPE_MAX_TOTAL = HOPE_FLOOR_IDS.length * HOPE_MAX_PER_FLOOR; // 90
/**
 * Fixed reference question count per floor (never the path the student happened to take):
 * Floors 1–3 and 5 (3D dungeon) = their floor definition's 10 questions — the number of question rooms on a run
 * depends on the generated layout and on optional side rooms, so a fixed 10 is used and a run's distinct correct
 * answers are capped at it (an extra side fight can fill a missed question, never push a floor above 10);
 * Floor 4 (shield defense) = its 12 questions; Floors 6–9 default to 10 until their own counts are defined.
 */
/**
 * Final release hotfix: every floor now asks exactly 10 scored questions per attempt (Floor 4 asked 12, the room
 * floors 8–12 or more) — one correct answer = one point, a floor's best is at most 10, Floors 1–9 together 90.
 */
export const HOPE_TARGET_QUESTIONS: Readonly<Record<string, number>> = {
  "unit3-floor-1": 10, "unit3-floor-2": 10, "unit3-floor-3": 10, "unit3-floor-4": 10, "unit3-floor-5": 10,
  "unit3-floor-6": 10, "unit3-floor-7": 10, "unit3-floor-8": 10, "unit3-floor-9": 10,
};
/**
 * Bests recorded before the release hotfix on a different scale (Floor 4: out of 12). Such a best is read as the
 * 소망 it was worth then (floor(best × 10 / 12)) — never raised by the change — until a new clear writes a best on
 * the 10-question scale (marked by `hope-scale:<floorId>` = 10).
 */
export const HOPE_LEGACY_SCALE: Readonly<Record<string, number>> = { "unit3-floor-4": 12 };
export const hopeScaleKey = (floorId: string) => `hope-scale:${floorId}`;
export const HOPE_BEST_KEY_PREFIX = "hope:";
export const HOPE_SHOWN_KEY = "hope:shown";
/** Phase 6 legacy flag (the old after-Floor-1 explanation, removed in the hotfix); still written by old saves only. */
export const HOPE_INTRO_FLAG = "hope:intro-seen";
export const hopeBestKey = (floorId: string) => `${HOPE_BEST_KEY_PREFIX}${floorId}`;

type HopeState = Pick<GameSaveState, "floorBestCorrect" | "clearedFloorIds">;

/** The common conversion (pure). */
export function floorHopeFromCorrect(bestCorrect: number, targetQuestionCount: number): number {
  if (!Number.isFinite(bestCorrect) || !Number.isFinite(targetQuestionCount) || targetQuestionCount <= 0) return 0;
  return Math.max(0, Math.min(HOPE_MAX_PER_FLOOR, Math.floor((bestCorrect / targetQuestionCount) * HOPE_MAX_PER_FLOOR)));
}

/**
 * The floor's best raw count. Saves from before Phase 6: the Phase 2/3 per-run best (`floorBestCorrect[floorId]`,
 * an actual recorded count) is used for floors that were cleared; nothing is estimated from clears or items.
 */
export function getHopeFloorBestCorrect(state: HopeState, floorId: string): number {
  const target = HOPE_TARGET_QUESTIONS[floorId];
  if (!target) return 0;
  const own = state.floorBestCorrect?.[hopeBestKey(floorId)] ?? 0;
  const legacy = state.clearedFloorIds?.includes(floorId) ? state.floorBestCorrect?.[floorId] ?? 0 : 0;
  const oldScale = HOPE_LEGACY_SCALE[floorId];
  const raw = Math.max(own, legacy);
  const best = oldScale && state.floorBestCorrect?.[hopeScaleKey(floorId)] !== target ? Math.floor((raw * target) / oldScale) : raw;
  return Math.max(0, Math.min(target, Math.floor(best)));
}

export function getFloorHope(state: HopeState, floorId: string): number {
  return floorHopeFromCorrect(getHopeFloorBestCorrect(state, floorId), HOPE_TARGET_QUESTIONS[floorId] ?? 0);
}

/** The ONE total used by the UI, the save and later the endings. */
export function getHopeTotal(state: HopeState): number {
  return HOPE_FLOOR_IDS.reduce((sum, floorId) => sum + getFloorHope(state, floorId), 0);
}

/**
 * A confirmed normal clear of `floorId` with `runDistinctCorrect` distinct correct answers in that run.
 * Raises the floor's best only when higher (capped at the floor's reference count); the total changes only by
 * the difference. Call it once per clear, before the base camp shows the gauge.
 */
export function recordUnit3HopeClear<T extends HopeState>(state: T, floorId: string, runDistinctCorrect: number): T {
  const target = HOPE_TARGET_QUESTIONS[floorId];
  if (!target || !Number.isFinite(runDistinctCorrect)) return state;
  const run = Math.max(0, Math.min(target, Math.floor(runDistinctCorrect)));
  if (run <= getHopeFloorBestCorrect(state, floorId)) return state;
  const scale = HOPE_LEGACY_SCALE[floorId] ? { [hopeScaleKey(floorId)]: target } : {};
  return { ...state, floorBestCorrect: { ...state.floorBestCorrect, [hopeBestKey(floorId)]: run, ...scale } };
}

/** Total last shown at the base camp, or null when the gauge was never shown on this save. */
export function getHopeShownTotal(state: Pick<GameSaveState, "floorBestCorrect">): number | null {
  const value = state.floorBestCorrect?.[HOPE_SHOWN_KEY];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function markHopeShown<T extends Pick<GameSaveState, "floorBestCorrect">>(state: T, total: number): T {
  if (getHopeShownTotal(state) === total) return state;
  return { ...state, floorBestCorrect: { ...state.floorBestCorrect, [HOPE_SHOWN_KEY]: total } };
}

/**
 * What the base camp does on arrival: `from` → `to` with the absorb animation when the total rose since it was
 * last shown; no animation for a save that never showed the gauge (older clears are not replayed).
 */
export function planHopeArrival(state: HopeState): { from: number; to: number; animate: boolean } {
  const to = getHopeTotal(state);
  const shown = getHopeShownTotal(state);
  if (shown === null || shown >= to) return { from: to, to, animate: false };
  return { from: shown, to, animate: true };
}

/** Phase 6 Hotfix: the 소망 explanation moved to just before the first Dungeon 2 quest offer (once). */
export const HOPE_D2_INTRO_FLAG = "hope:d2-intro-seen";
/**
 * Plays only while the Dungeon 2 quest has not been accepted yet and the explanation was never seen — so players
 * who already started or finished Dungeon 2 never get it retroactively; a 0 소망 total plays it too.
 */
export function needsHopeD2Intro(state: Pick<GameSaveState, "firstObjectiveEventSeen">, floor2QuestPhase: string): boolean {
  return floor2QuestPhase === "notAccepted" && state.firstObjectiveEventSeen[HOPE_D2_INTRO_FLAG] !== true;
}
