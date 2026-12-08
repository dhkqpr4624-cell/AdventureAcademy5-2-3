import type { DungeonMapDefinition, DungeonRoomNode, DungeonRoomProgress } from "../dungeon/dungeonTypes";
import { createSeededRandom } from "../dungeon/generation/seededRandom";
import { changeItemQuantity } from "../inventory/inventoryState";
import type { GameSaveState } from "../../save/saveStateAdapter";
import { UNIT3_FLOOR1_STORY_ROOM_IDS, findCartRoomId, hasFlag, type Unit3Flags, type Unit3QuestPhase } from "./unit3Floor1";
import { UNIT3_FLOOR4_QUEST_ID } from "./unit3Floor4";

/**
 * Unit 3 · Floor 5 — 3·1 운동 이후 통치 방식 변화와 달라진 사회 및 생활 (Phase 7 title fix). Quest: 국경 너머로 이어지는 길 (데네브).
 *
 * The Floor 1 dungeon flow on the same 3D street (no new map, no carrying / convoy system — the supplies are a
 * quest state only): start room (1920년대 거리, 문화 통치) → main-route room right after the start: 연락원 rescue
 * (story → normal fight with 검열의 먹물 → talk) → three dead-end story rooms IN ORDER 1 → 2 → 3
 * (물산장려 운동 → 봉오동 → 청산리; room 3 also needs the elite 일제 추격병 beaten in this run) → final room
 * (연락원의 은신처, dialogue only) → base camp. Persistence: flags in `firstObjectiveEventSeen` (no schema change).
 */
export const UNIT3_FLOOR5_ID = "unit3-floor-5" as const;
export const UNIT3_FLOOR5_QUEST_ID = "quest-unit3-floor-5";
export const UNIT3_FLOOR5_TITLE = "3·1 운동 이후 통치 방식 변화와 달라진 사회 및 생활";
export const UNIT3_FLOOR5_QUEST_TITLE = "국경 너머로 이어지는 길";

export const UNIT3_FLOOR5_FLAGS = {
  questAccepted: "unit3-floor-5:quest-accepted",
  startEvent: "unit3-floor-5:start-event",
  /** 연락원 rescued (story → fight → talk); the supply request is accepted with it */
  liaisonRescue: "unit3-floor-5:liaison-rescue",
  story1: "unit3-floor-5:story-1",
  story2: "unit3-floor-5:story-2",
  story3: "unit3-floor-5:story-3",
  /** the party keeps the name-erased supply record (internal quest state; written with story 3) */
  erasedRecordKept: "unit3-floor-5:erased-record-kept",
  finalStory: "unit3-floor-5:final-story",
  /** 아론 · 테오 in the ledger + the next search place (written with the final story) */
  ledgerChecked: "unit3-floor-5:ledger-checked",
  baseCampReturn: "unit3-floor-5:base-camp-return",
  questCompleted: "unit3-floor-5:quest-completed",
} as const;
export const UNIT3_FLOOR5_STORY_FLAGS = [UNIT3_FLOOR5_FLAGS.story1, UNIT3_FLOOR5_FLAGS.story2, UNIT3_FLOOR5_FLAGS.story3] as const;
export const UNIT3_FLOOR5_STORY_ROOM_IDS = UNIT3_FLOOR1_STORY_ROOM_IDS;
/**
 * Phase 6 Hotfix: the physical event rooms and the story progress are separate. story1–3 record how far the
 * story went (물산장려 → 봉오동 → 청산리, always in that order); these record which physical room was used.
 * Saves from before the hotfix have no room flag: there room i ↔ story i (the old fixed mapping).
 */
export const UNIT3_FLOOR5_EVENT_ROOM_FLAGS = ["unit3-floor-5:event-room-1", "unit3-floor-5:event-room-2", "unit3-floor-5:event-room-3"] as const;
const usesRoomFlags = (flags: Unit3Flags) => UNIT3_FLOOR5_EVENT_ROOM_FLAGS.some((flag) => hasFlag(flags, flag));
export function isUnit3Floor5EventRoomDone(flags: Unit3Flags, roomIndex: number): boolean {
  return usesRoomFlags(flags) ? hasFlag(flags, UNIT3_FLOOR5_EVENT_ROOM_FLAGS[roomIndex]) : hasFlag(flags, UNIT3_FLOOR5_STORY_FLAGS[roomIndex]);
}
/** The story the next unfinished event room plays (whatever room it is), or -1 when all three are done. */
export function getUnit3Floor5NextStoryIndex(flags: Unit3Flags): number {
  return UNIT3_FLOOR5_STORY_FLAGS.findIndex((flag) => !hasFlag(flags, flag));
}
/** Room flags to write when the story in room `roomIndex` ends (old saves first get their legacy rooms recorded). */
export function getUnit3Floor5RoomCompletionFlags(flags: Unit3Flags, roomIndex: number): string[] {
  const legacy = usesRoomFlags(flags) ? [] : UNIT3_FLOOR5_STORY_FLAGS.flatMap((flag, index) => hasFlag(flags, flag) ? [UNIT3_FLOOR5_EVENT_ROOM_FLAGS[index]] : []);
  return [...legacy, UNIT3_FLOOR5_EVENT_ROOM_FLAGS[roomIndex]];
}
/** "보급 경로" panel labels, same order as the story rooms. */
export const UNIT3_FLOOR5_ROUTE_PLACES = ["시장 (물산장려 운동)", "봉오동 (만주)", "청산리 (만주)"] as const;

export const UNIT3_FLOOR5_MONSTER_IDS = {
  ink: "unit3-f5-censorship-ink", // 검열의 먹물 (= 대본의 '검열하는 먹물 신문')
  sunsa: "unit3-f5-watching-sunsa", // 감시하는 순사
  pursuer: "unit3-f5-imperial-pursuer", // 일제 추격병 (elite; = '보급로를 막는 추격병')
} as const;

/** Phase 7: the special item is 독립군의 군복 (armor; was the rifle). `weaponItemId` is the camp popup's item field. */
export const UNIT3_FLOOR5_REWARD = { gold: 10, smallPotions: 2, weaponItemId: "armor-independence-uniform" } as const;
/** Floor 5 special reward: quest completed + distinct correct questions (the Floors 1–3 dungeon rule). */
export const UNIT3_FLOOR5_SPECIAL_REWARD = { itemId: "armor-independence-uniform", requiredCorrect: 7 } as const;
export const UNIT3_FLOOR5_ACHIEVEMENT = {
  id: "achievement-unit3-road-beyond-border",
  title: "국경 너머로 이어지는 길",
  description: "독립군의 보급을 돕고 아론과 테오의 흔적을 찾았다.",
} as const;

export function allFloor5StoryEventsDone(flags: Unit3Flags): boolean {
  return UNIT3_FLOOR5_STORY_FLAGS.every((flag) => hasFlag(flags, flag));
}

function asCombat(room: DungeonRoomNode, monsterId: string): DungeonRoomNode {
  return {
    ...room, type: "combat", eliteConfig: undefined, eventConfig: undefined,
    combatConfig: {
      monsterId,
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
      monsterId: UNIT3_FLOOR5_MONSTER_IDS.pursuer,
      questionSetId: room.eliteConfig?.questionSetId ?? "floor1-elite-a",
      attackDamage: room.eliteConfig?.attackDamage ?? 8,
      monsterPosition: room.explorationCameraPose.lookAt,
      combatCameraPose: room.explorationCameraPose,
    },
  };
}

/**
 * Floor 1 layout rules with the Floor 5 content: the rescue room (right after the start, the start's only exit,
 * so it always comes before every story room) is a mandatory 검열의 먹물 fight; the story rooms are required
 * dialogue rooms; exactly the generator's elite rooms (at least one, outside the story dead ends) are 일제 추격병
 * and are required (story 3 waits for one of them); other fights are 먹물 or 순사.
 */
export function prepareUnit3Floor5Map(map: DungeonMapDefinition, seed: string): DungeonMapDefinition {
  const random = createSeededRandom(`${seed}::unit3-floor-5-layout`);
  const rescueRoomId = findCartRoomId(map);
  const storyIds = new Set<string>(UNIT3_FLOOR5_STORY_ROOM_IDS);
  let rooms = map.rooms.map((room): DungeonRoomNode => {
    if (storyIds.has(room.id)) return { ...room, type: "empty", combatConfig: undefined, eliteConfig: undefined, eventConfig: undefined, isRequired: true };
    if (room.id === rescueRoomId) return { ...asCombat(room, UNIT3_FLOOR5_MONSTER_IDS.ink), isRequired: true };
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
    if (room.type === "combat" && room.id !== rescueRoomId && room.combatConfig) {
      return { ...room, combatConfig: { ...room.combatConfig, monsterId: random.next() < 0.5 ? UNIT3_FLOOR5_MONSTER_IDS.ink : UNIT3_FLOOR5_MONSTER_IDS.sunsa } };
    }
    if (room.type === "elite" && room.eliteConfig) return { ...asElite(room), isRequired: true };
    return room;
  });
  return { ...map, rooms };
}

/** Same as Floor 1: dialogue-only rooms are resolved by their permanent flags; the rescue fight is per run. */
export function applyUnit3Floor5Progress(map: DungeonMapDefinition, progress: Record<string, DungeonRoomProgress>, flags: Unit3Flags): Record<string, DungeonRoomProgress> {
  const next = { ...progress };
  UNIT3_FLOOR5_STORY_ROOM_IDS.forEach((roomId, index) => {
    if (map.rooms.some((room) => room.id === roomId)) next[roomId] = { roomId, eventCompleted: isUnit3Floor5EventRoomDone(flags, index) };
  });
  next[map.startRoomId] = { roomId: map.startRoomId, eventCompleted: hasFlag(flags, UNIT3_FLOOR5_FLAGS.startEvent) };
  return next;
}

export function getUnit3Floor5EliteRoomIds(map: Pick<DungeonMapDefinition, "rooms">): string[] {
  return map.rooms.filter((room) => room.type === "elite").map((room) => room.id);
}

/**
 * Story gate (`index` = the story about to play, not the room): every story needs the rescue first; 청산리 (3)
 * also needs an elite (일제 추격병) beaten in this run. The rooms themselves can be visited in any order.
 * Returns the exploration message when the story cannot be played yet (the room stays unresolved), else null.
 */
export function getUnit3Floor5StoryGate(index: number, flags: Unit3Flags, map: Pick<DungeonMapDefinition, "rooms">, progress: Record<string, DungeonRoomProgress>): string | null {
  if (!hasFlag(flags, UNIT3_FLOOR5_FLAGS.liaisonRescue)) return "연락원을 먼저 찾아야 할 것 같다.";
  if (index === 2 && !getUnit3Floor5EliteRoomIds(map).some((roomId) => progress[roomId]?.eventCompleted)) {
    return "보급로를 막는 추격병이 길을 막고 있다. 먼저 추격병을 물리치자.";
  }
  return null;
}

/** Floor 5 is offered (by 데네브) once the Floor 4 quest is completed. */
export function isUnit3Floor5Available(state: Pick<GameSaveState, "questState">): boolean {
  return state.questState[UNIT3_FLOOR4_QUEST_ID] === "completed";
}

export function getUnit3Floor5QuestPhase(state: Pick<GameSaveState, "questState" | "firstObjectiveEventSeen">): Unit3QuestPhase | "locked" {
  if (!isUnit3Floor5Available(state)) return "locked";
  const status = state.questState[UNIT3_FLOOR5_QUEST_ID];
  if (status === "completed") return "completed";
  if (status !== "active") return "notAccepted";
  return hasFlag(state.firstObjectiveEventSeen, UNIT3_FLOOR5_FLAGS.finalStory) ? "readyToComplete" : "active";
}

const withFlags = (state: GameSaveState, ...flags: string[]): GameSaveState => ({
  ...state,
  firstObjectiveEventSeen: { ...state.firstObjectiveEventSeen, ...Object.fromEntries(flags.map((flag) => [flag, true])) },
});

/** ① "거리로 가겠습니다." — quest accepted, Floor 5 unlocked. Idempotent; never before Floor 4 is completed. */
export function acceptUnit3Floor5Quest(state: GameSaveState): GameSaveState {
  if (!isUnit3Floor5Available(state)) return state;
  const status = state.questState[UNIT3_FLOOR5_QUEST_ID];
  if (status === "active" || status === "completed") return state;
  return withFlags({
    ...state,
    questState: { ...state.questState, [UNIT3_FLOOR5_QUEST_ID]: "active" },
    floorUnlockState: { unlockedFloorIds: [...new Set([...state.floorUnlockState.unlockedFloorIds, UNIT3_FLOOR5_ID])] },
  }, UNIT3_FLOOR5_FLAGS.questAccepted);
}

/** 데네브's report: gold + potions + achievement exactly once (the special item via completeUnit3QuestWithSpecialReward). */
export function completeUnit3Floor5Quest(state: GameSaveState): GameSaveState {
  if (getUnit3Floor5QuestPhase(state) !== "readyToComplete" || state.rewardClaimed[UNIT3_FLOOR5_QUEST_ID]) return state;
  return withFlags({
    ...state,
    playerState: { ...state.playerState, gold: state.playerState.gold + UNIT3_FLOOR5_REWARD.gold },
    inventoryState: changeItemQuantity(state.inventoryState, "potion-small", UNIT3_FLOOR5_REWARD.smallPotions),
    questState: { ...state.questState, [UNIT3_FLOOR5_QUEST_ID]: "completed" },
    rewardClaimed: { ...state.rewardClaimed, [UNIT3_FLOOR5_QUEST_ID]: true },
    achievementReceived: { ...state.achievementReceived, [UNIT3_FLOOR5_ACHIEVEMENT.id]: true },
  }, UNIT3_FLOOR5_FLAGS.questCompleted);
}

/** The hideout story ended (played or skipped): floor cleared, ledger checked, back to the base camp. */
export function finishUnit3Floor5Run(state: GameSaveState): GameSaveState {
  return {
    ...withFlags(state, UNIT3_FLOOR5_FLAGS.finalStory, UNIT3_FLOOR5_FLAGS.ledgerChecked),
    currentFloorId: null,
    currentFloorRun: null,
    playerState: { ...state.playerState, currentHp: state.playerState.maxHp },
    clearedFloorIds: [...new Set([...state.clearedFloorIds, UNIT3_FLOOR5_ID])],
  };
}
