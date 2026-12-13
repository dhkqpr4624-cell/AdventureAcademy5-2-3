import type { DungeonMapDefinition, DungeonRoomNode, DungeonRoomProgress } from "../dungeon/dungeonTypes";
import { createSeededRandom } from "../dungeon/generation/seededRandom";
import { changeItemQuantity } from "../inventory/inventoryState";
import type { GameSaveState } from "../../save/saveStateAdapter";
import { UNIT3_FLOOR1_STORY_ROOM_IDS, findCartRoomId, hasFlag, type Unit3Flags, type Unit3QuestPhase } from "./unit3Floor1";
import { UNIT3_FLOOR7_QUEST_ID } from "./unit3Floor7";

/**
 * Unit 3 · Floor 8 — 대한민국 정부 수립 과정 (Phase 9). Quest: 다시 세우는 나라 (offered by 아론, reported to 데네브).
 *
 * The Floors 1 / 5 dungeon flow on the same 3D street (no new map, no 2D map, no parallax): start room (광복 이후
 * 한반도 지도) → main-route room right after the start: 주민 rescue (story → normal fight with 신탁통치의 손길 →
 * the newspaper talk; the torn newspaper is a story flag only — no item, no counter, no side quest) → three
 * dead-end event rooms in ANY physical order: the first new event room visited plays event 1, the second event 2,
 * the third event 3 (room ids and story numbers are separate; revisiting a done room never plays the next event)
 * → final room (story only: 정부 수립 → 분단 → 편지 → 목소리 → 검은 인영 → 흔적) → base camp.
 * Combat rooms: 신탁통치의 손길 (normal) and 38도선 (elite) with the Floor 1 layout balance (at least one elite).
 * Persistence: flags in `firstObjectiveEventSeen` (no save schema change, Unit 3 save namespace).
 */
export const UNIT3_FLOOR8_ID = "unit3-floor-8" as const;
export const UNIT3_FLOOR8_QUEST_ID = "quest-unit3-floor-8";
export const UNIT3_FLOOR8_TITLE = "대한민국 정부 수립 과정";
export const UNIT3_FLOOR8_QUEST_TITLE = "다시 세우는 나라";

export const UNIT3_FLOOR8_FLAGS = {
  questAccepted: "unit3-floor-8:quest-accepted",
  startEvent: "unit3-floor-8:start-event",
  /** 주민 rescued (story → fight → newspaper talk); the party now searches for the torn pieces (story flag only) */
  newspaperSearch: "unit3-floor-8:newspaper-search",
  story1: "unit3-floor-8:story-1",
  story2: "unit3-floor-8:story-2",
  story3: "unit3-floor-8:story-3",
  /** final room story ended (played or skipped) — Floor 8 cleared */
  finalStory: "unit3-floor-8:final-story",
  questCompleted: "unit3-floor-8:quest-completed",
} as const;
export const UNIT3_FLOOR8_STORY_FLAGS = [UNIT3_FLOOR8_FLAGS.story1, UNIT3_FLOOR8_FLAGS.story2, UNIT3_FLOOR8_FLAGS.story3] as const;
/** The three dead-end event rooms (the Floor 1 layout's story dead ends). */
export const UNIT3_FLOOR8_STORY_ROOM_IDS = UNIT3_FLOOR1_STORY_ROOM_IDS;
/** Which physical room was used (separate from story progress: story i ≠ room i). */
export const UNIT3_FLOOR8_EVENT_ROOM_FLAGS = ["unit3-floor-8:event-room-1", "unit3-floor-8:event-room-2", "unit3-floor-8:event-room-3"] as const;

export function isUnit3Floor8EventRoomDone(flags: Unit3Flags, roomIndex: number): boolean {
  return hasFlag(flags, UNIT3_FLOOR8_EVENT_ROOM_FLAGS[roomIndex]);
}
/** The event the next unfinished event room plays (whatever room it is), or -1 when all three are done. */
export function getUnit3Floor8NextStoryIndex(flags: Unit3Flags): number {
  return UNIT3_FLOOR8_STORY_FLAGS.findIndex((flag) => !hasFlag(flags, flag));
}
/** Flag to write when the event played in room `roomIndex` ends (played or skipped). */
export function getUnit3Floor8RoomCompletionFlags(_flags: Unit3Flags, roomIndex: number): string[] {
  return [UNIT3_FLOOR8_EVENT_ROOM_FLAGS[roomIndex]];
}
export function allFloor8StoryEventsDone(flags: Unit3Flags): boolean {
  return UNIT3_FLOOR8_STORY_FLAGS.every((flag) => hasFlag(flags, flag));
}
/** The events need the rescue (the newspaper) first; nothing else gates them. */
export function getUnit3Floor8StoryGate(_index: number, flags: Unit3Flags): string | null {
  return hasFlag(flags, UNIT3_FLOOR8_FLAGS.newspaperSearch) ? null : "먼저 위험에 처한 주민을 도와야 할 것 같다.";
}

export const UNIT3_FLOOR8_MONSTER_IDS = {
  hand: "unit3-f8-trusteeship-hand", // 신탁통치의 손길 (normal)
  parallel: "unit3-f8-parallel-38", // 38도선 (elite)
} as const;

/** Even floors give a weapon skin (Floors 2 / 4 / 6); the existing slash VFX is reused (no new attack mechanic). */
export const UNIT3_FLOOR8_WEAPON_ID = "weapon-constitution-gavel";
export const UNIT3_FLOOR8_REWARD = { gold: 10, smallPotions: 2, weaponItemId: UNIT3_FLOOR8_WEAPON_ID } as const;
/** Same rule as Floors 1–3 / 5–7: quest completed + 7 distinct correct questions of this floor. */
export const UNIT3_FLOOR8_SPECIAL_REWARD = { itemId: UNIT3_FLOOR8_WEAPON_ID, requiredCorrect: 7 } as const;
export const UNIT3_FLOOR8_ACHIEVEMENT = {
  id: "achievement-unit3-rebuilding-nation",
  title: "다시 세우는 나라",
  description: "대한민국 정부 수립 과정을 확인하고 역사포식자로 이어지는 단서를 찾았다.",
} as const;

function asCombat(room: DungeonRoomNode): DungeonRoomNode {
  return {
    ...room, type: "combat", eliteConfig: undefined, eventConfig: undefined,
    combatConfig: {
      monsterId: UNIT3_FLOOR8_MONSTER_IDS.hand,
      questionSetId: room.combatConfig?.questionSetId ?? room.eliteConfig?.questionSetId ?? "normal-garlic-a",
      monsterPosition: room.explorationCameraPose.lookAt,
      combatCameraPose: room.explorationCameraPose,
    },
  };
}
function asElite(room: DungeonRoomNode): DungeonRoomNode {
  return {
    ...room, type: "elite", combatConfig: undefined, eventConfig: undefined,
    eliteConfig: {
      monsterId: UNIT3_FLOOR8_MONSTER_IDS.parallel,
      questionSetId: room.eliteConfig?.questionSetId ?? "floor1-elite-a",
      attackDamage: room.eliteConfig?.attackDamage ?? 8,
      monsterPosition: room.explorationCameraPose.lookAt,
      combatCameraPose: room.explorationCameraPose,
    },
  };
}

/**
 * Floor 1 layout rules with the Floor 8 content: the rescue room (right after the start, the start's only exit,
 * so it always comes before every event room) is a mandatory 신탁통치의 손길 fight; the event rooms are required
 * dialogue rooms; at least one elite (38도선); every other fight is 신탁통치의 손길. The final room has no fight.
 */
export function prepareUnit3Floor8Map(map: DungeonMapDefinition, seed: string): DungeonMapDefinition {
  void createSeededRandom(`${seed}::unit3-floor-8-layout`); // deterministic per seed (one normal monster: nothing drawn)
  const rescueRoomId = findCartRoomId(map);
  const storyIds = new Set<string>(UNIT3_FLOOR8_STORY_ROOM_IDS);
  let rooms = map.rooms.map((room): DungeonRoomNode => {
    if (storyIds.has(room.id)) return { ...room, type: "empty", combatConfig: undefined, eliteConfig: undefined, eventConfig: undefined, isRequired: true };
    if (room.id === rescueRoomId) return { ...asCombat(room), isRequired: true };
    if (room.type === "start" || room.isFinalQuestRoom) return room;
    return { ...room, isRequired: false };
  });
  const flexible = rooms
    .filter((room) => room.id !== rescueRoomId && !storyIds.has(room.id) && room.type !== "start" && !room.isFinalQuestRoom)
    .sort((a, b) => a.id.localeCompare(b.id));
  if (!rooms.some((room) => room.type === "elite")) {
    const target = flexible.find((room) => room.type === "combat") ?? flexible.find((room) => room.type === "empty") ?? flexible[0];
    if (target) rooms = rooms.map((room) => room.id === target.id ? asElite(room) : room);
  }
  rooms = rooms.map((room) => {
    if (room.type === "combat" && room.id !== rescueRoomId) return asCombat(room);
    if (room.type === "elite" && room.eliteConfig) return { ...room, eliteConfig: { ...room.eliteConfig, monsterId: UNIT3_FLOOR8_MONSTER_IDS.parallel } };
    return room;
  });
  return { ...map, rooms };
}

/** Dialogue-only rooms (start, the three event rooms) are resolved by their permanent flags; fights are per run. */
export function applyUnit3Floor8Progress(map: DungeonMapDefinition, progress: Record<string, DungeonRoomProgress>, flags: Unit3Flags): Record<string, DungeonRoomProgress> {
  const next = { ...progress };
  UNIT3_FLOOR8_STORY_ROOM_IDS.forEach((roomId, index) => {
    if (map.rooms.some((room) => room.id === roomId)) next[roomId] = { roomId, eventCompleted: isUnit3Floor8EventRoomDone(flags, index) };
  });
  next[map.startRoomId] = { roomId: map.startRoomId, eventCompleted: hasFlag(flags, UNIT3_FLOOR8_FLAGS.startEvent) };
  return next;
}

/** Floor 8 is offered (by 아론) once the Floor 7 quest is completed. */
export function isUnit3Floor8Available(state: Pick<GameSaveState, "questState">): boolean {
  return state.questState[UNIT3_FLOOR7_QUEST_ID] === "completed";
}

export function getUnit3Floor8QuestPhase(state: Pick<GameSaveState, "questState" | "firstObjectiveEventSeen">): Unit3QuestPhase | "locked" {
  if (!isUnit3Floor8Available(state)) return "locked";
  const status = state.questState[UNIT3_FLOOR8_QUEST_ID];
  if (status === "completed") return "completed";
  if (status !== "active") return "notAccepted";
  return hasFlag(state.firstObjectiveEventSeen, UNIT3_FLOOR8_FLAGS.finalStory) ? "readyToComplete" : "active";
}

/** Floor 9 unlock condition (Floor 9 itself is not implemented yet): the Floor 8 quest is completed. */
export function isUnit3Floor9Available(state: Pick<GameSaveState, "questState">): boolean {
  return state.questState[UNIT3_FLOOR8_QUEST_ID] === "completed";
}

const withFlags = (state: GameSaveState, ...flags: string[]): GameSaveState => ({
  ...state,
  firstObjectiveEventSeen: { ...state.firstObjectiveEventSeen, ...Object.fromEntries(flags.map((flag) => [flag, true])) },
});

/** ① accept — quest active, Floor 8 unlocked. Idempotent; never before Floor 7 is completed. */
export function acceptUnit3Floor8Quest(state: GameSaveState): GameSaveState {
  if (!isUnit3Floor8Available(state)) return state;
  const status = state.questState[UNIT3_FLOOR8_QUEST_ID];
  if (status === "active" || status === "completed") return state;
  return withFlags({
    ...state,
    questState: { ...state.questState, [UNIT3_FLOOR8_QUEST_ID]: "active" },
    floorUnlockState: { unlockedFloorIds: [...new Set([...state.floorUnlockState.unlockedFloorIds, UNIT3_FLOOR8_ID])] },
  }, UNIT3_FLOOR8_FLAGS.questAccepted);
}

/** 데네브 (speaker 테오): gold + potions + achievement exactly once (the weapon via completeUnit3QuestWithSpecialReward). */
export function completeUnit3Floor8Quest(state: GameSaveState): GameSaveState {
  if (getUnit3Floor8QuestPhase(state) !== "readyToComplete" || state.rewardClaimed[UNIT3_FLOOR8_QUEST_ID]) return state;
  return withFlags({
    ...state,
    playerState: { ...state.playerState, gold: state.playerState.gold + UNIT3_FLOOR8_REWARD.gold },
    inventoryState: changeItemQuantity(state.inventoryState, "potion-small", UNIT3_FLOOR8_REWARD.smallPotions),
    questState: { ...state.questState, [UNIT3_FLOOR8_QUEST_ID]: "completed" },
    rewardClaimed: { ...state.rewardClaimed, [UNIT3_FLOOR8_QUEST_ID]: true },
    achievementReceived: { ...state.achievementReceived, [UNIT3_FLOOR8_ACHIEVEMENT.id]: true },
  }, UNIT3_FLOOR8_FLAGS.questCompleted);
}

/** The final room story ended (played or skipped): floor cleared, full HP, back to the base camp. */
export function finishUnit3Floor8Run(state: GameSaveState): GameSaveState {
  return {
    ...withFlags(state, UNIT3_FLOOR8_FLAGS.finalStory),
    currentFloorId: null,
    currentFloorRun: null,
    playerState: { ...state.playerState, currentHp: state.playerState.maxHp },
    clearedFloorIds: [...new Set([...state.clearedFloorIds, UNIT3_FLOOR8_ID])],
  };
}
