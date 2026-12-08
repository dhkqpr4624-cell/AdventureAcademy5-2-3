import type { DungeonMapDefinition, DungeonRoomNode, DungeonRoomProgress } from "../dungeon/dungeonTypes";
import { createSeededRandom } from "../dungeon/generation/seededRandom";
import { changeItemQuantity } from "../inventory/inventoryState";
import type { GameSaveState } from "../../save/saveStateAdapter";
import { UNIT3_FLOOR1_STORY_ROOM_IDS, findCartRoomId, hasFlag, type Unit3Flags, type Unit3QuestPhase } from "./unit3Floor1";
import { UNIT3_FLOOR5_QUEST_ID } from "./unit3Floor5";

/**
 * Unit 3 · Floor 6 — 3·1 운동 이후 통치 방식 변화와 달라진 사회 및 생활(2). Quest: 사라지지 않도록 (데네브).
 *
 * The Floor 5 dungeon flow on the same 3D street (no new map / system): start room (민족 말살 통치) → main-route
 * room right after the start: 연구자 rescue (story → normal fight with 창씨개명 명부 → talk) → two dead-end story
 * rooms in ANY physical order (the first one visited plays event 1, the second event 2): event 1 is a story →
 * elite fight with 민족 말살 집행자 → story (complete only after the after-story; a lost fight completes nothing),
 * event 2 is dialogue only → full exploration (Phase 6 Hotfix 2) → final room: the 대한민국 임시정부 secret
 * hideout (door illustrations, then the 2D event map) → base camp. The third dead end of the Floor 1 layout is a
 * plain 창씨개명 명부 fight. Persistence: flags in `firstObjectiveEventSeen` (no schema change).
 */
export const UNIT3_FLOOR6_ID = "unit3-floor-6" as const;
export const UNIT3_FLOOR6_QUEST_ID = "quest-unit3-floor-6";
export const UNIT3_FLOOR6_TITLE = "3·1 운동 이후 통치 방식 변화와 달라진 사회 및 생활(2)";
export const UNIT3_FLOOR6_QUEST_TITLE = "사라지지 않도록";

export const UNIT3_FLOOR6_FLAGS = {
  questAccepted: "unit3-floor-6:quest-accepted",
  startEvent: "unit3-floor-6:start-event",
  /** 연구자 rescued (story → fight → talk) */
  researcherRescue: "unit3-floor-6:researcher-rescue",
  /** event 1: 강제 동원 주민 구출 (written after the post-fight story only) */
  story1: "unit3-floor-6:story-1",
  /** event 2: 전형필과 조선어 학회 연구자 (암호 쪽지 + 전달 물품 carried automatically) */
  story2: "unit3-floor-6:story-2",
  /** final room: secret hideout event (door → 2D map; played or skipped) — Floor 6 cleared */
  finalStory: "unit3-floor-6:final-story",
  questCompleted: "unit3-floor-6:quest-completed",
} as const;
export const UNIT3_FLOOR6_STORY_FLAGS = [UNIT3_FLOOR6_FLAGS.story1, UNIT3_FLOOR6_FLAGS.story2] as const;
/** The two dead-end event rooms (the Floor 1 layout's first two story dead ends). */
export const UNIT3_FLOOR6_STORY_ROOM_IDS = [UNIT3_FLOOR1_STORY_ROOM_IDS[0], UNIT3_FLOOR1_STORY_ROOM_IDS[1]] as const;
/** The third Floor 1 dead end — a plain fight room on Floor 6. */
export const UNIT3_FLOOR6_PLAIN_DEAD_END_ID = UNIT3_FLOOR1_STORY_ROOM_IDS[2];
/** Physical event rooms (separate from the story progress, as on Floor 5 after its hotfix). */
export const UNIT3_FLOOR6_EVENT_ROOM_FLAGS = ["unit3-floor-6:event-room-1", "unit3-floor-6:event-room-2"] as const;

/** Room `roomIndex` of the Floor 1 story-room list is finished (index 2 is not an event room on this floor). */
export function isUnit3Floor6EventRoomDone(flags: Unit3Flags, roomIndex: number): boolean {
  if (roomIndex >= UNIT3_FLOOR6_EVENT_ROOM_FLAGS.length) return true;
  return hasFlag(flags, UNIT3_FLOOR6_EVENT_ROOM_FLAGS[roomIndex]);
}
/** Event 1 in the first unfinished room visited, event 2 in the next one; -1 when both are done. */
export function getUnit3Floor6NextStoryIndex(flags: Unit3Flags): number {
  return UNIT3_FLOOR6_STORY_FLAGS.findIndex((flag) => !hasFlag(flags, flag));
}
export function getUnit3Floor6RoomCompletionFlags(_flags: Unit3Flags, roomIndex: number): string[] {
  return roomIndex < UNIT3_FLOOR6_EVENT_ROOM_FLAGS.length ? [UNIT3_FLOOR6_EVENT_ROOM_FLAGS[roomIndex]] : [];
}

export const UNIT3_FLOOR6_MONSTER_IDS = {
  register: "unit3-f6-name-change-register", // 창씨개명 명부 (normal)
  enforcer: "unit3-f6-assimilation-enforcer", // 민족 말살 집행자 (elite)
} as const;

export const UNIT3_FLOOR6_REWARD = { gold: 10, smallPotions: 2, weaponItemId: "weapon-lunchbox-bomb" } as const;
/** Floor 6 special reward: quest completed + distinct correct questions (the Floors 1–5 rule and count). */
export const UNIT3_FLOOR6_SPECIAL_REWARD = { itemId: "weapon-lunchbox-bomb", requiredCorrect: 7 } as const;
export const UNIT3_FLOOR6_ACHIEVEMENT = {
  id: "achievement-unit3-not-to-disappear",
  title: "사라지지 않도록",
  description: "강제 동원 피해 주민과 소중한 기록을 지키고 아론과 테오를 찾아냈다.",
} as const;

export function allFloor6StoryEventsDone(flags: Unit3Flags): boolean {
  return UNIT3_FLOOR6_STORY_FLAGS.every((flag) => hasFlag(flags, flag));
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
      monsterId: UNIT3_FLOOR6_MONSTER_IDS.enforcer,
      questionSetId: room.eliteConfig?.questionSetId ?? "floor1-elite-a",
      attackDamage: room.eliteConfig?.attackDamage ?? 8,
      monsterPosition: room.explorationCameraPose.lookAt,
      combatCameraPose: room.explorationCameraPose,
    },
  };
}

/**
 * Floor 1 layout rules with the Floor 6 content: the rescue room (right after the start — the start's only exit,
 * so it always comes before both event rooms) is a mandatory 창씨개명 명부 fight; both event rooms are elite rooms
 * (민족 말살 집행자) so whichever is visited first can hold event 1's fight with its own quiz assignment (event 2's
 * room never fights: its story resolves it); the third dead end is a plain fight; the generator's other elites are
 * 민족 말살 집행자, other fights 창씨개명 명부. Every room must be explored anyway (Phase 6 Hotfix 2).
 */
export function prepareUnit3Floor6Map(map: DungeonMapDefinition, seed: string): DungeonMapDefinition {
  const random = createSeededRandom(`${seed}::unit3-floor-6-layout`);
  void random;
  const rescueRoomId = findCartRoomId(map);
  const storyIds = new Set<string>(UNIT3_FLOOR6_STORY_ROOM_IDS);
  const rooms = map.rooms.map((room): DungeonRoomNode => {
    if (storyIds.has(room.id)) return { ...asElite(room), isRequired: true };
    if (room.id === rescueRoomId) return { ...asCombat(room, UNIT3_FLOOR6_MONSTER_IDS.register), isRequired: true };
    if (room.id === UNIT3_FLOOR6_PLAIN_DEAD_END_ID) return { ...asCombat(room, UNIT3_FLOOR6_MONSTER_IDS.register), isRequired: true };
    if (room.type === "start" || room.isFinalQuestRoom) return room;
    if (room.type === "elite") return { ...asElite(room), isRequired: true };
    if (room.type === "combat") return { ...asCombat(room, UNIT3_FLOOR6_MONSTER_IDS.register), isRequired: false };
    return { ...room, isRequired: false };
  });
  return { ...map, rooms };
}

/** Event rooms are resolved by their permanent room flags; the fights (rescue included) are per run. */
export function applyUnit3Floor6Progress(map: DungeonMapDefinition, progress: Record<string, DungeonRoomProgress>, flags: Unit3Flags): Record<string, DungeonRoomProgress> {
  const next = { ...progress };
  UNIT3_FLOOR6_STORY_ROOM_IDS.forEach((roomId, index) => {
    if (map.rooms.some((room) => room.id === roomId)) next[roomId] = { roomId, eventCompleted: isUnit3Floor6EventRoomDone(flags, index) };
  });
  next[map.startRoomId] = { roomId: map.startRoomId, eventCompleted: hasFlag(flags, UNIT3_FLOOR6_FLAGS.startEvent) };
  return next;
}

/** Both events need the researcher rescued first (the rescue room is the start's only exit, so this never blocks a path). */
export function getUnit3Floor6StoryGate(_index: number, flags: Unit3Flags): string | null {
  return hasFlag(flags, UNIT3_FLOOR6_FLAGS.researcherRescue) ? null : "연구자를 먼저 찾아야 할 것 같다.";
}

/** Floor 6 is offered (by 데네브) once the Floor 5 quest is completed. */
export function isUnit3Floor6Available(state: Pick<GameSaveState, "questState">): boolean {
  return state.questState[UNIT3_FLOOR5_QUEST_ID] === "completed";
}

export function getUnit3Floor6QuestPhase(state: Pick<GameSaveState, "questState" | "firstObjectiveEventSeen">): Unit3QuestPhase | "locked" {
  if (!isUnit3Floor6Available(state)) return "locked";
  const status = state.questState[UNIT3_FLOOR6_QUEST_ID];
  if (status === "completed") return "completed";
  if (status !== "active") return "notAccepted";
  return hasFlag(state.firstObjectiveEventSeen, UNIT3_FLOOR6_FLAGS.finalStory) ? "readyToComplete" : "active";
}

const withFlags = (state: GameSaveState, ...flags: string[]): GameSaveState => ({
  ...state,
  firstObjectiveEventSeen: { ...state.firstObjectiveEventSeen, ...Object.fromEntries(flags.map((flag) => [flag, true])) },
});

/** ① "두 사람을 찾으러 가겠습니다." — quest accepted, Floor 6 unlocked. Idempotent; never before Floor 5 is completed. */
export function acceptUnit3Floor6Quest(state: GameSaveState): GameSaveState {
  if (!isUnit3Floor6Available(state)) return state;
  const status = state.questState[UNIT3_FLOOR6_QUEST_ID];
  if (status === "active" || status === "completed") return state;
  return withFlags({
    ...state,
    questState: { ...state.questState, [UNIT3_FLOOR6_QUEST_ID]: "active" },
    floorUnlockState: { unlockedFloorIds: [...new Set([...state.floorUnlockState.unlockedFloorIds, UNIT3_FLOOR6_ID])] },
  }, UNIT3_FLOOR6_FLAGS.questAccepted);
}

/** 데네브's report: gold + potions + achievement exactly once (the special item via completeUnit3QuestWithSpecialReward). */
export function completeUnit3Floor6Quest(state: GameSaveState): GameSaveState {
  if (getUnit3Floor6QuestPhase(state) !== "readyToComplete" || state.rewardClaimed[UNIT3_FLOOR6_QUEST_ID]) return state;
  return withFlags({
    ...state,
    playerState: { ...state.playerState, gold: state.playerState.gold + UNIT3_FLOOR6_REWARD.gold },
    inventoryState: changeItemQuantity(state.inventoryState, "potion-small", UNIT3_FLOOR6_REWARD.smallPotions),
    questState: { ...state.questState, [UNIT3_FLOOR6_QUEST_ID]: "completed" },
    rewardClaimed: { ...state.rewardClaimed, [UNIT3_FLOOR6_QUEST_ID]: true },
    achievementReceived: { ...state.achievementReceived, [UNIT3_FLOOR6_ACHIEVEMENT.id]: true },
  }, UNIT3_FLOOR6_FLAGS.questCompleted);
}

/**
 * The hideout event ended (played or skipped): floor cleared, back to the base camp. 아론 and 테오 stay at the
 * hideout — nothing marks them rescued, nothing adds them to the camp (Floor 7).
 */
export function finishUnit3Floor6Run(state: GameSaveState): GameSaveState {
  return {
    ...withFlags(state, UNIT3_FLOOR6_FLAGS.finalStory),
    currentFloorId: null,
    currentFloorRun: null,
    playerState: { ...state.playerState, currentHp: state.playerState.maxHp },
    clearedFloorIds: [...new Set([...state.clearedFloorIds, UNIT3_FLOOR6_ID])],
  };
}
