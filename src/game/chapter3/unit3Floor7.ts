import { changeItemQuantity } from "../inventory/inventoryState";
import type { GameSaveState } from "../../save/saveStateAdapter";
import { hasFlag, type Unit3QuestPhase } from "./unit3Floor1";
import { UNIT3_FLOOR6_QUEST_ID } from "./unit3Floor6";

/**
 * Unit 3 · Floor 7 — 8·15 광복과 달라진 생활. Quest: 함께 돌아갈 곳 (데네브). Phase 8.
 *
 * A special escort floor (no 3D dungeon, no monster fights, no minimap, no player standing, no HP / potions):
 * the Floor 6 hideout (same settings) → the collapse → escape → a 10-question escort on the 무너지는 귀환로
 * parallax map (rules below; questions are the only success / failure factor) → 광복 거리 → the silent figure →
 * 광복 이후 illustrations → everybody back to the base camp (아론 · 테오 rescued).
 *
 * NO CHECKPOINTS: a failed attempt can only be retried from the very beginning of Floor 7 (every attempt state —
 * value, answers, memory, healing, positions, VFX, audio — starts over; the mid stories play again). Nothing of a
 * running attempt is saved; a reload starts the next attempt from the beginning.
 *
 * Saved (flags in `firstObjectiveEventSeen`, no schema change): the success + whole post-escort story ended
 * (finalStory) together with the rescue (aronTheoRescued) — written only when a successful attempt ends.
 */
export const UNIT3_FLOOR7_ID = "unit3-floor-7" as const;
export const UNIT3_FLOOR7_QUEST_ID = "quest-unit3-floor-7";
export const UNIT3_FLOOR7_TITLE = "8·15 광복과 달라진 생활";
export const UNIT3_FLOOR7_QUEST_TITLE = "함께 돌아갈 곳";

export const UNIT3_FLOOR7_FLAGS = {
  questAccepted: "unit3-floor-7:quest-accepted",
  /** the escort was won and the post-escort story ended (played or skipped) — Floor 7 cleared */
  finalStory: "unit3-floor-7:final-story",
  /** 아론 and 테오 are rescued (base camp NPCs) — written with finalStory, never before */
  aronTheoRescued: "unit3-floor-7:aron-theo-rescued",
  questCompleted: "unit3-floor-7:quest-completed",
} as const;

/** Armor reward (Floor 7 = an armor floor: getArmorMaxHpBonusForFloor(7) = +15). */
export const UNIT3_FLOOR7_ARMOR_ID = "armor-liberation-taegeuk-cape";
export const UNIT3_FLOOR7_REWARD = { gold: 10, smallPotions: 2, weaponItemId: UNIT3_FLOOR7_ARMOR_ID } as const;
/** Special reward: quest completed + distinct correct Floor 7 questions (the Unit 3 armor-floor count, as Floor 5). */
export const UNIT3_FLOOR7_SPECIAL_REWARD = { itemId: UNIT3_FLOOR7_ARMOR_ID, requiredCorrect: 7 } as const;
export const UNIT3_FLOOR7_ACHIEVEMENT = {
  id: "achievement-unit3-place-to-return-together",
  title: "함께 돌아갈 곳",
  description: "무너지는 던전에서 아론과 테오를 지켜 내고 원정대 전원과 함께 귀환했다.",
} as const;

/* ------------------------------------------------------------------ the escort (pure rules) */
export const UNIT3_FLOOR7_ESCORT = { total: 10, initial: 100, max: 100, min: 0, correct: 0, wrong: -25 } as const;
/** Section ends (processed counts): 1–3 사라지는 길, 4–6 놓지 않은 손, 7–10 모두 함께 나아가라. */
export const UNIT3_FLOOR7_SECTIONS = [
  { name: "사라지는 길", first: 1, last: 3 },
  { name: "놓지 않은 손", first: 4, last: 6 },
  { name: "모두 함께 나아가라", first: 7, last: 10 },
] as const;
export type Floor7EscortEvent = "talk3" | "memory6" | "success" | "fail";
export type Floor7EscortState = {
  /** 아론의 상태 */
  value: number;
  /** questions fully processed (answer submitted + answer / explanation confirmed) */
  processed: number;
  /** index of the question whose answer was applied (the value changes once per question) */
  answeredIndex: number;
  /** distinct question ids answered correctly in THIS attempt (소망 / special reward use a successful attempt only) */
  correctIds: readonly string[];
  /** the value reached 0: failure is fixed at once (shown after the answer / explanation is confirmed) */
  failed: boolean;
  /** 6문항 story ran in this attempt: both memories are back (attempt-local, never saved) */
  memoryRestored: boolean;
  /** 데네브's healing ran in this attempt (story only: the value never changes for it) */
  healed: boolean;
  firedEvents: readonly Floor7EscortEvent[];
};
export const createFloor7Escort = (): Floor7EscortState => ({
  value: UNIT3_FLOOR7_ESCORT.initial, processed: 0, answeredIndex: -1, correctIds: [], failed: false,
  memoryRestored: false, healed: false, firedEvents: [],
});
const clampValue = (value: number) => Math.max(UNIT3_FLOOR7_ESCORT.min, Math.min(UNIT3_FLOOR7_ESCORT.max, value));

/** One answer for question `index` (0-based). A second call for the same question (double click / fast input) is ignored. */
export function applyFloor7Answer(state: Floor7EscortState, index: number, correct: boolean, questionId = `q${index}`): Floor7EscortState {
  if (state.failed || index !== state.processed || state.answeredIndex === index || state.processed >= UNIT3_FLOOR7_ESCORT.total) return state;
  const value = clampValue(state.value + (correct ? UNIT3_FLOOR7_ESCORT.correct : UNIT3_FLOOR7_ESCORT.wrong));
  const correctIds = correct && !state.correctIds.includes(questionId) ? [...state.correctIds, questionId] : state.correctIds;
  return { ...state, value, answeredIndex: index, correctIds, failed: value <= 0 };
}

/**
 * The answer / explanation of question `index` was confirmed: the question counts as processed and the event of
 * that count (once per attempt) is returned. Failure comes before every other event (3 · 6 · 10 included).
 */
export function processFloor7Question(state: Floor7EscortState, index: number): { state: Floor7EscortState; event: Floor7EscortEvent | null } {
  if (index !== state.processed || state.answeredIndex !== index) return { state, event: null };
  const processed = state.processed + 1;
  const event: Floor7EscortEvent | null = state.failed ? "fail"
    : processed >= UNIT3_FLOOR7_ESCORT.total ? (state.value > 0 ? "success" : "fail")
    : processed === 3 ? "talk3" : processed === 6 ? "memory6" : null;
  const fresh = event && !state.firedEvents.includes(event) ? event : null;
  return { state: { ...state, processed, firedEvents: fresh ? [...state.firedEvents, fresh] : state.firedEvents }, event: fresh };
}
/** The 6-question story (memory + healing) ended — played or skipped: same state either way. */
export const finishFloor7MemoryStory = (state: Floor7EscortState): Floor7EscortState => ({ ...state, memoryRestored: true, healed: true });
/** The escort is decided: no further damage / failure checks after a success. */
export const isFloor7EscortSucceeded = (state: Floor7EscortState) => state.firedEvents.includes("success");
/** Section (0, 1, 2) of the NEXT question to answer. */
export const floor7SectionOf = (processed: number) => (processed < 3 ? 0 : processed < 6 ? 1 : 2);

/* ------------------------------------------------------------------ quest */
export function isUnit3Floor7Available(state: Pick<GameSaveState, "questState">): boolean {
  return state.questState[UNIT3_FLOOR6_QUEST_ID] === "completed";
}

export function getUnit3Floor7QuestPhase(state: Pick<GameSaveState, "questState" | "firstObjectiveEventSeen">): Unit3QuestPhase | "locked" {
  if (!isUnit3Floor7Available(state)) return "locked";
  const status = state.questState[UNIT3_FLOOR7_QUEST_ID];
  if (status === "completed") return "completed";
  if (status !== "active") return "notAccepted";
  return hasFlag(state.firstObjectiveEventSeen, UNIT3_FLOOR7_FLAGS.finalStory) ? "readyToComplete" : "active";
}

const withFlags = (state: GameSaveState, ...flags: string[]): GameSaveState => ({
  ...state,
  firstObjectiveEventSeen: { ...state.firstObjectiveEventSeen, ...Object.fromEntries(flags.map((flag) => [flag, true])) },
});

/** ① "두 사람에게 돌아가겠습니다." — quest accepted, Floor 7 unlocked. Idempotent; never before Floor 6 is completed. */
export function acceptUnit3Floor7Quest(state: GameSaveState): GameSaveState {
  if (!isUnit3Floor7Available(state)) return state;
  const status = state.questState[UNIT3_FLOOR7_QUEST_ID];
  if (status === "active" || status === "completed") return state;
  return withFlags({
    ...state,
    questState: { ...state.questState, [UNIT3_FLOOR7_QUEST_ID]: "active" },
    floorUnlockState: { unlockedFloorIds: [...new Set([...state.floorUnlockState.unlockedFloorIds, UNIT3_FLOOR7_ID])] },
  }, UNIT3_FLOOR7_FLAGS.questAccepted);
}

/** 데네브's report: gold + potions + achievement exactly once (the armor via completeUnit3QuestWithSpecialReward). */
export function completeUnit3Floor7Quest(state: GameSaveState): GameSaveState {
  if (getUnit3Floor7QuestPhase(state) !== "readyToComplete" || state.rewardClaimed[UNIT3_FLOOR7_QUEST_ID]) return state;
  return withFlags({
    ...state,
    playerState: { ...state.playerState, gold: state.playerState.gold + UNIT3_FLOOR7_REWARD.gold },
    inventoryState: changeItemQuantity(state.inventoryState, "potion-small", UNIT3_FLOOR7_REWARD.smallPotions),
    questState: { ...state.questState, [UNIT3_FLOOR7_QUEST_ID]: "completed" },
    rewardClaimed: { ...state.rewardClaimed, [UNIT3_FLOOR7_QUEST_ID]: true },
    achievementReceived: { ...state.achievementReceived, [UNIT3_FLOOR7_ACHIEVEMENT.id]: true },
  }, UNIT3_FLOOR7_FLAGS.questCompleted);
}

/**
 * A successful escort and the whole post-escort story ended (played or skipped): floor cleared, 아론 · 테오
 * rescued (base camp). Replays after this never change the rescue again.
 */
export function finishUnit3Floor7Run(state: GameSaveState): GameSaveState {
  return {
    ...withFlags(state, UNIT3_FLOOR7_FLAGS.finalStory, UNIT3_FLOOR7_FLAGS.aronTheoRescued),
    currentFloorId: null,
    currentFloorRun: null,
    clearedFloorIds: [...new Set([...state.clearedFloorIds, UNIT3_FLOOR7_ID])],
  };
}

/** 아론 and 테오 are at the base camp (after a successful Floor 7). */
export function isAronTheoAtBaseCamp(state: Pick<GameSaveState, "firstObjectiveEventSeen">): boolean {
  return hasFlag(state.firstObjectiveEventSeen, UNIT3_FLOOR7_FLAGS.aronTheoRescued);
}
