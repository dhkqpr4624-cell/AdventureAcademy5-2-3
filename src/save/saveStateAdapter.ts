import { INITIAL_FLOOR_UNLOCK_STATE } from "../game/floor/floorDefinitions";
import type { FloorUnlockState } from "../game/floor/floorTypes";
import { INITIAL_PLAYER_STATE, type PlayerState } from "../game/player/playerState";
import { INITIAL_QUEST_STATE } from "../game/quest/questDefinitions";
import type { QuestState } from "../game/quest/questTypes";
import { INITIAL_STORY_ACTION_STATE, type StoryActionState } from "../game/story/storyActionTypes";
import { CURRENT_SAVE_VERSION, type CurrentSaveData } from "./saveTypes";
import { calculatePlayerMaxHp, INITIAL_INVENTORY_STATE, type InventoryState } from "../game/inventory/inventoryState";
import type { DungeonFloorRunState } from "../game/dungeon/dungeonTypes";
import { ACHIEVEMENT_DEFINITIONS } from "../data/achievementDefinitions";
import { parseFloor10Checkpoint, type Floor10Checkpoint } from "../game/chapter3/floor10/floor10Checkpoint";

export type GameSaveState = {
  playerState: PlayerState; questState: QuestState; floorUnlockState: FloorUnlockState;
  storyActionState: StoryActionState; playTimeSeconds: number;
  completedStoryIds: string[]; checkpointByStoryId: Record<string, string>;
  currentFloorId: string | null; clearedFloorIds: string[];
  inventoryState: InventoryState;
  floorBestCorrect: Record<string, number>;
  firstObjectiveEventSeen: Record<string, boolean>;
  rewardClaimed: Record<string, boolean>;
  achievementReceived: Record<string, boolean>;
  currentFloorRun: DungeonFloorRunState | null;
  /** final release hotfix: the Floor 10 Phase 3 checkpoint (null = none) */
  unit3Floor10Checkpoint: Floor10Checkpoint | null;
};
export const createInitialGameSaveState = (): GameSaveState => ({
  playerState: { ...INITIAL_PLAYER_STATE }, questState: { ...INITIAL_QUEST_STATE },
  floorUnlockState: { ...INITIAL_FLOOR_UNLOCK_STATE, unlockedFloorIds: [] },
  storyActionState: { ...INITIAL_STORY_ACTION_STATE, executedActionIds: [] },
  playTimeSeconds: 0, completedStoryIds: [], checkpointByStoryId: {},
  currentFloorId: null, clearedFloorIds: [],
  floorBestCorrect: {}, firstObjectiveEventSeen: {}, rewardClaimed: {}, achievementReceived: {},
  currentFloorRun: null,
  unit3Floor10Checkpoint: null,
  inventoryState: {
    items: { ...INITIAL_INVENTORY_STATE.items },
    equippedItemIds: { ...INITIAL_INVENTORY_STATE.equippedItemIds },
  },
});
export function createSaveDataFromGameState(state: GameSaveState): CurrentSaveData {
  const activeQuestId = Object.entries(state.questState).find(([, value]) => value === "active")?.[0] ?? null;
  const maxHp = calculatePlayerMaxHp(state.inventoryState);
  return {
    version: CURRENT_SAVE_VERSION, savedAt: new Date().toISOString(),
    playTimeSeconds: state.playTimeSeconds, player: {
      ...state.playerState,
      name: state.playerState.name ?? "",
      maxHp,
      currentHp: Math.min(state.playerState.currentHp, maxHp),
    },
    quests: { statuses: { ...state.questState }, activeQuestId },
    floors: { unlockedFloorIds: [...state.floorUnlockState.unlockedFloorIds] },
    story: { completedStoryIds: [...state.completedStoryIds], checkpointByStoryId: { ...state.checkpointByStoryId }, executedActionIds: [...state.storyActionState.executedActionIds] },
    dungeon: {
      currentFloorId: state.currentFloorId,
      clearedFloorIds: [...state.clearedFloorIds],
      currentFloorRun: state.currentFloorRun
        ? {
            ...state.currentFloorRun,
            roomProgress: Object.fromEntries(
              Object.entries(state.currentFloorRun.roomProgress).map(
                ([id, progress]) => [id, { ...progress }],
              ),
            ),
          }
        : null,
    },
    inventory: {
      items: { ...state.inventoryState.items },
      equippedItemIds: { ...state.inventoryState.equippedItemIds },
    },
    questProgress: {
      floorBestCorrect: { ...state.floorBestCorrect },
      firstObjectiveEventSeen: { ...state.firstObjectiveEventSeen },
      rewardClaimed: { ...state.rewardClaimed },
      achievementReceived: { ...state.achievementReceived },
    },
    ...(state.unit3Floor10Checkpoint ? { unit3Floor10Checkpoint: { ...state.unit3Floor10Checkpoint } } : {}),
  };
}
/**
 * Phase 7: the Floor 5 special reward changed from 독립군의 소총 (weapon) to 독립군의 군복 (armor). A save that holds
 * the rifle gets the uniform instead (once — never two), keeping the claim record (`rewardClaimed`), every other
 * weapon / armor and the equipped armor; a rifle in the weapon slot is replaced by an owned weapon (the basic wand
 * first) — the uniform is never put in the weapon slot, and no rifle (or its old crit bonus) remains.
 */
export const RETIRED_FLOOR5_RIFLE_ID = "weapon-independence-rifle";
export const FLOOR5_UNIFORM_ID = "armor-independence-uniform";
export function migrateRetiredFloor5Rifle(inventory: InventoryState): InventoryState {
  if ((inventory.items[RETIRED_FLOOR5_RIFLE_ID] ?? 0) <= 0 && inventory.equippedItemIds.weaponSkin !== RETIRED_FLOOR5_RIFLE_ID) return inventory;
  const items = { ...inventory.items };
  delete items[RETIRED_FLOOR5_RIFLE_ID];
  items[FLOOR5_UNIFORM_ID] = Math.max(1, Math.min(1, items[FLOOR5_UNIFORM_ID] ?? 0) || 1);
  let weaponSkin = inventory.equippedItemIds.weaponSkin;
  if (weaponSkin === RETIRED_FLOOR5_RIFLE_ID) {
    const owned = Object.keys(items).filter((id) => (items[id] ?? 0) > 0 && id.startsWith("weapon-"));
    weaponSkin = owned.includes("weapon-wooden-wand") ? "weapon-wooden-wand" : owned[0] ?? null;
  }
  return { items, equippedItemIds: { ...inventory.equippedItemIds, weaponSkin } };
}

export function applySaveDataToGameState(data: CurrentSaveData): GameSaveState {
  const inventoryState: InventoryState = migrateRetiredFloor5Rifle({
    items: { ...data.inventory.items },
    equippedItemIds: {
      weaponSkin: data.inventory.equippedItemIds.weaponSkin ?? null,
      armor: data.inventory.equippedItemIds.armor ?? null,
    },
  });
  const questState: QuestState = {
    ...INITIAL_QUEST_STATE,
    ...data.quests.statuses,
  };
  const firstObjectiveEventSeen = {
    ...data.questProgress.firstObjectiveEventSeen,
  };
  for (const achievement of ACHIEVEMENT_DEFINITIONS) {
    const questId = achievement.rewardStateId;
    const alreadyEarned =
      questState[questId] === "completed" ||
      Boolean(data.questProgress.rewardClaimed[questId]) ||
      Boolean(data.questProgress.achievementReceived[achievement.id]) ||
      (inventoryState.items[achievement.rewardItemId] ?? 0) > 0;
    if (alreadyEarned) {
      firstObjectiveEventSeen[`reward-revealed:${questId}`] = true;
    }
  }
  return {
    playerState: {
      ...data.player,
      maxHp: calculatePlayerMaxHp(inventoryState),
      currentHp: Math.min(data.player.currentHp, calculatePlayerMaxHp(inventoryState)),
    }, questState,
    floorUnlockState: { unlockedFloorIds: [...data.floors.unlockedFloorIds] as FloorUnlockState["unlockedFloorIds"] },
    storyActionState: { executedActionIds: [...data.story.executedActionIds] },
    playTimeSeconds: data.playTimeSeconds, completedStoryIds: [...data.story.completedStoryIds],
    checkpointByStoryId: { ...data.story.checkpointByStoryId },
    currentFloorId: data.dungeon.currentFloorId, clearedFloorIds: [...data.dungeon.clearedFloorIds],
    currentFloorRun: data.dungeon.currentFloorRun
      ? {
          ...data.dungeon.currentFloorRun,
          roomProgress: Object.fromEntries(
            Object.entries(data.dungeon.currentFloorRun.roomProgress).map(
              ([id, progress]) => [id, { ...progress }],
            ),
          ),
        }
      : null,
    inventoryState,
    floorBestCorrect: { ...data.questProgress.floorBestCorrect },
    firstObjectiveEventSeen,
    rewardClaimed: { ...data.questProgress.rewardClaimed },
    achievementReceived: { ...data.questProgress.achievementReceived },
    // missing (older saves) or malformed → no checkpoint; nothing is invented
    unit3Floor10Checkpoint: parseFloor10Checkpoint(data.unit3Floor10Checkpoint),
  };
}
