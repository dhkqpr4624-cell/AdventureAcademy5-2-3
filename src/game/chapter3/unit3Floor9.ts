import type { DungeonMapDefinition, DungeonRoomNode, DungeonRoomProgress } from "../dungeon/dungeonTypes";
import { changeItemQuantity } from "../inventory/inventoryState";
import type { GameSaveState } from "../../save/saveStateAdapter";
import { UNIT3_FLOOR1_STORY_ROOM_IDS, findCartRoomId, hasFlag, type Unit3Flags, type Unit3QuestPhase } from "./unit3Floor1";
import { isUnit3Floor9Available } from "./unit3Floor8";

/**
 * Unit 3 · Floor 9 — 6·25 전쟁과 남겨진 사람들 (Phase 10). Quest: 돌아갈 집을 기억하며 (offered by and reported to 카이든).
 *
 * The Floor 8 dungeon flow on the same 3D street (no 2D map): start room (6·25 전쟁 발발 · 하늘 · 검은 인영) →
 * main-route room right after the start: mandatory resident (아이) rescue — story → normal fight with
 * 총을 든 검은 형체 → story → two dead-end story rooms in ANY physical order (the first new story room visited plays
 * event 1, the second event 2; a revisited room plays nothing) → after event 2 the third dead end opens: the elite
 * 포화의 그림자 → final room (story only, no fight) → base camp.
 *
 * Fight count is the Floor 8 count: the third story slot becomes the (only) elite, so the elite room the Floor 8
 * rule would have chosen becomes an empty room. Every other fight is 총을 든 검은 형체.
 * Persistence: flags in `firstObjectiveEventSeen` (no save schema change, Unit 3 save namespace).
 */
export const UNIT3_FLOOR9_ID = "unit3-floor-9" as const;
export const UNIT3_FLOOR9_QUEST_ID = "quest-unit3-floor-9";
export const UNIT3_FLOOR9_TITLE = "6·25 전쟁과 남겨진 사람들";
export const UNIT3_FLOOR9_QUEST_TITLE = "돌아갈 집을 기억하며";

export const UNIT3_FLOOR9_FLAGS = {
  questAccepted: "unit3-floor-9:quest-accepted",
  startEvent: "unit3-floor-9:start-event",
  /** the child was rescued (story → won fight → story) */
  rescue: "unit3-floor-9:rescue",
  story1: "unit3-floor-9:story-1",
  story2: "unit3-floor-9:story-2",
  /** final room story ended (played or skipped) — Floor 9 cleared */
  finalStory: "unit3-floor-9:final-story",
  questCompleted: "unit3-floor-9:quest-completed",
  /** first camp return after the final room (standings scene) — once */
  baseCampReturn: "unit3-floor-9:base-camp-return",
  /** Dungeon 10 may be offered next (Dungeon 10 itself is not implemented) */
  dungeon10Ready: "unit3-floor-9:dungeon10-ready",
} as const;
export const UNIT3_FLOOR9_STORY_FLAGS = [UNIT3_FLOOR9_FLAGS.story1, UNIT3_FLOOR9_FLAGS.story2] as const;
/** The two story dead ends (two of the Floor 1 layout's story dead ends) … */
export const UNIT3_FLOOR9_STORY_ROOM_IDS = [UNIT3_FLOOR1_STORY_ROOM_IDS[0], UNIT3_FLOOR1_STORY_ROOM_IDS[1]] as const;
/** … and the third one holds the elite, opened after event 2. */
export const UNIT3_FLOOR9_ELITE_ROOM_ID = UNIT3_FLOOR1_STORY_ROOM_IDS[2];
export const UNIT3_FLOOR9_EVENT_ROOM_FLAGS = ["unit3-floor-9:event-room-1", "unit3-floor-9:event-room-2"] as const;

export function isUnit3Floor9EventRoomDone(flags: Unit3Flags, roomIndex: number): boolean {
  return hasFlag(flags, UNIT3_FLOOR9_EVENT_ROOM_FLAGS[roomIndex]);
}
export function getUnit3Floor9NextStoryIndex(flags: Unit3Flags): number {
  return UNIT3_FLOOR9_STORY_FLAGS.findIndex((flag) => !hasFlag(flags, flag));
}
export function getUnit3Floor9RoomCompletionFlags(_flags: Unit3Flags, roomIndex: number): string[] {
  return [UNIT3_FLOOR9_EVENT_ROOM_FLAGS[roomIndex]];
}
export const UNIT3_FLOOR9_RESCUE_GATE_MESSAGE = "먼저 위험에 처한 주민을 도와야 할 것 같다.";
export const UNIT3_FLOOR9_ELITE_GATE_MESSAGE = "짙은 포연이 길을 막고 있다. 다른 곳을 먼저 살펴보자.";
/** The story rooms need the rescue first. */
export function getUnit3Floor9StoryGate(_index: number, flags: Unit3Flags): string | null {
  return hasFlag(flags, UNIT3_FLOOR9_FLAGS.rescue) ? null : UNIT3_FLOOR9_RESCUE_GATE_MESSAGE;
}
/** Entering the elite dead end needs event 2 (the move is cancelled with a message). */
export function getUnit3Floor9RoomGate(roomId: string, flags: Unit3Flags): string | null {
  if (roomId !== UNIT3_FLOOR9_ELITE_ROOM_ID) return null;
  return hasFlag(flags, UNIT3_FLOOR9_FLAGS.story2) ? null : UNIT3_FLOOR9_ELITE_GATE_MESSAGE;
}

export const UNIT3_FLOOR9_MONSTER_IDS = {
  armed: "unit3-f9-armed-black-figure", // 총을 든 검은 형체 (normal)
  shellfire: "unit3-f9-shadow-of-shellfire", // 포화의 그림자 (elite)
} as const;

/** Odd floors ≥ 3 give armor (getFloorRewardKind); +20 max HP by getArmorMaxHpBonusForFloor(9). */
export const UNIT3_FLOOR9_ARMOR_ID = "armor-korean-war-vest";
export const UNIT3_FLOOR9_REWARD = { gold: 10, smallPotions: 2, weaponItemId: UNIT3_FLOOR9_ARMOR_ID } as const;
export const UNIT3_FLOOR9_SPECIAL_REWARD = { itemId: UNIT3_FLOOR9_ARMOR_ID, requiredCorrect: 7 } as const;
export const UNIT3_FLOOR9_ACHIEVEMENT = {
  id: "achievement-unit3-remembering-home",
  title: "돌아갈 집을 기억하며",
  description: "전쟁 속 사람들을 돕고 던전의 중심으로 이어지는 길을 찾았다.",
} as const;

function asCombat(room: DungeonRoomNode): DungeonRoomNode {
  return {
    ...room, type: "combat", eliteConfig: undefined, eventConfig: undefined,
    combatConfig: {
      monsterId: UNIT3_FLOOR9_MONSTER_IDS.armed,
      questionSetId: room.combatConfig?.questionSetId ?? room.eliteConfig?.questionSetId ?? "normal-garlic-a",
      monsterPosition: room.explorationCameraPose.lookAt,
      combatCameraPose: room.explorationCameraPose,
    },
  };
}
function asElite(room: DungeonRoomNode, questionSetId?: string): DungeonRoomNode {
  return {
    ...room, type: "elite", combatConfig: undefined, eventConfig: undefined, isRequired: true,
    eliteConfig: {
      monsterId: UNIT3_FLOOR9_MONSTER_IDS.shellfire,
      questionSetId: questionSetId ?? room.eliteConfig?.questionSetId ?? "floor1-elite-a",
      attackDamage: 8,
      monsterPosition: room.explorationCameraPose.lookAt,
      combatCameraPose: room.explorationCameraPose,
    },
  };
}
const asEmpty = (room: DungeonRoomNode): DungeonRoomNode => ({ ...room, type: "empty", combatConfig: undefined, eliteConfig: undefined, eventConfig: undefined, isRequired: false });

/**
 * Floor 8 layout rules with the Floor 9 content. The rescue room (the start's only exit) is the mandatory normal
 * fight; the two story rooms are required dialogue rooms; the third story dead end is the elite. The elite the
 * Floor 8 rule would place elsewhere (an existing elite, else the first combat by id) becomes empty, so the number
 * of fights — and of questions — is the Floor 8 number.
 */
export function prepareUnit3Floor9Map(map: DungeonMapDefinition, _seed: string): DungeonMapDefinition {
  const rescueRoomId = findCartRoomId(map);
  const storyIds = new Set<string>(UNIT3_FLOOR9_STORY_ROOM_IDS);
  const flexible = map.rooms
    .filter((room) => room.id !== rescueRoomId && !storyIds.has(room.id) && room.id !== UNIT3_FLOOR9_ELITE_ROOM_ID && room.type !== "start" && !room.isFinalQuestRoom)
    .sort((a, b) => a.id.localeCompare(b.id));
  const displaced = flexible.find((room) => room.type === "elite") ?? flexible.find((room) => room.type === "combat") ?? null;
  const rooms = map.rooms.map((room): DungeonRoomNode => {
    if (storyIds.has(room.id)) return { ...room, type: "empty", combatConfig: undefined, eliteConfig: undefined, eventConfig: undefined, isRequired: true };
    if (room.id === UNIT3_FLOOR9_ELITE_ROOM_ID) return asElite(room, displaced?.eliteConfig?.questionSetId);
    if (room.id === rescueRoomId) return { ...asCombat(room), isRequired: true };
    if (room.type === "start" || room.isFinalQuestRoom) return room;
    if (displaced && room.id === displaced.id) return asEmpty(room);
    if (room.type === "combat" || room.type === "elite") return { ...asCombat(room), isRequired: false };
    return { ...room, isRequired: false };
  });
  return { ...map, rooms };
}

/** Dialogue-only rooms (start, the two event rooms) are resolved by their permanent flags; fights are per run. */
export function applyUnit3Floor9Progress(map: DungeonMapDefinition, progress: Record<string, DungeonRoomProgress>, flags: Unit3Flags): Record<string, DungeonRoomProgress> {
  const next = { ...progress };
  UNIT3_FLOOR9_STORY_ROOM_IDS.forEach((roomId, index) => {
    if (map.rooms.some((room) => room.id === roomId)) next[roomId] = { roomId, eventCompleted: isUnit3Floor9EventRoomDone(flags, index) };
  });
  next[map.startRoomId] = { roomId: map.startRoomId, eventCompleted: hasFlag(flags, UNIT3_FLOOR9_FLAGS.startEvent) };
  return next;
}

export { isUnit3Floor9Available };

export function getUnit3Floor9QuestPhase(state: Pick<GameSaveState, "questState" | "firstObjectiveEventSeen">): Unit3QuestPhase | "locked" {
  if (!isUnit3Floor9Available(state)) return "locked";
  const status = state.questState[UNIT3_FLOOR9_QUEST_ID];
  if (status === "completed") return "completed";
  if (status !== "active") return "notAccepted";
  return hasFlag(state.firstObjectiveEventSeen, UNIT3_FLOOR9_FLAGS.finalStory) ? "readyToComplete" : "active";
}

const withFlags = (state: GameSaveState, ...flags: string[]): GameSaveState => ({
  ...state,
  firstObjectiveEventSeen: { ...state.firstObjectiveEventSeen, ...Object.fromEntries(flags.map((flag) => [flag, true])) },
});

/** ① accept — quest active, Floor 9 unlocked. Idempotent; never before Floor 8 is completed. */
export function acceptUnit3Floor9Quest(state: GameSaveState): GameSaveState {
  if (!isUnit3Floor9Available(state)) return state;
  const status = state.questState[UNIT3_FLOOR9_QUEST_ID];
  if (status === "active" || status === "completed") return state;
  return withFlags({
    ...state,
    questState: { ...state.questState, [UNIT3_FLOOR9_QUEST_ID]: "active" },
    floorUnlockState: { unlockedFloorIds: [...new Set([...state.floorUnlockState.unlockedFloorIds, UNIT3_FLOOR9_ID])] },
  }, UNIT3_FLOOR9_FLAGS.questAccepted);
}

/**
 * 카이든: gold + potions + achievement exactly once (the armor via completeUnit3QuestWithSpecialReward), and the
 * Dungeon 10-ready flag. Dungeon 10 is NOT implemented: nothing reads that flag to open a floor yet.
 */
export function completeUnit3Floor9Quest(state: GameSaveState): GameSaveState {
  if (getUnit3Floor9QuestPhase(state) !== "readyToComplete" || state.rewardClaimed[UNIT3_FLOOR9_QUEST_ID]) return state;
  return withFlags({
    ...state,
    playerState: { ...state.playerState, gold: state.playerState.gold + UNIT3_FLOOR9_REWARD.gold },
    inventoryState: changeItemQuantity(state.inventoryState, "potion-small", UNIT3_FLOOR9_REWARD.smallPotions),
    questState: { ...state.questState, [UNIT3_FLOOR9_QUEST_ID]: "completed" },
    rewardClaimed: { ...state.rewardClaimed, [UNIT3_FLOOR9_QUEST_ID]: true },
    achievementReceived: { ...state.achievementReceived, [UNIT3_FLOOR9_ACHIEVEMENT.id]: true },
  }, UNIT3_FLOOR9_FLAGS.questCompleted, UNIT3_FLOOR9_FLAGS.dungeon10Ready);
}

/** The final room story ended (played or skipped): floor cleared, full HP, back to the base camp. */
export function finishUnit3Floor9Run(state: GameSaveState): GameSaveState {
  return {
    ...withFlags(state, UNIT3_FLOOR9_FLAGS.finalStory),
    currentFloorId: null,
    currentFloorRun: null,
    playerState: { ...state.playerState, currentHp: state.playerState.maxHp },
    clearedFloorIds: [...new Set([...state.clearedFloorIds, UNIT3_FLOOR9_ID])],
  };
}
