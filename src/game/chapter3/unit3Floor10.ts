import type { GameSaveState } from "../../save/saveStateAdapter";
import { hasFlag, type Unit3Flags } from "./unit3Floor1";
import { UNIT3_FLOOR9_QUEST_ID } from "./unit3Floor9";
import type { Floor10Ending } from "./floor10/floor10Battle";

/**
 * Phase 11 · Unit 3 Floor 10 — 최종 결전 (quest 「잊고 싶지 않은 것들」, offered by 데네브 once Floor 9's quest is
 * completed). The whole floor is its own screen (Unit3Floor10Screen): encounter → boss battle (3 phases, 25
 * questions) → white space → 소망의 빛 → final attack → ending A–D → credits (→ D: special epilogue) → title.
 *
 * Save rules (no schema change, Unit 3 save namespace):
 * - nothing is saved during an attempt (HP / potions / revives are attempt-local in the screen);
 * - a clear writes ONLY records on the state from before the attempt (HP and potions are therefore back to their
 *   pre-attempt values): boss-clear flag, quest completed, the ending(s) seen (cumulative; D also unlocks C — a
 *   lower ending never removes a higher one), the achievements. No gold / potions / equipment / camp reward talk.
 * - the 소망 score used for the ending is the total snapshotted when the attempt starts (Floor 10 answers never
 *   add 소망: HOPE_FLOOR_IDS stays Floors 1–9).
 */
export const UNIT3_FLOOR10_ID = "unit3-floor-10" as const;
export const UNIT3_FLOOR10_QUEST_ID = "quest-unit3-floor-10";
export const UNIT3_FLOOR10_TITLE = "최종 결전";
export const UNIT3_FLOOR10_QUEST_TITLE = "잊고 싶지 않은 것들";

export const UNIT3_FLOOR10_FLAGS = {
  questAccepted: "unit3-floor-10:quest-accepted",
  /** the boss was defeated at least once (set with the first ending) */
  bossCleared: "unit3-floor-10:boss-cleared",
  endingSeen: (ending: Floor10Ending) => `unit3-floor-10:ending-${ending}`,
} as const;

export const UNIT3_FLOOR10_ACHIEVEMENTS = {
  clear: { id: "achievement-unit3-end-of-history", title: "역사의 끝에서", description: "역사를 삼키는 자와의 최종 결전에서 승리했다." },
  A: { id: "achievement-unit3-ending-a", title: "고요해진 시간", description: "엔딩 A를 보았다." },
  B: { id: "achievement-unit3-ending-b", title: "이름을 부르는 빛", description: "엔딩 B를 보았다." },
  C: { id: "achievement-unit3-ending-c", title: "다시 이어진 이름", description: "엔딩 C를 보았다." },
  D: { id: "achievement-unit3-ending-d", title: "이어지는 우리의 날들", description: "엔딩 D를 보았다." },
} as const;

export const FLOOR10_ENDING_ORDER: readonly Floor10Ending[] = ["A", "B", "C", "D"];

export type Unit3Floor10Phase = "locked" | "notAccepted" | "active" | "completed";

export function isUnit3Floor10Available(state: Pick<GameSaveState, "questState">): boolean {
  return state.questState[UNIT3_FLOOR9_QUEST_ID] === "completed";
}

export function getUnit3Floor10QuestPhase(state: Pick<GameSaveState, "questState" | "firstObjectiveEventSeen">): Unit3Floor10Phase {
  if (!isUnit3Floor10Available(state)) return "locked";
  const status = state.questState[UNIT3_FLOOR10_QUEST_ID];
  if (status === "completed" || hasFlag(state.firstObjectiveEventSeen, UNIT3_FLOOR10_FLAGS.bossCleared)) return "completed";
  return status === "active" ? "active" : "notAccepted";
}

const withFlags = (state: GameSaveState, ...flags: string[]): GameSaveState => ({
  ...state,
  firstObjectiveEventSeen: { ...state.firstObjectiveEventSeen, ...Object.fromEntries(flags.map((flag) => [flag, true])) },
});

/** ① 「출발하겠습니다」 / ② 「조금 더 준비하겠습니다」 both accept (Floor 10 unlocked). Idempotent. */
export function acceptUnit3Floor10Quest(state: GameSaveState): GameSaveState {
  if (!isUnit3Floor10Available(state)) return state;
  const status = state.questState[UNIT3_FLOOR10_QUEST_ID];
  const unlocked = state.floorUnlockState.unlockedFloorIds.includes(UNIT3_FLOOR10_ID);
  if ((status === "active" || status === "completed") && unlocked) return state;
  return withFlags({
    ...state,
    questState: { ...state.questState, [UNIT3_FLOOR10_QUEST_ID]: status === "completed" ? "completed" : "active" },
    floorUnlockState: { unlockedFloorIds: [...new Set([...state.floorUnlockState.unlockedFloorIds, UNIT3_FLOOR10_ID])] },
  }, UNIT3_FLOOR10_FLAGS.questAccepted);
}

/** Endings unlocked by seeing `ending` (D also unlocks C). */
export function endingsUnlockedBy(ending: Floor10Ending): Floor10Ending[] {
  return ending === "D" ? ["C", "D"] : [ending];
}

export function getUnit3Floor10EndingsSeen(flags: Unit3Flags): Floor10Ending[] {
  return FLOOR10_ENDING_ORDER.filter((ending) => hasFlag(flags, UNIT3_FLOOR10_FLAGS.endingSeen(ending)));
}

/**
 * A finished ending (credits included, or skipped): records only, on the PRE-ATTEMPT state. Calling it again for
 * the same ending changes nothing (no duplicate record / achievement); a lower ending never removes a higher one.
 */
export function recordUnit3Floor10Clear(state: GameSaveState, ending: Floor10Ending): GameSaveState {
  const unlocked = endingsUnlockedBy(ending);
  const flags = [UNIT3_FLOOR10_FLAGS.bossCleared, UNIT3_FLOOR10_FLAGS.questAccepted, ...unlocked.map((e) => UNIT3_FLOOR10_FLAGS.endingSeen(e))];
  const achievements = [UNIT3_FLOOR10_ACHIEVEMENTS.clear.id, ...unlocked.map((e) => UNIT3_FLOOR10_ACHIEVEMENTS[e].id)];
  const already = flags.every((flag) => hasFlag(state.firstObjectiveEventSeen, flag))
    && achievements.every((id) => state.achievementReceived[id])
    && state.questState[UNIT3_FLOOR10_QUEST_ID] === "completed";
  if (already) return state;
  return withFlags({
    ...state,
    currentFloorId: null,
    currentFloorRun: null,
    questState: { ...state.questState, [UNIT3_FLOOR10_QUEST_ID]: "completed" },
    floorUnlockState: { unlockedFloorIds: [...new Set([...state.floorUnlockState.unlockedFloorIds, UNIT3_FLOOR10_ID])] },
    clearedFloorIds: [...new Set([...state.clearedFloorIds, UNIT3_FLOOR10_ID])],
    achievementReceived: { ...state.achievementReceived, ...Object.fromEntries(achievements.map((id) => [id, true])) },
  }, ...flags);
}
