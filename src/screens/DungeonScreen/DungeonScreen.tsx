import { createQuestionAttemptSeed, getQuestionMapSeed } from "../../game/dungeon/questionAttemptSeed";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { createToonShading } from "../../three/toon/toonShading";
import type { ScreenId } from "../../app/routes";
import {
  CombatDialoguePanel,
  type CombatDialogueMode,
} from "../../components/combat/CombatDialoguePanel";
import { runNormalCombatChecks } from "../../game/combat/normalCombatChecks";
import { runCriticalChecks } from "../../game/combat/criticalChecks";
import { runPotionChecks } from "../../game/combat/potionChecks";
import { runEliteCombatChecks } from "../../game/combat/eliteCombatChecks";
import { GRID_ATTACK_VFX, INDEPENDENCE_RIFLE_HIT_VFX, POWERFUL_IMPACT_VFX, UIBYEONG_HWANDO_SLASH_VFX, resolveWeaponAttackVfxId, type GridAttackVfxSpec } from "../../game/combat/attackVfxDefinitions";
import { GridAttackVfx } from "../../game/combat/GridAttackVfx";
import { runDungeonMapChecks } from "../../game/dungeon/dungeonMapChecks";
import { runDungeonCameraChecks } from "../../game/dungeon/dungeonCameraChecks";
import { runDungeonCompletionChecks } from "../../game/dungeon/dungeonCompletionChecks";
import {
  getDungeonQuestionSet,
  runDungeonQuestionChecks,
} from "../../game/dungeon/dungeonQuestionSets";
import {
  completeRoomEvent,
  completeRoomEventWithResult,
  restoreRoomProgress,
  shouldCompleteCombatRoom,
  shouldCompleteEliteRoom,
} from "../../game/dungeon/dungeonRoomProgress";
import { resolveRoomEntry } from "../../game/dungeon/RoomEventController";
import {
  advanceTrapIntro,
  getTrapIntroStep,
  getTreasurePromptStep,
  type DungeonEventFlowPhase,
} from "../../game/dungeon/dungeonEventFlowResolver";
import { runDungeonEventFlowChecks } from "../../game/dungeon/dungeonEventFlowChecks";
import { runDungeonRoomEventChecks } from "../../game/dungeon/dungeonRoomEventChecks";
import { resolveDungeonRoomEvent } from "../../game/dungeon/dungeonRoomEventResolver";
import { applyDungeonPlayerHealing } from "../../game/dungeon/dungeonPlayerState";
import { runDungeonPlayerStateChecks } from "../../game/dungeon/dungeonPlayerStateChecks";
import { runEliteRoomChecks } from "../../game/dungeon/eliteRoomChecks";
import {
  getConnectionsForRoomFromMap,
  getDungeonRoomFromMap,
} from "../../game/dungeon/dungeonRuntimeMap";
import { createDungeonRun } from "../../game/dungeon/generation/floor1DungeonRuntime";
import { createSeededRandom } from "../../game/dungeon/generation/seededRandom";
import type {
  DungeonDirection,
  DungeonFloorRunState,
  DungeonMapDefinition,
  DungeonRoomNode,
  DungeonRoomProgress,
  TraversableDungeonConnection,
} from "../../game/dungeon/dungeonTypes";
import {
  DUNGEON_CANONICAL_YAW,
  buildDungeonNavigationPath,
} from "../../game/dungeon/navigation/dungeonNavigationPathBuilder";
import { labelDungeonNavigationRoutes } from "../../game/dungeon/navigation/dungeonNavigationLabelResolver";
import treasureClosedUrl from "../../assets/dungeon/events/treasure_closed.png";
import treasureOpenUrl from "../../assets/dungeon/events/treasure_open.png";
import trapIdleUrl from "../../assets/dungeon/events/trap_idle.png";
import trapTriggeredUrl from "../../assets/dungeon/events/trap_triggered.png";
import {
  getPotionHealAmount,
  resolvePotionUse,
  type PotionKind,
  type PotionUseResult,
} from "../../game/combat/potionResolver";
import {
  DEFAULT_CRITICAL_CHANCE,
  applyCriticalResult,
  consumeEnemyTurnSkip,
  resolveCritical,
  type CriticalCombatState,
} from "../../game/combat/criticalResolver";
import {
  resolveNormalCombat,
  type NormalCombatResolution,
} from "../../game/combat/normalCombatResolver";
import {
  ELITE_COMBAT_QUESTION_COUNT,
  resolveEliteCombat,
  type EliteCombatResolution,
} from "../../game/combat/eliteCombatResolver";
import {
  getMonsterVisualDefinition,
  type MonsterVisualDefinition,
} from "../../game/monster/monsterDefinitions";
import type { QuestionResult } from "../../types/question";
import { QuestionScreen } from "../QuestionScreen/QuestionScreen";
import { MonsterAnimationController } from "../../three/monster/MonsterAnimationController";
import { DungeonCameraController } from "../../three/dungeon/DungeonCameraController";
import { registerUnit3Floor9SkyLook } from "../../game/chapter3/floor9Camera";
import {
  getSwordDefinitionForEquippedItem,
  SwordViewModel,
} from "../../three/weapon/SwordViewModel";
import {
  WeaponAnimationController,
  type WeaponAttackType,
} from "../../three/weapon/WeaponAnimationController";
import { PlayerStatusBar } from "../../components/PlayerStatusBar";
import { ItemIcon } from "../../components/ItemIcon";
import { getItemDefinition } from "../../game/inventory/itemDefinitions";
import type { PlayerState } from "../../game/player/playerState";
import type { Dispatch, SetStateAction } from "react";
import { resolvePlayerDamage } from "../../game/player/playerDamageResolver";
import { DungeonExitButton } from "../../components/DungeonExitButton";
import { DungeonExitConfirmDialog } from "../../components/DungeonExitConfirmDialog";
import { PlayerDefeatedOverlay } from "../../components/PlayerDefeatedOverlay";
import { loadDungeonTextureSet, disposeDungeonTextureSet } from "../../three/dungeon/visuals/dungeonTextureRegistry";
import { assembleDungeonVisuals } from "../../three/dungeon/visuals/DungeonVisualAssembler";
import { FLOOR1_STANDARD_ROOM } from "../../three/dungeon/visuals/roomVisualTemplates";
import { FLOOR1_STANDARD_CORRIDOR } from "../../three/dungeon/visuals/corridorTemplates";
import type { DungeonVisualAssembly } from "../../three/dungeon/visuals/dungeonVisualTypes";
import {
  DUNGEON_EVENT_VISUAL_PLACEMENT,
  applyDungeonEventVisualVerticalOffset,
} from "../../game/dungeon/dungeonEventVisualPlacement";
import { resolveDungeonExitButtonState } from "../../game/dungeon/dungeonExitButtonResolver";
import { playRandomizedOneShot } from "../../game/audioOneShot";
import { playBgm, stopBgm } from "../../game/audioBgm";
import {
  DUNGEON10_DODGE_FAILURE_DAMAGE,
  DUNGEON10_WRONG_ANSWER_DAMAGE,
  runBossDamageBalanceChecks,
} from "../../game/bossCombat/bossDamageBalance";
import { createBossQuizAttemptSeed } from "../../game/bossCombat/BossQuizFlow";
import { allocateDungeonRunQuestions } from "../../game/dungeon/dungeonRunQuestionAllocator";
import { resolveDungeonGoldDrop } from "../../game/dungeon/dungeonGoldDropResolver";
import { changeItemQuantity, getItemQuantity, type InventoryState } from "../../game/inventory/inventoryState";
import { DungeonReturnPrompt } from "../../components/MemoryFragmentEvent";
import { TornClothEvent } from "../../components/TornClothEvent";
import { PrehistoryArtifactEvent, type PrehistoryArtifactId } from "../../components/PrehistoryArtifactEvent";
import tornClothFoundUrl from "../../assets/quest/torn-cloth-found.png";
import handAxeFoundUrl from "../../assets/quest/hand-axe-found.png";
import tangedPointFoundUrl from "../../assets/quest/tanged-point-found.png";
import potteryFoundUrl from "../../assets/quest/comb-pattern-pottery-found.png";
import {
  getFloorNumber,
  getMonsterDamageForFloor,
  getWrongAnswerDamageForFloor,
} from "../../game/balance/floorBalance";
import { DungeonMinimap } from "../../components/DungeonMinimap";
import { DungeonFloorIntro } from "../../components/DungeonFloorIntro";
import {
  canEnterFinalRoom,
  canEnterFinalRoomAfterFullExploration,
  isFinalRoom,
} from "../../game/dungeon/dungeonExplorationResolver";
import type { FloorId } from "../../game/floor/floorTypes";
import { dungeonDialogue } from "../../game/dungeon/dungeonDialogue";
import {
  getItemCollectionQuestRuleForFloor,
  shouldRunItemCollectionQuestEvent,
} from "../../game/quest/itemCollectionQuestRules";
import type { QuestStatus } from "../../game/quest/questTypes";
import { createDungeon4SeaEnvironment } from "../../three/dungeon/Dungeon4SeaEnvironment";
import { areGyeongseongAssetsLoaded, createGyeongseongEnvironment, GYEONGSEONG_CAMERA_FAR } from "../../three/dungeon/gyeongseong/GyeongseongEnvironment";
import { toGyeongseongVisualMap } from "../../three/dungeon/gyeongseong/gyeongseongLayout";
import { StoryPlayer } from "../../game/story/StoryPlayer";
import { DUNGEON5_ENTRY_STORY, DUNGEON5_FINAL_STORY } from "../../data/stories/dungeon5Stories";
import { DUNGEON6_CLUE_STORIES, DUNGEON6_ENTRY_STORY, DUNGEON6_FINAL_STORY } from "../../data/stories/dungeon6Stories";
import { DUNGEON7_CLUE_STORIES, DUNGEON7_ENTRY_STORY, DUNGEON7_FINAL_STORY } from "../../data/stories/dungeon7Stories";
import { Dungeon7RescueStory } from "../../components/Dungeon7RescueStory";
import { createMonsterTextureCache, type MonsterTextureCache } from "../../three/dungeon/monsterTextureCache";
import { DUNGEON8_CLUE_STORIES, DUNGEON8_ENTRY_STORY, DUNGEON8_FINAL_STORY } from "../../data/stories/dungeon8Stories";
import { DUNGEON9_CLUE_STORIES } from "../../data/stories/dungeon9Stories";
import { DUNGEON9_SCRIPTED_ATTACK_DAMAGE, Dungeon9ScriptedEncounter } from "../../components/Dungeon9ScriptedEncounter";
import { DUNGEON10_ENTRY_STORY } from "../../data/stories/dungeon10Stories";
import { DUNGEON1_ENTRY_STORY, DUNGEON1_FINAL_STORY } from "../../data/stories/dungeon1Chapter2Stories";
import { DUNGEON2_CLUE_STORIES, DUNGEON2_ENTRY_STORY, DUNGEON2_FINAL_STORY } from "../../data/stories/dungeon2Chapter2Stories";
import { DUNGEON3_ENTRY_STORY, DUNGEON3_FINAL_STORY } from "../../data/stories/dungeon3Chapter2Stories";
import { DUNGEON4_ENTRY_STORY, DUNGEON4_FINAL_STORY } from "../../data/stories/dungeon4Chapter2Stories";
import {
  DUNGEON10_BOSS_ROOM_ID,
  DUNGEON10_MAP,
} from "../../game/dungeon/dungeon10Map";
import { Dungeon10BossPresentation } from "../../three/dungeon/Dungeon10BossPresentation";
import { selectRequiredStoryRoomIds } from "../../game/dungeon/generation/DungeonGenerator";
import { findCartRoomId, getStoryIndexForRoom, hasFlag } from "../../game/chapter3/unit3Floor1";
import { UNIT3_FINAL_GATE_STORY, allUnit3StoryEventsDone, getUnit3StoryFloor, getUnit3StoryIndexForRoom, isUnit3StoryRoomDone } from "../../game/chapter3/unit3StoryFloors";
import { getUnit3MonsterAttackVfx, getUnit3MonsterDefeatVfx, Unit3MonsterAttackVfx, UNIT3_MONSTER_ATTACK_LEAD_MS } from "../../game/chapter3/Unit3MonsterAttackVfx";
import { BossCombatScreen } from "../BossCombatScreen/BossCombatScreen";
import { Dungeon10FinalSequence } from "../Dungeon10Final/Dungeon10FinalSequence";
import { Dungeon10BossRoomCollapse } from "../../three/dungeon/Dungeon10BossRoomCollapse";
import { runDungeon10BossEntrance } from "../../game/dungeon10/dungeon10BossEntrance";
import { DUNGEON10_ASSET_URLS } from "../../game/dungeon10/dungeon10Assets";
import { playDungeon10Sfx, stopAllDungeon10Sfx } from "../../game/audio/dungeon10ProceduralSfx";

type DungeonScreenProps = {
  floorId: FloorId;
  onNavigate: (screen: ScreenId) => void;
  playerState: PlayerState;
  setPlayerState: Dispatch<SetStateAction<PlayerState>>;
  onDungeonEntered: () => void;
  onDungeonAbandoned: (reason?: "defeat" | "voluntary") => void;
  /** Phase 6: `runDistinctCorrect` = distinct questions answered correctly in this run (Unit 3 story floors, for 소망). */
  onFloorCleared: (runDistinctCorrect?: number) => void;
  onGoldAwarded: () => void;
  inventoryState: InventoryState;
  setInventoryState: Dispatch<SetStateAction<InventoryState>>;
  onInventoryChanged: () => void;
  firstObjectiveEventSeen: boolean;
  floor1StartStorySeen: boolean;
  onStoryEventSeen: (eventId: string) => void;
  onCollectionRunReset: () => void;
  onObjectiveAcquired: (correctCount: number) => void;
  onBestCorrect: (correctCount: number) => void;
  /** Phase 3 hotfix: a question of this floor was answered correctly (Unit 3 distinct-question achievement count). */
  onQuestionCorrect?: (questionId: string) => void;
  floorQuestStarted: boolean;
  floorQuestStatus: QuestStatus;
  savedFloorRun: DungeonFloorRunState | null;
  onFloorRunChanged: (run: DungeonFloorRunState) => void;
  onDungeon10EndingStarted: () => void;
  onDungeon10EndingComplete: () => void;
  /** Unit 3: persisted story flags (firstObjectiveEventSeen). */
  storyFlags?: Readonly<Record<string, boolean>>;
};

const HIT_SFX_URL = `${import.meta.env.BASE_URL}assets/audio/hit-sfx.mp3`;
const HEAL_SFX_URL = `${import.meta.env.BASE_URL}assets/audio/heal-sfx.mp3`;
const DUNGEON10_BOSS_IMAGE_URL = DUNGEON10_ASSET_URLS.bossCombat;

export function applyFloorMonsterData(
  map: DungeonMapDefinition,
  seed: string,
  floorId: FloorId,
): DungeonMapDefinition {
  const random = createSeededRandom(`${seed}::${floorId}-monsters`);
  return {
    ...map,
    rooms: map.rooms.map((room) => {
      if (room.type === "combat" && room.combatConfig) {
        const monsterId = floorId === "floor-1"
          ? random.next() < 0.5 ? "chapter2-red-turban" : "chapter2-waegu"
          : floorId === "floor-2" ? "chapter2-angry-cheonin"
          : floorId === "floor-3"
            ? "chapter2-broken-angbuilgu"
            : floorId === "floor-4"
              ? "chapter2-imjin-japanese-soldier"
            : floorId === "floor-5"
              ? random.next() < 0.5 ? "chapter2-sinmungo-spirit" : "chapter2-east-west-factions"
            : floorId === "floor-6"
              ? random.next() < 0.5 ? "balhae-refugee-spirit" : "balhae-guardian-stone-lion"
            : floorId === "floor-7"
              ? random.next() < 0.5 ? "later-baekje-soldier-spirit" : "dungeon7-american-soldier"
            : floorId === "floor-8"
              ? "khitan-soldier-spirit"
            : floorId === "floor-9"
              ? random.next() < 0.5 ? "goryeo-spirit" : "dungeon9-seo-jae-pil"
            : room.combatConfig.monsterId;
        return {
          ...room,
          combatConfig: {
            ...room.combatConfig,
            monsterId,
          },
        };
      }
      if (room.type === "elite" && room.eliteConfig) {
        return {
          ...room,
          eliteConfig: {
            ...room.eliteConfig,
            monsterId: floorId === "floor-1"
              ? "chapter2-powerful-clan"
              : floorId === "floor-2" ? "chapter2-angry-yangin"
              : floorId === "floor-3"
                ? "chapter2-corrupted-armillary-sphere"
                : floorId === "floor-4"
                  ? "chapter2-qing-soldier"
                : floorId === "floor-5"
                  ? "chapter2-suwon-fortress-golem"
                : floorId === "floor-6"
                  ? "corrupted-double-buddha"
                : floorId === "floor-7"
                  ? "later-goguryeo-soldier-spirit"
                : floorId === "floor-8"
                  ? "mongol-general-armor"
                : floorId === "floor-9"
                  ? "vengeful-goryeo-spirit"
                : room.eliteConfig.monsterId,
          },
        };
      }
      return room;
    }),
  };
}

export function prepareFloorDungeonMap(
  map: DungeonMapDefinition,
  floorId: FloorId,
  seed: string,
): DungeonMapDefinition {
  // Logical layout (events/gates) first, then the visual spread for the wide Gyeongseong streets —
  // only positions change, so the room graph and every story condition stay identical.
  const unit3StoryFloor = getUnit3StoryFloor(floorId);
  if (unit3StoryFloor) return toGyeongseongVisualMap(unit3StoryFloor.prepareMap(map, seed));
  const baseMap = floorId === "floor-1" || floorId === "floor-2" || floorId === "floor-6" || floorId === "floor-7" || floorId === "floor-8" || floorId === "floor-9" ? map : {
    ...map,
    rooms: map.rooms.filter((room) => !room.id.startsWith("room-story-")),
    connections: map.connections.filter((connection) =>
      !connection.fromRoomId.startsWith("room-story-") &&
      !connection.toRoomId.startsWith("room-story-")
    ),
  };
  const floorMap = floorId === "floor-2" || floorId === "floor-6" || floorId === "floor-7" || floorId === "floor-8" || floorId === "floor-9" ? {
    ...baseMap,
    rooms: baseMap.rooms.map((room, _index, rooms) => {
      const selectedIds = floorId === "floor-2"
        ? selectDungeon2StoryRoomIds({ ...baseMap, rooms })
        : floorId === "floor-9"
        ? selectDungeon9StoryRoomIds({ ...baseMap, rooms })
        : floorId === "floor-7"
        ? selectDungeon7StoryRoomIds({ ...baseMap, rooms })
        : floorId === "floor-8"
        ? selectDungeon8StoryRoomIds({ ...baseMap, rooms })
        : selectDungeon6StoryRoomIds({ ...baseMap, rooms });
      if (!selectedIds.includes(room.id)) return room;
      return { ...room, type: "empty" as const, combatConfig: undefined, eliteConfig: undefined, eventConfig: undefined, isRequired: floorId !== "floor-8" };
    }),
  } : baseMap;
  return applyFloorMonsterData(floorMap, seed, floorId);
}

function selectDungeon6StoryRoomIds(map: DungeonMapDefinition): string[] {
  return selectRequiredStoryRoomIds(map, 3, false);
}
export function selectDungeon2StoryRoomIds(map: DungeonMapDefinition): string[] {
  return selectRequiredStoryRoomIds(map, 3, false);
}

function selectDungeon7StoryRoomIds(map: DungeonMapDefinition): string[] {
  return selectRequiredStoryRoomIds(map, 3);
}

export function selectDungeon8StoryRoomIds(map: DungeonMapDefinition): string[] {
  return selectRequiredStoryRoomIds(map, 2);
}

function selectDungeon9StoryRoomIds(map: DungeonMapDefinition): string[] {
  return selectRequiredStoryRoomIds(map, 2, true);
}

type NormalCombatPhase =
  | "intro"
  | "playerCommand"
  | "itemSelect"
  | "awaitItemUse"
  | "itemUse"
  | "awaitHealResult"
  | "question"
  | "review"
  | "awaitPlayerAttack"
  | "playerAttack"
  | "awaitAttackResult"
  | "awaitCriticalResult"
  | "awaitStunSkip"
  | "awaitEnemyTurn"
  | "enemyTurn"
  | "awaitDamageResult"
  | "awaitStagger"
  | "finishingAttack"
  | "victory"
  | "awaitEscape"
  | "enemyEscaped"
  | "result";

type CombatVisuals = {
  sword: SwordViewModel;
  weapon: WeaponAnimationController;
  monster: MonsterAnimationController;
  monsterRoot: THREE.Group;
  monsterMesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  monsterTexture: THREE.Texture | null;
  monsterTextures: MonsterTextureCache;
  camera: THREE.PerspectiveCamera;
  dungeonCamera: DungeonCameraController;
  bossPresentation: Dungeon10BossPresentation;
};

type DungeonMode = "exploration" | "moving" | "roomEvent" | "combat";
type DungeonFailureState = "none" | "playerDefeated";
type CombatKind = "normal" | "elite";
type CombatResolution = NormalCombatResolution | EliteCombatResolution;
type RoomEventKind = "treasure" | "trap";
type ActiveRoomEvent = {
  roomId: string;
  kind: RoomEventKind;
  phase: DungeonEventFlowPhase;
  isCorrect?: boolean;
  message?: string;
};

const DEFAULT_PLAYER_NAME = "플레이어";
const MONSTER_QUESTION_Y_OFFSET = 0.34;
const MONSTER_PLANE_HEIGHT = 2.05;
const MONSTER_TEXTURE_ASPECT = 812 / 778;
const MONSTER_POSITION_RESPONSE = 13;
const INITIAL_CRITICAL_STATE: CriticalCombatState = {
  hasCriticalOccurred: false,
  enemyStunned: false,
  pendingSkipEnemyTurn: false,
};
const DIRECTION_ORDER: DungeonDirection[] = [
  "forward",
  "left",
  "right",
  "back",
];
const DIRECTION_LABELS: Record<DungeonDirection, string> = {
  forward: "앞으로",
  left: "왼쪽으로",
  right: "오른쪽으로",
  back: "뒤로",
};

function dialogueModeForPhase(phase: NormalCombatPhase): CombatDialogueMode {
  switch (phase) {
    case "playerCommand":
      return "command";
    case "question":
      return "question";
    case "review":
      return "review";
    case "result":
      return "result";
    default:
      return "message";
  }
}

export function DungeonScreen({
  floorId,
  onNavigate,
  playerState,
  setPlayerState,
  onDungeonEntered,
  onDungeonAbandoned,
  onFloorCleared,
  onGoldAwarded,
  inventoryState,
  setInventoryState,
  onInventoryChanged,
  firstObjectiveEventSeen,
  floor1StartStorySeen,
  onStoryEventSeen,
  onCollectionRunReset,
  onObjectiveAcquired,
  onBestCorrect,
  onQuestionCorrect,
  floorQuestStarted,
  floorQuestStatus,
  savedFloorRun,
  onFloorRunChanged,
  onDungeon10EndingStarted,
  onDungeon10EndingComplete,
  storyFlags = {},
}: DungeonScreenProps) {
  /** Unit 3 story floor (Floor 1 / Floor 2) or null: one shared flow, floor-specific data in unit3StoryFloors. */
  const unit3Floor = getUnit3StoryFloor(floorId);
  const isUnit3StoryFloor = unit3Floor !== null;
  const activeFloorNumber = getFloorNumber(floorId);
  const questStoryEnabled = floorQuestStatus !== "completed";
  const shouldRestoreSavedFloorRun =
    floorId !== "floor-10" && savedFloorRun?.floorId === floorId;
  const [dungeonRun] = useState(() => floorId === "floor-10"
    ? {
        seed: "floor-10-fixed",
        map: DUNGEON10_MAP,
        generationResult: {
          success: false as const,
          reason: "generationAttemptsExceeded" as const,
          validationErrors: [],
        },
        source: "fallback" as const,
      }
    : createDungeonRun(
        floorId,
        shouldRestoreSavedFloorRun
          ? getQuestionMapSeed(savedFloorRun.seed)
          : undefined,
      ));
  const [bossQuizAttemptSeed, setBossQuizAttemptSeed] = useState(() =>
    floorId === "floor-10" ? createBossQuizAttemptSeed() : dungeonRun.seed,
  );
  const dungeonMap = floorId === "floor-10"
    ? dungeonRun.map
    : prepareFloorDungeonMap(dungeonRun.map, floorId, dungeonRun.seed);
  const maxHp = playerState.maxHp;
  const [questionAttemptSeed, setQuestionAttemptSeed] = useState(() =>
    shouldRestoreSavedFloorRun ? savedFloorRun.seed : dungeonRun.seed,
  );
  /** Final release hotfix: rooms the attempt starts with already resolved (Unit 3 story rooms seen before) */
  const unit3ResolvedAtStart = (flags: Record<string, boolean>): Set<string> => unit3Floor
    ? new Set(Object.values(unit3Floor.applyProgress(dungeonMap, {}, flags)).filter((entry) => entry.eventCompleted).map((entry) => entry.roomId))
    : new Set();
  const [runQuestionAssignments, setRunQuestionAssignments] = useState(() =>
    allocateDungeonRunQuestions(dungeonMap, questionAttemptSeed, floorId, unit3ResolvedAtStart(storyFlags)),
  );
  const getDungeonRoom = (roomId: string) =>
    getDungeonRoomFromMap(dungeonMap, roomId);
  const getConnectionsForRoom = (roomId: string) =>
    getConnectionsForRoomFromMap(dungeonMap, roomId);
  const sceneContainerRef = useRef<HTMLDivElement>(null);
  const visualsRef = useRef<CombatVisuals | null>(null);
  const visualAssemblyRef = useRef<DungeonVisualAssembly | null>(null);
  const dungeon10CollapseRef = useRef<Dungeon10BossRoomCollapse | null>(null);
  const dungeon10EntranceTokenRef = useRef(0);
  const dungeon10EntranceTimersRef = useRef(new Set<number>());
  const mountedRef = useRef(true);
  const dungeon9AttackFeedbackTimerRef = useRef<number | null>(null);
  const fireAttackTimerRef = useRef<number | null>(null);
  const fireAttackResolveRef = useRef<(() => void) | null>(null);
  const processingRef = useRef(false);
  const interactionLockRef = useRef(false);
  const enemyTurnProcessingRef = useRef(false);
  const resultFinalizedRef = useRef(false);
  const rewardedCombatRoomIdsRef = useRef(new Set<string>());
  const pendingResultRef = useRef<QuestionResult | null>(null);
  const weaponResultRef = useRef<WeaponAttackType | null>(null);
  const answersRef = useRef<boolean[]>([]);
  const runCorrectCountRef = useRef(0);
  /** Phase 6 (소망): distinct question ids answered correctly in this run (a re-asked question counts once). */
  const runCorrectIdsRef = useRef(new Set<string>());
  const questionIndexRef = useRef(0);
  const monsterPositionTargetRef = useRef(new THREE.Vector3(0, 0.05, -5));
  const monsterVisualRevisionRef = useRef(0);
  const criticalStateRef = useRef<CriticalCombatState>(INITIAL_CRITICAL_STATE);
  const forceCriticalNextAttackRef = useRef(false);
  const itemProcessingRef = useRef(false);
  const selectedPotionRef = useRef<PotionKind | null>(null);
  const pendingPotionResultRef = useRef<PotionUseResult | null>(null);
  const enemyTurnFromItemRef = useRef(false);
  const movementProcessingRef = useRef(false);
  const roomEventProcessingRef = useRef(false);
  const resumeRoomEntryRef = useRef<(roomId: string) => void>(() => {});
  const activeCombatRoomIdRef = useRef<string | null>(null);
  const activeCombatKindRef = useRef<CombatKind>("normal");
  const pendingRoomEventResultRef = useRef<QuestionResult | null>(null);
  const activeRoomEventRef = useRef<ActiveRoomEvent | null>(null);
  const eventInteractionLockRef = useRef(false);
  const eventResultProcessingRef = useRef(false);
  const defeatProcessingRef = useRef(false);
  const dungeonExitProcessingRef = useRef(false);
  const playerHpRef = useRef(playerState.currentHp);
  const activeQuestionsRef = useRef(
    getDungeonQuestionSet("normal-garlic-a"),
  );
  const roomProgressRef = useRef<Record<string, DungeonRoomProgress>>((() => {
    const restored = restoreRoomProgress(
      dungeonMap,
      shouldRestoreSavedFloorRun
        ? savedFloorRun.roomProgress
        : undefined,
    );
    const collectionRule = getItemCollectionQuestRuleForFloor(floorId);
    if (collectionRule) {
      collectionRule.itemIds.forEach((itemId) => {
        if (getItemQuantity(inventoryState, itemId) === 0) {
          const roomId = collectionRule.roomByItemId[itemId];
          if (restored[roomId]) restored[roomId] = { roomId, eventCompleted: false };
        }
      });
    }
    if (unit3Floor) {
      return unit3Floor.applyProgress(dungeonMap, restored, storyFlags);
    }
    if ((floorId === "floor-2" || floorId === "floor-3" || floorId === "floor-4" || floorId === "floor-5" || floorId === "floor-6" || floorId === "floor-7" || floorId === "floor-8" || floorId === "floor-10") && !shouldRestoreSavedFloorRun && restored[dungeonMap.startRoomId]) {
      restored[dungeonMap.startRoomId] = { roomId: dungeonMap.startRoomId, eventCompleted: false };
    }
    return restored;
  })());

  const [phase, setPhase] = useState<NormalCombatPhase>("intro");
  /** Unit 3 Floor 1 event overlay currently playing (null = none). */
  const [u3Story, setU3Story] = useState<{ kind: "start" | "cartIntro" | "cartAfter" | "room" | "roomAfter" | "postEvents" | "final" | "finalGate"; index?: number; roomIndex?: number; roomId?: string } | null>(null);
  /** Phase 7: a story room whose story led into a fight — its after-story plays when that fight is won. */
  const u3RoomCombatRef = useRef<{ roomId: string; index: number; roomIndex: number } | null>(null);
  /** Flags written during this run (the prop updates asynchronously after onStoryEventSeen). */
  const u3FlagsRef = useRef<Record<string, boolean>>({ ...storyFlags });
  const u3Flag = (flag: string) => hasFlag(u3FlagsRef.current, flag);
  const setU3Flag = (flag: string) => {
    if (u3FlagsRef.current[flag]) return;
    u3FlagsRef.current = { ...u3FlagsRef.current, [flag]: true };
    onStoryEventSeen(flag);
  };
  const [u3MonsterVfx, setU3MonsterVfx] = useState<{ id: string; key: number } | null>(null);
  // Phase 10 hotfix: no monster attack strip may remain when the command menu ("무엇을 할까?") opens.
  useEffect(() => {
    if (phase === "playerCommand") setU3MonsterVfx(null);
  }, [phase]);
  // Decode the floor's story images up front (Floor 2: illustrations + 카프's standing) so none appear late.
  const [floorIntroVisible, setFloorIntroVisible] = useState(true);
  /**
   * Phase 3 hotfix: a Unit 3 street floor whose building models are not loaded yet stays behind the loading cover
   * until they are (GyeongseongEnvironment.ready) — no empty street is shown — and only then does the 3.2 s floor
   * title (the existing entry transition) start. When the models are already cached (base-camp preload, earlier
   * entries) there is no cover at all; nothing is ever delayed on purpose.
   */
  // Phase 9 Hotfix 1: an editable dungeon (editor data) also waits for its data street's models.
  const [environmentReady, setEnvironmentReady] = useState(() => !unit3Floor || (!unit3Floor.visualOverrideId && areGyeongseongAssetsLoaded()));
  // Phase 3 hotfix: the floor's story illustrations are decoded once the street is ready, so on a slow network they
  // no longer compete with the building models for bandwidth (the base camp already downloads them in idle time).
  useEffect(() => { if (environmentReady) unit3Floor?.preload?.(); }, [unit3Floor, environmentReady]);
  // Phase 6: story sounds never outlive the dungeon screen (leave, game over, retry, title).
  useEffect(() => () => unit3Floor?.onStoryEnd?.(), [unit3Floor]);
  const [floor5EntryStoryVisible, setFloor5EntryStoryVisible] = useState(false);
  const [floor1EntryStoryVisible, setFloor1EntryStoryVisible] = useState(false);
  const [floor1FinalStoryVisible, setFloor1FinalStoryVisible] = useState(false);
  const [floor2EntryStoryVisible, setFloor2EntryStoryVisible] = useState(false);
  const [floor2ClueStoryIndex, setFloor2ClueStoryIndex] = useState<number | null>(null);
  const [floor2FinalStoryVisible, setFloor2FinalStoryVisible] = useState(false);
  const [floor3EntryStoryVisible, setFloor3EntryStoryVisible] = useState(false);
  const [floor3FinalStoryVisible, setFloor3FinalStoryVisible] = useState(false);
  const [floor4EntryStoryVisible, setFloor4EntryStoryVisible] = useState(false);
  const [floor4FinalStoryVisible, setFloor4FinalStoryVisible] = useState(false);
  const [floor5FinalStoryVisible, setFloor5FinalStoryVisible] = useState(false);
  const [floor6EntryStoryVisible, setFloor6EntryStoryVisible] = useState(false);
  const [floor7EntryStoryVisible, setFloor7EntryStoryVisible] = useState(false);
  const [floor8EntryStoryVisible, setFloor8EntryStoryVisible] = useState(false);
  const [floor7RescueStoryVisible, setFloor7RescueStoryVisible] = useState(false);
  const [floor10EntryStoryVisible, setFloor10EntryStoryVisible] = useState(false);
  const [floor6ClueStoryIndex, setFloor6ClueStoryIndex] = useState<number | null>(null);
  const [floor7ClueStoryIndex, setFloor7ClueStoryIndex] = useState<number | null>(null);
  const [floor8ClueStoryIndex, setFloor8ClueStoryIndex] = useState<number | null>(null);
  const [floor9ClueStoryIndex, setFloor9ClueStoryIndex] = useState<number | null>(null);
  const [dungeonMode, setDungeonMode] = useState<DungeonMode>("exploration");
  const [currentRoomId, setCurrentRoomId] = useState(
    shouldRestoreSavedFloorRun &&
      dungeonMap.rooms.some((room) => room.id === savedFloorRun.currentRoomId)
      ? savedFloorRun.currentRoomId
      : dungeonMap.startRoomId,
  );
  const [previousRoomId, setPreviousRoomId] = useState<string | null>(null);
  /** Final release hotfix: rooms entered in this attempt (the minimap fills them; unvisited rooms stay neutral) */
  const [visitedRoomIds, setVisitedRoomIds] = useState<ReadonlySet<string>>(() => new Set([currentRoomId]));
  useEffect(() => {
    setVisitedRoomIds((current) => (current.has(currentRoomId) ? current : new Set([...current, currentRoomId])));
  }, [currentRoomId]);
  const [activeCombatRoomId, setActiveCombatRoomId] = useState<string | null>(
    null,
  );
  const [activeCombatKind, setActiveCombatKind] =
    useState<CombatKind>("normal");
  const [roomProgress, setRoomProgress] = useState(
    roomProgressRef.current,
  );
  const [explorationMessage, setExplorationMessage] = useState(
    "던전의 시작점이다.",
  );
  const [questionIndex, setQuestionIndex] = useState(0);
  const playerHp = playerState.currentHp;
  const setPlayerHp = (
    next: number | ((current: number) => number),
  ) => {
    setPlayerState((current) => ({
      ...current,
      currentHp:
        typeof next === "function" ? next(current.currentHp) : next,
    }));
  };
  const [, setActualEnemyAttackCount] = useState(0);
  const [, setSkippedEnemyAttackCount] = useState(0);
  const [, setHasCriticalOccurred] = useState(false);
  const [enemyStunned, setEnemyStunned] = useState(false);
  const [criticalEffect, setCriticalEffect] = useState(false);
  const [forceCriticalNextAttack, setForceCriticalNextAttack] = useState(false);
  const [interactionLocked, setInteractionLocked] = useState(false);
  const [smallPotionQuantity, setSmallPotionQuantity] = useState(
    getItemQuantity(inventoryState, "potion-small"),
  );
  const [mediumPotionQuantity, setMediumPotionQuantity] = useState(
    getItemQuantity(inventoryState, "potion-medium"),
  );
  const [selectedPotion, setSelectedPotion] = useState<PotionKind | null>(null);
  const [mustAttackNextTurn, setMustAttackNextTurn] = useState(false);
  const [combatMessage, setCombatMessage] = useState(() =>
    dungeonDialogue.encounter(floorId === "floor-1" ? "멧돼지" : "마늘킹"),
  );
  const [floatingText, setFloatingText] = useState<string | null>(null);
  const [damageFlash, setDamageFlash] = useState(false);
  const [attackVfxVisible, setAttackVfxVisible] = useState<"fire-attack" | "water-thunderbolt" | "ink-brush-attack" | "powerful-impact" | "uibyeong-hwando-slash" | "independence-rifle-hit" | null>(null);
  /** Phase 11 hotfix 3 · weapon-specific grid hit VFX (own key so every attack restarts it once) */
  const [gridAttackVfx, setGridAttackVfx] = useState<{ spec: GridAttackVfxSpec; key: number } | null>(null);
  const gridAttackVfxKeyRef = useRef(0);
  const [resolution, setResolution] =
    useState<CombatResolution | null>(null);
  const [goldDrop, setGoldDrop] = useState(0);
  const [activeQuestions, setActiveQuestions] = useState(
    activeQuestionsRef.current,
  );
  const [activeRoomEvent, setActiveRoomEvent] =
    useState<ActiveRoomEvent | null>(null);
  const [failureState, setFailureState] =
    useState<DungeonFailureState>("none");
  const [exitConfirmOpen, setExitConfirmOpen] = useState(false);
  const [runActionBusy, setRunActionBusy] = useState(false);
  const [objectiveEvent, setObjectiveEvent] = useState<"first" | "retry" | null>(null);
  const [activeArtifactEvent, setActiveArtifactEvent] = useState<PrehistoryArtifactId | null>(null);
  const [finalGateDialogueStep, setFinalGateDialogueStep] =
    useState<0 | 1 | null>(null);
  const [floor10BossPhase, setFloor10BossPhase] = useState<"idle" | "playing" | "combat" | "ending">("idle");

  // Final release hotfix: a Unit 3 fight asks the questions its room was given for this attempt (1–4, so that the
  // attempt asks exactly 10); every other floor keeps the fixed 2 / 3.
  const combatQuestionCount = isUnit3StoryFloor && activeQuestions.length > 0
    ? activeQuestions.length
    : activeCombatKind === "elite" ? ELITE_COMBAT_QUESTION_COUNT : 2;
  const activeMonsterDefinition = (): MonsterVisualDefinition => {
    const roomId = activeCombatRoomIdRef.current;
    if (!roomId) {
      return getMonsterVisualDefinition(floorId === "floor-1" ? "chapter2-red-turban" : "garlic-king");
    }
    const room = getDungeonRoom(roomId);
    return getMonsterVisualDefinition(room.type === "elite" ? room.eliteConfig!.monsterId : room.combatConfig!.monsterId);
  };
  const activeMonsterName = () => activeMonsterDefinition().name;
  // Phase 11 hotfix 3: the equipped weapon's grid hit sheet is decoded on entry, so its first attack never flickers
  const equippedWeaponForVfx = inventoryState.equippedItemIds.weaponSkin ?? null;
  useEffect(() => {
    const spec = GRID_ATTACK_VFX[resolveWeaponAttackVfxId(equippedWeaponForVfx, equippedWeaponForVfx ? getItemDefinition(equippedWeaponForVfx)?.attackVfxId : null)];
    if (!spec || typeof Image === "undefined") return;
    const image = new Image();
    image.src = `${import.meta.env.BASE_URL}assets/combat/vfx/${spec.assetFile}`;
    void image.decode?.().catch(() => undefined);
  }, [equippedWeaponForVfx]);
  const playEquippedWeaponVfx = async () => {
    const weaponId = inventoryState.equippedItemIds.weaponSkin;
    const weaponDefinition = weaponId ? getItemDefinition(weaponId) : null;
    if (!weaponDefinition || weaponDefinition.type !== "weaponSkin") return;
    const attackVfxId = resolveWeaponAttackVfxId(weaponId, weaponDefinition.attackVfxId);
    const gridSpec = GRID_ATTACK_VFX[attackVfxId];
    if (gridSpec) {
      gridAttackVfxKeyRef.current += 1;
      setGridAttackVfx({ spec: gridSpec, key: gridAttackVfxKeyRef.current });
      await new Promise<void>((resolve) => {
        fireAttackResolveRef.current = resolve;
        fireAttackTimerRef.current = window.setTimeout(() => {
          fireAttackTimerRef.current = null;
          fireAttackResolveRef.current = null;
          resolve();
        }, gridSpec.waitMs);
      });
      if (!mountedRef.current) return;
      setGridAttackVfx(null);
      return;
    }
    if (attackVfxId !== "fire-attack" && attackVfxId !== "water-thunderbolt" && attackVfxId !== "ink-brush-attack" && attackVfxId !== "powerful-impact" && attackVfxId !== UIBYEONG_HWANDO_SLASH_VFX.id && attackVfxId !== INDEPENDENCE_RIFLE_HIT_VFX.id) return;
    setAttackVfxVisible(attackVfxId);
    await new Promise<void>((resolve) => {
      fireAttackResolveRef.current = resolve;
      fireAttackTimerRef.current = window.setTimeout(() => {
        fireAttackTimerRef.current = null;
        fireAttackResolveRef.current = null;
        resolve();
      }, attackVfxId === "powerful-impact" ? POWERFUL_IMPACT_VFX.durationMs : attackVfxId === UIBYEONG_HWANDO_SLASH_VFX.id ? UIBYEONG_HWANDO_SLASH_VFX.durationMs : attackVfxId === INDEPENDENCE_RIFLE_HIT_VFX.id ? INDEPENDENCE_RIFLE_HIT_VFX.durationMs : 1000);
    });
    if (!mountedRef.current) return;
    setAttackVfxVisible(null);
  };
  const activeEnemyAttackDamage = () => {
    const lastAnswerWasWrong =
      !enemyTurnFromItemRef.current &&
      answersRef.current.length > 0 &&
      answersRef.current[answersRef.current.length - 1] === false;
    if (lastAnswerWasWrong) {
      return getWrongAnswerDamageForFloor(activeFloorNumber);
    }
    const roomId = activeCombatRoomIdRef.current;
    if (!roomId) {
      return getMonsterDamageForFloor(activeFloorNumber);
    }
    const room = getDungeonRoom(roomId);
    return getMonsterDamageForFloor(
      activeFloorNumber,
      room.type === "elite" ? "elite" : "normal",
    );
  };
  const resolveCurrentCombat = (): CombatResolution =>
    activeCombatKindRef.current === "elite"
      ? resolveEliteCombat({
          answers: answersRef.current.map((isCorrect) => ({ isCorrect })),
        }, combatQuestionCount)
      : resolveNormalCombat(answersRef.current);
  const resolutionOutcome = (value: CombatResolution) =>
    "result" in value ? value.result : value.outcome;

  playerHpRef.current = playerHp;

  const enterDefeatedState = () => {
    if (defeatProcessingRef.current) return;
    defeatProcessingRef.current = true;
    onCollectionRunReset();
    interactionLockRef.current = true;
    setInteractionLocked(true);
    setExitConfirmOpen(false);
    setFailureState("playerDefeated");
  };

  const applyPlayerDamage = (damage: number) => {
    const result = resolvePlayerDamage(playerHpRef.current, damage);
    playerHpRef.current = result.nextHp;
    setPlayerHp(result.nextHp);
    return result;
  };

  useEffect(() => {
    onDungeonEntered();
  }, []);

  useEffect(() => {
    if (!environmentReady) return;
    const timer = window.setTimeout(() => {
      setFloorIntroVisible(false);
      if (questStoryEnabled && floorId === "floor-1" && floorQuestStarted && currentRoomId === dungeonMap.startRoomId && !floor1StartStorySeen) {
        setDungeonMode("roomEvent");
        setFloor1EntryStoryVisible(true);
      }
      if (questStoryEnabled && floorId === "floor-2" && floorQuestStarted && currentRoomId === dungeonMap.startRoomId && !roomProgressRef.current[dungeonMap.startRoomId]?.eventCompleted) {
        setDungeonMode("roomEvent");
        setFloor2EntryStoryVisible(true);
      }
      if (questStoryEnabled && floorId === "floor-3" && floorQuestStarted && currentRoomId === dungeonMap.startRoomId && !roomProgressRef.current[dungeonMap.startRoomId]?.eventCompleted) {
        setDungeonMode("roomEvent");
        setFloor3EntryStoryVisible(true);
      }
      if (questStoryEnabled && floorId === "floor-4" && floorQuestStarted && currentRoomId === dungeonMap.startRoomId && !roomProgressRef.current[dungeonMap.startRoomId]?.eventCompleted) {
        setDungeonMode("roomEvent");
        setFloor4EntryStoryVisible(true);
      }
      if (questStoryEnabled && floorId === "floor-5" && floorQuestStarted && currentRoomId === dungeonMap.startRoomId && !roomProgressRef.current[dungeonMap.startRoomId]?.eventCompleted) {
        setDungeonMode("roomEvent");
        setFloor5EntryStoryVisible(true);
      }
      if (questStoryEnabled && floorId === "floor-6" && floorQuestStarted && currentRoomId === dungeonMap.startRoomId && !roomProgressRef.current[dungeonMap.startRoomId]?.eventCompleted) {
        setDungeonMode("roomEvent");
        setFloor6EntryStoryVisible(true);
      }
      if (questStoryEnabled && floorId === "floor-7" && floorQuestStarted && currentRoomId === dungeonMap.startRoomId && !roomProgressRef.current[dungeonMap.startRoomId]?.eventCompleted) {
        setDungeonMode("roomEvent");
        setFloor7EntryStoryVisible(true);
      }
      if (questStoryEnabled && floorId === "floor-8" && floorQuestStarted && currentRoomId === dungeonMap.startRoomId && !roomProgressRef.current[dungeonMap.startRoomId]?.eventCompleted) {
        setDungeonMode("roomEvent");
        setFloor8EntryStoryVisible(true);
      }
      if (questStoryEnabled && unit3Floor && floorQuestStarted && currentRoomId === dungeonMap.startRoomId) {
        if (!u3Flag(unit3Floor.flags.startEvent)) {
          setDungeonMode("roomEvent");
          setU3Story({ kind: "start" });
        } else if (allUnit3StoryEventsDone(unit3Floor, u3FlagsRef.current) && !u3Flag(unit3Floor.flags.postEventTalk)) {
          // A reload interrupted the post-event talk: play it on the next exploration screen.
          setDungeonMode("roomEvent");
          setU3Story({ kind: "postEvents" });
        }
      }
      if (questStoryEnabled && floorId === "floor-10" && floorQuestStarted && currentRoomId === dungeonMap.startRoomId && !roomProgressRef.current[dungeonMap.startRoomId]?.eventCompleted) {
        setDungeonMode("roomEvent");
        setFloor10EntryStoryVisible(true);
      }
    }, 3200);
    return () => window.clearTimeout(timer);
  }, [environmentReady]);

  const minimapVisible =
    floorId !== "floor-10" &&
    (dungeonMode === "exploration" || dungeonMode === "moving") &&
    failureState === "none" &&
    !exitConfirmOpen &&
    objectiveEvent === null &&
    !floor1EntryStoryVisible && !floor1FinalStoryVisible && !floor2EntryStoryVisible && !floor2FinalStoryVisible && floor2ClueStoryIndex === null && !floor3EntryStoryVisible && !floor3FinalStoryVisible && !floor4EntryStoryVisible && !floor4FinalStoryVisible &&
    !floor5EntryStoryVisible && !floor5FinalStoryVisible &&
    !floor6EntryStoryVisible && !floor7EntryStoryVisible && !floor8EntryStoryVisible && !floor7RescueStoryVisible && floor6ClueStoryIndex === null && floor7ClueStoryIndex === null && floor8ClueStoryIndex === null && floor9ClueStoryIndex === null &&
    !floor10EntryStoryVisible && floor10BossPhase === "idle" &&
    u3Story === null &&
    finalGateDialogueStep === null;

  useEffect(() => {
    onFloorRunChanged({
      floorId,
      seed: questionAttemptSeed,
      currentRoomId,
      roomProgress,
      minimapVisible,
    });
  }, [
    currentRoomId,
    questionAttemptSeed,
    minimapVisible,
    onFloorRunChanged,
    roomProgress,
  ]);

  useEffect(() => {
    mountedRef.current = true;
    if (import.meta.env.DEV) {
      runNormalCombatChecks();
      runCriticalChecks();
      runPotionChecks();
      runEliteCombatChecks();
      runDungeonMapChecks();
      runDungeonCameraChecks();
      runDungeonQuestionChecks(dungeonMap);
      runDungeonCompletionChecks();
      runDungeonRoomEventChecks();
      runDungeonEventFlowChecks();
      runDungeonPlayerStateChecks();
      runEliteRoomChecks();
      runBossDamageBalanceChecks();
    }
    return () => {
      mountedRef.current = false;
      if (dungeon9AttackFeedbackTimerRef.current !== null) {
        window.clearTimeout(dungeon9AttackFeedbackTimerRef.current);
        dungeon9AttackFeedbackTimerRef.current = null;
      }
      if (fireAttackTimerRef.current !== null) {
        window.clearTimeout(fireAttackTimerRef.current);
        fireAttackTimerRef.current = null;
      }
      fireAttackResolveRef.current?.();
      fireAttackResolveRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (floorId !== "floor-10") return;
    if (floor10BossPhase === "combat" || floor10BossPhase === "ending") {
      // The battle theme carries into the Final map until the devourer flees.
      playBgm("boss-battle", undefined, { loop: true, volume: 0.46 });
      return;
    }
    playBgm("dungeon", undefined, { loop: true, volume: 0.42 });
  }, [floor10BossPhase, floorId]);

  useEffect(() => {
    const visuals = visualsRef.current;
    if (!visuals) {
      return;
    }
    // The scripted encounter owns this same plane until its defeat completes.
    if (floorId === "floor-9" && objectiveEvent === "first") return;
    const showMonster =
      dungeonMode === "combat" &&
      activeCombatRoomId === currentRoomId &&
      !roomProgress[currentRoomId]?.eventCompleted;
    visuals.monsterRoot.visible = showMonster;
  }, [activeCombatRoomId, currentRoomId, dungeonMode, roomProgress, floorId, objectiveEvent]);

  useEffect(() => {
    visualAssemblyRef.current?.setActiveRoom(currentRoomId);
  }, [currentRoomId]);

  useEffect(() => {
    if (dungeonMode !== "combat" || phase !== "intro") {
      return;
    }
    const timer = window.setTimeout(() => {
      if (mountedRef.current && !processingRef.current) {
        setPhase("playerCommand");
        setCombatMessage("무엇을 할까?");
      }
    }, 900);
    return () => window.clearTimeout(timer);
  }, [dungeonMode, phase]);

  useEffect(() => {
    const room = getDungeonRoom(currentRoomId);
    const monsterPosition =
      room.type === "elite"
        ? room.eliteConfig?.monsterPosition
        : room.combatConfig?.monsterPosition;
    if (!monsterPosition) {
      return;
    }
    monsterPositionTargetRef.current = new THREE.Vector3(
      ...applyDungeonEventVisualVerticalOffset(monsterPosition),
    );
    if (phase === "question" || phase === "review") {
      monsterPositionTargetRef.current.y += MONSTER_QUESTION_Y_OFFSET;
    }
  }, [currentRoomId, phase]);

  useEffect(() => {
    const container = sceneContainerRef.current;
    if (!container) {
      return;
    }

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x090b10);

    const camera = new THREE.PerspectiveCamera(64, 1, 0.1, unit3Floor ? GYEONGSEONG_CAMERA_FAR : 100);
    const initialRoom = getDungeonRoom(currentRoomId);
    camera.position.set(...initialRoom.explorationCameraPose.position);
    camera.lookAt(...initialRoom.explorationCameraPose.lookAt);
    scene.add(camera);
    const dungeonCamera = new DungeonCameraController(camera);
    // Phase 10 (Floor 9 start room): look up at the corrupted sky and back (story-driven; restore() on any end / skip)
    let skyLook: { frame: number; saved: THREE.Quaternion } | null = null;
    const restoreSkyLook = () => {
      if (!skyLook) return;
      window.cancelAnimationFrame(skyLook.frame);
      camera.quaternion.copy(skyLook.saved);
      skyLook = null;
      delete document.documentElement.dataset.u3f9SkyLook;
    };
    registerUnit3Floor9SkyLook({
      start: (durationMs, rampMs) => {
        restoreSkyLook();
        const saved = camera.quaternion.clone();
        const up = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), THREE.MathUtils.degToRad(58));
        const target = saved.clone().multiply(up);
        const begin = performance.now();
        const ramp = Math.min(rampMs, durationMs / 2);
        const step = () => {
          const t = performance.now() - begin;
          const k = t < ramp ? t / ramp : t > durationMs - ramp ? Math.max(0, (durationMs - t) / ramp) : 1;
          const eased = k * k * (3 - 2 * k);
          camera.quaternion.copy(saved).slerp(target, eased);
          document.documentElement.dataset.u3f9SkyLook = eased.toFixed(2);
          if (t >= durationMs) { camera.quaternion.copy(saved); skyLook = null; delete document.documentElement.dataset.u3f9SkyLook; return; }
          if (skyLook) skyLook.frame = window.requestAnimationFrame(step);
        };
        skyLook = { frame: window.requestAnimationFrame(step), saved };
        document.documentElement.dataset.u3f9SkyLook = "0"; // automation / diagnostics: the look is running (value = tilt 0…1)
      },
      restore: restoreSkyLook,
    });
    // 3× longer streets: walk ~2.2× faster so a move takes about 1.4× the Phase 2 time.
    if (unit3Floor) dungeonCamera.speedMultiplier = 2.2;

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    // Phase 10 hotfix (stutter): at most 1.5× device pixels — on 2× laptop screens the antialiased 3D street was
    // fill-rate bound (4× the pixels of 1×). 1.5 keeps edges crisp; the UI (HTML) stays at full resolution.
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    // Phase 7: global cel / toon shading for every 3D dungeon (lit materials only; see three/toon/toonShading).
    const toonShading = createToonShading();
    container.appendChild(renderer.domElement);

    const dungeonWorld = new THREE.Group();
    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const addRoomPlane = (
      parent: THREE.Group,
      width: number,
      height: number,
      color: number,
      position: [number, number, number],
      rotation: [number, number, number],
    ) => {
      const geometry = new THREE.PlaneGeometry(width, height);
      const material = new THREE.MeshBasicMaterial({
        color,
        side: THREE.DoubleSide,
      });
      const plane = new THREE.Mesh(geometry, material);
      plane.position.set(...position);
      plane.rotation.set(...rotation);
      parent.add(plane);
      geometries.push(geometry);
      materials.push(material);
    };

    const buildLegacyWorld = () => dungeonMap.rooms.forEach((roomNode, index) => {
      const room = new THREE.Group();
      room.position.set(roomNode.position.x, roomNode.position.y, roomNode.position.z);
      if (floorId === "floor-10" && roomNode.id === DUNGEON10_BOSS_ROOM_ID) {
        room.scale.set(3, 3, 3);
        room.position.y += FLOOR1_STANDARD_ROOM.height;
      }
      const floorColor = index % 2 === 0 ? 0x2b2927 : 0x302d29;
      addRoomPlane(room, 10, 12, floorColor, [0, -3, -2], [-Math.PI / 2, 0, 0]);
      addRoomPlane(room, 10, 12, 0x17191e, [0, 3, -2], [Math.PI / 2, 0, 0]);
      addRoomPlane(room, 10, 6, 0x34363d, [0, 0, -8], [0, 0, 0]);
      addRoomPlane(room, 10, 6, 0x292b31, [0, 0, 4], [0, Math.PI, 0]);
      addRoomPlane(room, 12, 6, 0x24262c, [-5, 0, -2], [0, Math.PI / 2, 0]);
      addRoomPlane(room, 12, 6, 0x24262c, [5, 0, -2], [0, -Math.PI / 2, 0]);
      dungeonWorld.add(room);
    });
    const buildLegacyCorridors = () => dungeonMap.connections.forEach((connection) => {
      const source = getDungeonRoom(connection.fromRoomId);
      const target = getDungeonRoom(connection.toRoomId);
      const dx = target.position.x - source.position.x;
      const dz = target.position.z - source.position.z;
      const length = Math.hypot(dx, dz);
      const corridor = new THREE.Group();
      corridor.position.set(
        (source.position.x + target.position.x) / 2,
        0,
        (source.position.z + target.position.z) / 2,
      );
      corridor.rotation.y = Math.atan2(dx, dz);
      addRoomPlane(corridor, 4, length, 0x25231f, [0, -2.98, 0], [-Math.PI / 2, 0, 0]);
      addRoomPlane(corridor, 4, length, 0x15171b, [0, 2.98, 0], [Math.PI / 2, 0, 0]);
      dungeonWorld.add(corridor);
    });
    let visualAssembly: ReturnType<typeof assembleDungeonVisuals> | null = null;
    const dungeon4Environment = floorId === "floor-4"
      ? createDungeon4SeaEnvironment(dungeonMap)
      : null;
    const gyeongseongEnvironment = unit3Floor
      ? createGyeongseongEnvironment(dungeonMap, `${floorId}:${dungeonRun.seed}`, unit3Floor.streetProfile, { streetHidden: Boolean(unit3Floor.visualOverrideId) })
      : null;
    let dungeonTextures: Awaited<ReturnType<typeof loadDungeonTextureSet>> | null = null;
    let visualCancelled = false;
    let detachEditorVisual: (() => void) | null = null;
    let updateEditorVisual: ((camera: THREE.Camera) => void) | null = null;
    let environmentFallbackTimer: number | null = null;
    if (gyeongseongEnvironment) {
      scene.background = gyeongseongEnvironment.background;
      scene.fog = gyeongseongEnvironment.fog;
      scene.add(gyeongseongEnvironment.root);
      gyeongseongEnvironment.ready.catch((error) => {
        if (import.meta.env.DEV) console.warn("[GyeongseongEnvironment] model load failed; streets fall back to blocks", error);
      });
      // Loading cover until the street's models are in (a very slow network never blocks the game: 20 s fallback).
      const markEnvironmentReady = () => {
        if (environmentFallbackTimer !== null) window.clearTimeout(environmentFallbackTimer);
        environmentFallbackTimer = null;
        if (visualCancelled) return;
        // Phase 10 hotfix (stutter): convert + compile every street material while the loading cover is still up,
        // so the first look at a new building / decal / fire does not stall on a shader compile.
        try { toonShading.apply(scene); renderer.compile(scene, camera); } catch { /* best effort */ }
        setEnvironmentReady(true);
      };
      environmentFallbackTimer = window.setTimeout(markEnvironmentReady, 20_000);
      // Phase 9B: editable dungeons (Floor 8) apply their Dungeon Editor data (dungeon.json, or the editor's Test
      // Play data) to this street only — lazy chunk, a missing / broken file keeps the original look.
      // Phase 9 Hotfix 1: the loading cover waits for the data street too (same 20 s fallback).
      const visualOverrideId = unit3Floor?.visualOverrideId;
      if (visualOverrideId) {
        const editorReady = import("../../three/dungeon/editor/dungeonVisualRuntime")
          .then((module) => module.attachDeployedDungeonVisual(gyeongseongEnvironment, dungeonMap, visualOverrideId))
          .then(async (attached) => {
            if (!attached) return;
            if (visualCancelled) { attached.dispose(); return; }
            detachEditorVisual = attached.dispose;
            updateEditorVisual = attached.update;
            await attached.ready;
          })
          .catch((error) => { gyeongseongEnvironment.street.visible = true; if (import.meta.env.DEV) console.warn("[DungeonEditor] data not applied", error); });
        Promise.all([gyeongseongEnvironment.ready.catch(() => undefined), editorReady]).finally(markEnvironmentReady);
      } else gyeongseongEnvironment.ready.catch(() => undefined).finally(markEnvironmentReady);
    } else if (dungeon4Environment) {
      scene.background = new THREE.Color(0x77b5d1);
      scene.fog = dungeon4Environment.fog;
      scene.add(dungeon4Environment.root);
    } else loadDungeonTextureSet(floorId)
      .then((textures) => {
        if (visualCancelled) {
          disposeDungeonTextureSet(textures);
          return;
        }
        dungeonTextures = textures;
        visualAssembly = assembleDungeonVisuals({
          dungeonMap,
          roomTemplate: FLOOR1_STANDARD_ROOM,
          corridorTemplate: FLOOR1_STANDARD_CORRIDOR,
          textures,
          visualSeed: `${floorId}:${dungeonRun.seed}`,
        });
        visualAssembly.setActiveRoom(currentRoomId);
        if (floorId === "floor-10") {
          const bossRoom = visualAssembly.roomGroups.get(DUNGEON10_BOSS_ROOM_ID);
          if (bossRoom) {
            bossRoom.scale.set(3, 3, 3);
            bossRoom.position.y += FLOOR1_STANDARD_ROOM.height;
          }
          dungeon10CollapseRef.current?.dispose();
          dungeon10CollapseRef.current = new Dungeon10BossRoomCollapse(
            scene, camera, bossRoom ?? null, `floor-10:${dungeonRun.seed}`, renderer.getPixelRatio(),
          );
        }
        visualAssemblyRef.current = visualAssembly;
        scene.add(visualAssembly.root);
      })
      .catch((error) => {
        if (import.meta.env.DEV) console.warn("[DungeonVisual] falling back", error);
        buildLegacyWorld();
        buildLegacyCorridors();
        scene.add(dungeonWorld);
        if (floorId === "floor-10" && !visualCancelled) {
          // Without the textured room only the space backdrop and camera shake remain.
          dungeon10CollapseRef.current?.dispose();
          dungeon10CollapseRef.current = new Dungeon10BossRoomCollapse(
            scene, camera, null, `floor-10:${dungeonRun.seed}`, renderer.getPixelRatio(),
          );
        }
      });

    const monsterGeometry = new THREE.PlaneGeometry(
      MONSTER_PLANE_HEIGHT * MONSTER_TEXTURE_ASPECT,
      MONSTER_PLANE_HEIGHT,
    );
    const monsterMaterial = new THREE.MeshBasicMaterial({
      transparent: true,
      alphaTest: 0.08,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const monster = new THREE.Mesh(monsterGeometry, monsterMaterial);
    const monsterBillboard = new THREE.Group();
    monsterBillboard.name = "MonsterBillboard";
    monsterBillboard.position.copy(monsterPositionTargetRef.current);
    monsterBillboard.visible = false;
    monster.renderOrder = 100;
    monsterBillboard.add(monster);
    monsterBillboard.lookAt(camera.position);
    scene.add(monsterBillboard);

    const monsterAnimation = new MonsterAnimationController(monster);
    const sword = new SwordViewModel(camera);
    const weapon = new WeaponAnimationController(sword, camera);
    const bossPresentation = new Dungeon10BossPresentation(scene, camera, dungeonCamera);
    const monsterTextures = createMonsterTextureCache(renderer);
    monsterTextures.preload(dungeonMap.rooms.flatMap((room) => {
      const monsterId = room.eliteConfig?.monsterId ?? room.combatConfig?.monsterId;
      if (!monsterId) return [];
      try {
        return [getMonsterVisualDefinition(monsterId).image];
      } catch {
        return [];
      }
    }));
    visualsRef.current = {
      sword,
      weapon,
      monster: monsterAnimation,
      monsterRoot: monsterBillboard,
      monsterMesh: monster,
      monsterTexture: null,
      monsterTextures,
      camera,
      dungeonCamera,
      bossPresentation,
    };
    if (
      shouldRestoreSavedFloorRun &&
      currentRoomId !== dungeonMap.startRoomId
    ) {
      window.setTimeout(() => {
        if (mountedRef.current) resumeRoomEntryRef.current(currentRoomId);
      }, 0);
    }

    const updateViewport = () => {
      weapon.cancel();
      const width = Math.max(container.clientWidth, 1);
      const height = Math.max(container.clientHeight, 1);
      const aspect = width / height;
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
      sword.updateAspect(aspect);
    };

    updateViewport();
    sword.setDefinition(
      getSwordDefinitionForEquippedItem(
        inventoryState.equippedItemIds.weaponSkin,
      ),
      camera.aspect,
    );
    window.addEventListener("resize", updateViewport);

    // diagnostics (checks / profiling): draw calls and triangles of the last frame
    (window as unknown as { __aaDungeonRenderInfo?: () => object }).__aaDungeonRenderInfo = () => ({ ...renderer.info.render, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, programs: renderer.info.programs?.length ?? 0, pixelRatio: renderer.getPixelRatio(), shadow: renderer.shadowMap.enabled });
    let animationFrameId = 0;
    const clock = new THREE.Clock();
    const render = () => {
      const delta = clock.getDelta();
      dungeon4Environment?.update(clock.elapsedTime);
      gyeongseongEnvironment?.update(camera);
      weapon.update(delta);
      monsterAnimation.update(delta);
      bossPresentation.update(delta);
      dungeon10CollapseRef.current?.update(performance.now());
      const positionBlend = 1 - Math.exp(-MONSTER_POSITION_RESPONSE * delta);
      monsterBillboard.position.lerp(
        monsterPositionTargetRef.current,
        positionBlend,
      );
      if (monsterBillboard.userData.monsterId === "dungeon9-corrupted-citizen") {
        // A camera-parallel plane preserves the source aspect after projection.
        monsterBillboard.quaternion.copy(camera.quaternion);
      } else {
        monsterBillboard.lookAt(camera.position);
      }
      updateEditorVisual?.(camera);
      toonShading.tick(scene); // converts meshes added since the last sweep (async-loaded buildings)
      renderer.render(scene, camera);
      animationFrameId = window.requestAnimationFrame(render);
    };
    animationFrameId = window.requestAnimationFrame(render);

    return () => {
      visualCancelled = true;
      if (environmentFallbackTimer !== null) window.clearTimeout(environmentFallbackTimer);
      window.cancelAnimationFrame(animationFrameId);
      window.removeEventListener("resize", updateViewport);
      visualsRef.current = null;
      restoreSkyLook();
      registerUnit3Floor9SkyLook(null);
      dungeonCamera.dispose();
      bossPresentation.dispose();
      dungeon10EntranceTokenRef.current += 1;
      dungeon10EntranceTimersRef.current.forEach((timer) => window.clearTimeout(timer));
      dungeon10EntranceTimersRef.current.clear();
      dungeon10CollapseRef.current?.dispose();
      dungeon10CollapseRef.current = null;
      if (floorId === "floor-10") stopAllDungeon10Sfx(100);
      monsterAnimation.dispose();
      weapon.dispose();
      sword.dispose();
      monsterTextures.dispose();
      monsterBillboard.removeFromParent();
      monster.removeFromParent();
      monsterGeometry.dispose();
      monsterMaterial.dispose();
      scene.remove(dungeonWorld);
      visualAssembly?.dispose();
      toonShading.dispose();
      visualAssemblyRef.current = null;
      if (dungeonTextures) disposeDungeonTextureSet(dungeonTextures);
      dungeon4Environment?.dispose();
      detachEditorVisual?.();
      gyeongseongEnvironment?.dispose();
      geometries.forEach((geometry) => geometry.dispose());
      materials.forEach((material) => material.dispose());
      renderer.dispose();
      // Phase 3 hotfix: release this context's GPU memory now instead of whenever the canvas is collected
      // (repeated entries / retries no longer pile up old WebGL contexts). Cached CPU-side assets are unaffected.
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
  }, []);

  const applyMonsterVisual = (
    definition: MonsterVisualDefinition,
  ): Promise<void> => {
    const visuals = visualsRef.current;
    if (!visuals) {
      return Promise.resolve();
    }
    const revision = ++monsterVisualRevisionRef.current;
    visuals.monsterRoot.visible = false;
    visuals.monsterMesh.material.map = null;
    visuals.monsterMesh.material.needsUpdate = true;
    return visuals.monsterTextures.load(definition.image).then((texture) => {
      if (!visualsRef.current || revision !== monsterVisualRevisionRef.current) {
        return;
      }
      if (!texture) {
        visuals.monsterMesh.material.map = null;
        visuals.monsterMesh.material.needsUpdate = true;
        return;
      }
      visuals.monsterTexture = texture;
      visuals.monsterRoot.userData.monsterId = definition.id;
      visuals.monsterMesh.material.map = texture;
      visuals.monsterMesh.material.needsUpdate = true;
      visuals.monsterMesh.scale.set(
        definition.displayScale *
          (definition.aspectRatio / MONSTER_TEXTURE_ASPECT),
        definition.displayScale,
        1,
      );
      visuals.monsterMesh.position.set(...definition.anchor);
    });
  };

  const playSword = (attackType: WeaponAttackType): Promise<void> => {
    const weapon = visualsRef.current?.weapon;
    if (!weapon) {
      return Promise.resolve();
    }

    return new Promise((resolve) => {
      const recordResult = () => {
        weaponResultRef.current = attackType;
      };
      const recordHit = () => {
        recordResult();
        // Chapter2 weapon hit feedback is committed after the attack VFX.
      };
      const started = weapon.play(attackType, {
        onHit: attackType === "hit" ? recordHit : undefined,
        onMiss: attackType === "miss" ? recordResult : undefined,
        onFinish: attackType === "finish" ? recordHit : undefined,
        onComplete: resolve,
      });
      if (!started) {
        resolve();
      }
    });
  };

  const prepareDungeon9ScriptedMonster = async () => {
    const visuals = visualsRef.current;
    if (!visuals) return;
    visuals.monsterRoot.visible = false;
    visuals.monster.reset();
    const room = getDungeonRoom(currentRoomId);
    monsterPositionTargetRef.current.set(
      ...room.explorationCameraPose.lookAt,
    );
    visuals.monsterRoot.position.copy(monsterPositionTargetRef.current);
    await applyMonsterVisual(getMonsterVisualDefinition("dungeon9-corrupted-citizen"));
    if (!mountedRef.current || visualsRef.current !== visuals) return;
    const image = visuals.monsterTexture?.image as HTMLImageElement | undefined;
    if (!image || !image.complete || image.naturalWidth <= 0 || !visuals.monsterMesh.material.map) {
      throw new Error("Dungeon9 citizen texture did not load");
    }
    await image.decode();
  };

  const revealDungeon9ScriptedMonster = async () => {
    const visuals = visualsRef.current;
    if (!visuals || !visuals.monsterMesh.material.map) return;
    visuals.monster.reset();
    visuals.monsterRoot.visible = true;
    await visuals.monster.play("appear");
  };

  const hideDungeon9ScriptedMonster = () => {
    if (visualsRef.current) visualsRef.current.monsterRoot.visible = false;
  };

  const playDungeon9ScriptedEnemyAttack = async () => {
    const visuals = visualsRef.current;
    if (!visuals) return;
    await visuals.monster.play("attack", () => {
      if (!mountedRef.current) return;
      playRandomizedOneShot(HIT_SFX_URL);
      playerHpRef.current = 0;
      setPlayerHp(0);
      setFloatingText(`-${DUNGEON9_SCRIPTED_ATTACK_DAMAGE}`);
      setDamageFlash(true);
      dungeon9AttackFeedbackTimerRef.current = window.setTimeout(() => {
        dungeon9AttackFeedbackTimerRef.current = null;
        if (!mountedRef.current) return;
        setFloatingText(null);
        setDamageFlash(false);
      }, 240);
    });
  };

  const playDungeon9FullHeal = () => {
    playerHpRef.current = maxHp;
    setPlayerHp(maxHp);
    playRandomizedOneShot(HEAL_SFX_URL);
  };

  const playDungeon9ScriptedStrike = async () => {
    const visuals = visualsRef.current;
    if (!visuals) return;
    playRandomizedOneShot(HIT_SFX_URL);
    await visuals.monster.play("scriptedShake");
    if (!mountedRef.current) return;
    await visuals.monster.play("defeat");
    visuals.monsterRoot.visible = false;
  };

  const playDungeon10PlayerAttack = (): Promise<void> => {
    const visuals = visualsRef.current;
    if (!visuals) return Promise.resolve();
    return new Promise((resolve) => {
      let hitAnimation: Promise<void> | null = null;
      const started = visuals.weapon.play("hit", {
        onHit: () => {
          playRandomizedOneShot(HIT_SFX_URL);
          hitAnimation = visuals.bossPresentation.playHit();
        },
        onComplete: () => {
          void (hitAnimation ?? Promise.resolve()).then(resolve);
        },
      });
      if (!started) resolve();
    });
  };

  const playDungeon10BossAttack = async (damage: number) => {
    const visuals = visualsRef.current;
    let damageResult = resolvePlayerDamage(playerHpRef.current, 0);
    if (!visuals) return damageResult;
    await visuals.bossPresentation.playAttack(() => {
      playRandomizedOneShot(HIT_SFX_URL);
      damageResult = applyPlayerDamage(damage);
      setDamageFlash(true);
      window.setTimeout(() => {
        if (mountedRef.current) setDamageFlash(false);
      }, 240);
    });
    return damageResult;
  };

  const healDungeon10Player = async (amount: number): Promise<void> => {
    const nextHp = Math.min(maxHp, playerHpRef.current + amount);
    if (nextHp === playerHpRef.current) return;
    playerHpRef.current = nextHp;
    setPlayerHp(nextHp);
    playRandomizedOneShot(HEAL_SFX_URL);
  };

  const playEnemyTurn = async () => {
    if (!mountedRef.current || enemyTurnProcessingRef.current) {
      return;
    }
    enemyTurnProcessingRef.current = true;
    try {
      setPhase("enemyTurn");
      const enemyName = activeMonsterName();
      const attackDamage = activeEnemyAttackDamage();
      setCombatMessage(dungeonDialogue.attackTitle(enemyName));
      const unit3Vfx = isUnit3StoryFloor ? getUnit3MonsterAttackVfx(activeMonsterDefinition().id) : null;
      if (unit3Vfx) {
        setU3MonsterVfx({ id: unit3Vfx, key: Date.now() });
        await new Promise((resolve) => window.setTimeout(resolve, UNIT3_MONSTER_ATTACK_LEAD_MS));
      }
      await visualsRef.current?.monster.play("attack", () => {
        if (!mountedRef.current) {
          return;
        }
        playRandomizedOneShot(HIT_SFX_URL);
        const damageResult = applyPlayerDamage(attackDamage);
        if (damageResult.isDefeated) {
          defeatProcessingRef.current = true;
        }
        setActualEnemyAttackCount((current) => current + 1);
        setFloatingText(`-${attackDamage}`);
        setDamageFlash(true);
        window.setTimeout(() => {
          if (mountedRef.current) {
            setFloatingText(null);
            setDamageFlash(false);
          }
        }, 240);
      });
      if (!mountedRef.current) {
        return;
      }
      if (playerHpRef.current === 0) {
        defeatProcessingRef.current = false;
        enterDefeatedState();
        return;
      }
      setPhase("awaitDamageResult");
      setCombatMessage(`${attackDamage}의 피해를 입었다.`);
    } finally {
      enemyTurnProcessingRef.current = false;
    }
  };

  const showResult = (finalResolution: CombatResolution) => {
    if (!mountedRef.current || resultFinalizedRef.current) {
      return;
    }
    resultFinalizedRef.current = true;
    criticalStateRef.current = {
      ...criticalStateRef.current,
      enemyStunned: false,
      pendingSkipEnemyTurn: false,
    };
    setEnemyStunned(false);
    setCriticalEffect(false);
    setResolution(finalResolution);
    setPhase("result");
    const combatRoomId = activeCombatRoomIdRef.current;
    if (
      combatRoomId &&
      resolutionOutcome(finalResolution) === "perfectVictory" &&
      !rewardedCombatRoomIdsRef.current.has(combatRoomId)
    ) {
      const amount = resolveDungeonGoldDrop(
        dungeonRun.seed,
        combatRoomId,
        activeCombatKindRef.current,
        activeFloorNumber,
      );
      rewardedCombatRoomIdsRef.current.add(combatRoomId);
      setGoldDrop(amount);
      setPlayerState((current) => ({ ...current, gold: current.gold + amount }));
      onGoldAwarded();
    }
    if (
      combatRoomId &&
      ((getDungeonRoom(combatRoomId).type === "combat" &&
        "outcome" in finalResolution &&
        shouldCompleteCombatRoom(finalResolution.outcome)) ||
        (getDungeonRoom(combatRoomId).type === "elite" &&
          "result" in finalResolution &&
          shouldCompleteEliteRoom(finalResolution.result)))
    ) {
      const nextProgress = completeRoomEvent(
        roomProgressRef.current,
        combatRoomId,
      );
      roomProgressRef.current = nextProgress;
      setRoomProgress(nextProgress);
    }
    processingRef.current = false;
    interactionLockRef.current = false;
  };

  const playVictory = async () => {
    const finalResolution = resolveCurrentCombat();
    setPhase("victory");
    setCombatMessage(dungeonDialogue.defeatedMonster(activeMonsterName()));
    const defeatVfx = isUnit3StoryFloor ? getUnit3MonsterDefeatVfx(activeMonsterDefinition().id) : null;
    if (defeatVfx) setU3MonsterVfx({ id: defeatVfx, key: Date.now() });
    await visualsRef.current?.monster.play("defeat");
    if (!mountedRef.current) {
      return;
    }
    showResult(finalResolution);
  };

  const beginAnswerSequence = () => {
    if (processingRef.current || phase !== "review") {
      return;
    }
    processingRef.current = true;
    if (visualsRef.current) {
      visualsRef.current.sword.root.visible = true;
    }
    setPhase("awaitPlayerAttack");
    setCombatMessage(dungeonDialogue.attackTitle(playerState.name || DEFAULT_PLAYER_NAME));
    setFloatingText(null);
  };

  const playPlayerAttack = async (isCorrect: boolean) => {
    setPhase("playerAttack");
    // final hotfix: the weapon equipped right now, by its display name (unknown / none → the old 「지팡이」)
    const swingWeaponId = inventoryState.equippedItemIds.weaponSkin ?? null;
    const swingWeaponName = swingWeaponId ? getItemDefinition(swingWeaponId)?.name ?? null : null;
    setCombatMessage(dungeonDialogue.swingSword(playerState.name || DEFAULT_PLAYER_NAME, swingWeaponName));
    const randomValue =
      isCorrect && forceCriticalNextAttackRef.current ? 0 : Math.random();
    const criticalResult = resolveCritical(
      {
        isCorrect,
        hasCriticalOccurred: criticalStateRef.current.hasCriticalOccurred,
        // Phase 6: the equipped weapon's critical bonus (독립군의 소총 +5%p); the once-per-combat rule is unchanged.
        chance: Math.min(1, DEFAULT_CRITICAL_CHANCE + Math.max(0, (() => { const id = inventoryState.equippedItemIds.weaponSkin; return (id ? getItemDefinition(id)?.equipmentStats?.criticalChanceBonus : 0) ?? 0; })())),
      },
      randomValue,
    );
    if (isCorrect && forceCriticalNextAttackRef.current) {
      forceCriticalNextAttackRef.current = false;
      setForceCriticalNextAttack(false);
    }
    const nextAnswers = [...answersRef.current, isCorrect];
    const isFinalQuestion = questionIndexRef.current >= combatQuestionCount - 1;
    const hasUpcomingEnemyTurn =
      !isFinalQuestion || nextAnswers.filter(Boolean).length < combatQuestionCount;
    criticalStateRef.current = applyCriticalResult(
      criticalStateRef.current,
      criticalResult,
      hasUpcomingEnemyTurn,
    );
    setHasCriticalOccurred(criticalStateRef.current.hasCriticalOccurred);
    setEnemyStunned(criticalStateRef.current.enemyStunned);
    setCriticalEffect(criticalResult.isCritical);
    // Phase 3 hotfix: the weapon VFX starts together with the swing (was: after the whole 465 ms swing). The
    // monster hit / HIT SFX / damage still follow once both have finished, exactly once per attack.
    await Promise.all([playSword(isCorrect ? "hit" : "miss"), isCorrect ? playEquippedWeaponVfx() : Promise.resolve()]);
    if (!mountedRef.current) {
      return;
    }

    if (isCorrect) {
      setFloatingText(criticalResult.isCritical ? "CRITICAL" : "HIT");
      const hitAnimation = visualsRef.current?.monster.play(
        criticalResult.isCritical ? "criticalHit" : "hit",
      );
      playRandomizedOneShot(HIT_SFX_URL);
      await hitAnimation;
    } else {
      setFloatingText("MISS");
      await visualsRef.current?.monster.play("miss");
    }
    if (!mountedRef.current) {
      return;
    }
    if (!criticalResult.isCritical) {
      setFloatingText(null);
    }

    answersRef.current = nextAnswers;
    setPhase(
      criticalResult.isCritical ? "awaitCriticalResult" : "awaitAttackResult",
    );
    setCombatMessage(
      criticalResult.isCritical
        ? "치명타!"
        : isCorrect
          ? "공격이 적중했다!"
          : "공격이 빗나갔다!",
    );
  };

  const continueAfterAttackResult = async () => {
    setFloatingText(null);
    setCriticalEffect(false);
    if (questionIndexRef.current < combatQuestionCount - 1) {
      if (criticalStateRef.current.pendingSkipEnemyTurn) {
        setPhase("awaitStunSkip");
        setCombatMessage(dungeonDialogue.stunned(activeMonsterName()));
      } else {
        setPhase("awaitEnemyTurn");
        setCombatMessage(dungeonDialogue.turn(activeMonsterName()));
      }
      return;
    }

    const correctCount = answersRef.current.filter(Boolean).length;
    if (correctCount === combatQuestionCount) {
      criticalStateRef.current = {
        ...criticalStateRef.current,
        enemyStunned: false,
        pendingSkipEnemyTurn: false,
      };
      setEnemyStunned(false);
      await playVictory();
    } else if (criticalStateRef.current.pendingSkipEnemyTurn) {
      setPhase("awaitStunSkip");
      setCombatMessage(dungeonDialogue.stunned(activeMonsterName()));
    } else {
      setPhase("awaitEnemyTurn");
      setCombatMessage(dungeonDialogue.turn(activeMonsterName()));
    }
  };

  const potionName = (kind: PotionKind) =>
    kind === "smallPotion" ? "소형 회복 물약" : "중형 회복 물약";

  const potionQuantity = (kind: PotionKind) =>
    kind === "smallPotion" ? smallPotionQuantity : mediumPotionQuantity;

  const openItemSelect = () => {
    if (
      phase !== "playerCommand" ||
      processingRef.current ||
      mustAttackNextTurn ||
      playerHp >= maxHp
    ) {
      return;
    }
    setPhase("itemSelect");
    setCombatMessage("사용할 아이템을 선택하세요.");
  };

  const selectPotion = (kind: PotionKind) => {
    if (
      phase !== "itemSelect" ||
      itemProcessingRef.current ||
      potionQuantity(kind) <= 0 ||
      playerHp >= maxHp
    ) {
      return;
    }
    selectedPotionRef.current = kind;
    setSelectedPotion(kind);
    setPhase("awaitItemUse");
    setCombatMessage(dungeonDialogue.askUseItem(potionName(kind)));
  };

  const cancelItemSelect = () => {
    if (itemProcessingRef.current) {
      return;
    }
    selectedPotionRef.current = null;
    setSelectedPotion(null);
    setPhase("playerCommand");
    setCombatMessage("무엇을 할까?");
  };

  const confirmPotionUse = () => {
    const kind = selectedPotionRef.current;
    if (
      phase !== "awaitItemUse" ||
      !kind ||
      itemProcessingRef.current ||
      processingRef.current
    ) {
      return;
    }

    itemProcessingRef.current = true;
    const result = resolvePotionUse({
      currentHp: playerHp,
      maxHp,
      potionKind: kind,
      quantity: potionQuantity(kind),
    });
    if (!result.success) {
      itemProcessingRef.current = false;
      selectedPotionRef.current = null;
      setSelectedPotion(null);
      setPhase("itemSelect");
      setCombatMessage(
        result.failureReason === "fullHp"
          ? "HP가 가득 차 있어 물약을 사용할 수 없다."
          : "해당 물약을 가지고 있지 않다.",
      );
      return;
    }

    processingRef.current = true;
    enemyTurnFromItemRef.current = false;
    pendingPotionResultRef.current = result;
    if (kind === "smallPotion") {
      setSmallPotionQuantity(result.remainingQuantity);
      setInventoryState((current) => changeItemQuantity(current, "potion-small", -1));
    } else {
      setMediumPotionQuantity(result.remainingQuantity);
      setInventoryState((current) => changeItemQuantity(current, "potion-medium", -1));
    }
    onInventoryChanged();
    setMustAttackNextTurn(false);
    setPhase("itemUse");
    setCombatMessage(dungeonDialogue.usedItem(
      playerState.name || DEFAULT_PLAYER_NAME,
      potionName(kind),
    ));
  };

  const applyPotionHealing = () => {
    const result = pendingPotionResultRef.current;
    if (phase !== "itemUse" || !result) {
      return;
    }
    setPlayerHp((current) =>
      applyDungeonPlayerHealing(current, result.healedAmount, maxHp),
    );
    if (result.healedAmount > 0) {
      playRandomizedOneShot(HEAL_SFX_URL);
    }
    setFloatingText(`+${result.healedAmount}`);
    setPhase("awaitHealResult");
    setCombatMessage(`HP가 ${result.healedAmount} 회복되었다.`);
    window.setTimeout(() => {
      if (mountedRef.current) {
        setFloatingText(null);
      }
    }, 520);
  };

  const advanceCombatMessage = async () => {
    if (interactionLockRef.current) {
      return;
    }
    interactionLockRef.current = true;
    setInteractionLocked(true);
    try {
      if (phase === "awaitPlayerAttack") {
        const result = pendingResultRef.current;
        if (result) {
          await playPlayerAttack(result.isCorrect);
        }
        return;
      }

      if (phase === "itemUse") {
        applyPotionHealing();
        return;
      }

      if (phase === "awaitHealResult") {
        pendingPotionResultRef.current = null;
        selectedPotionRef.current = null;
        setSelectedPotion(null);
        itemProcessingRef.current = false;
        setPhase("playerCommand");
        setCombatMessage("무엇을 할까?");
        processingRef.current = false;
        return;
      }

      if (
        phase === "awaitAttackResult" ||
        phase === "awaitCriticalResult"
      ) {
        await continueAfterAttackResult();
        return;
      }

      if (phase === "awaitStunSkip") {
        const consumed = consumeEnemyTurnSkip(criticalStateRef.current);
        criticalStateRef.current = consumed.state;
        if (consumed.skipped) {
          setSkippedEnemyAttackCount((current) => current + 1);
        }
        setEnemyStunned(false);
        if (questionIndexRef.current >= combatQuestionCount - 1) {
          pendingResultRef.current = null;
          setPhase("awaitEscape");
          setCombatMessage(dungeonDialogue.waryRetreat(activeMonsterName()));
          processingRef.current = false;
          return;
        }
        const nextQuestionIndex = questionIndexRef.current + 1;
        questionIndexRef.current = nextQuestionIndex;
        setQuestionIndex(nextQuestionIndex);
        pendingResultRef.current = null;
        setPhase("playerCommand");
        setCombatMessage("무엇을 할까?");
        processingRef.current = false;
        return;
      }

      if (phase === "awaitEnemyTurn") {
        await playEnemyTurn();
        return;
      }

      if (phase === "awaitDamageResult") {
        if (enemyTurnFromItemRef.current) {
          enemyTurnFromItemRef.current = false;
          pendingResultRef.current = null;
          setPhase("playerCommand");
          setCombatMessage("무엇을 할까?");
          processingRef.current = false;
        } else if (questionIndexRef.current < combatQuestionCount - 1) {
          const nextQuestionIndex = questionIndexRef.current + 1;
          questionIndexRef.current = nextQuestionIndex;
          setQuestionIndex(nextQuestionIndex);
          pendingResultRef.current = null;
          setPhase("playerCommand");
          setCombatMessage("무엇을 할까?");
          processingRef.current = false;
        } else {
          setPhase("awaitEscape");
          setCombatMessage(dungeonDialogue.waryRetreat(activeMonsterName()));
        }
        itemProcessingRef.current = false;
        return;
      }

      if (phase === "awaitStagger") {
        setPhase("finishingAttack");
        setCombatMessage("마무리 공격!");
        await visualsRef.current?.monster.play("stagger");
        // Phase 3 hotfix: finishing blow — VFX starts with the swing (see playPlayerAttack).
        await Promise.all([playSword("finish"), playEquippedWeaponVfx()]);
        const hitAnimation = visualsRef.current?.monster.play("hit");
        playRandomizedOneShot(HIT_SFX_URL);
        await hitAnimation;
        await playVictory();
        return;
      }

      if (phase === "awaitEscape") {
        const finalResolution = resolveCurrentCombat();
        setPhase("enemyEscaped");
        setCombatMessage(
          activeCombatKindRef.current === "elite"
            ? "정예 몬스터가 도망쳤다."
            : `${activeMonsterName()}이 달아난다.`,
        );
        await visualsRef.current?.monster.play("escape");
        showResult(finalResolution);
      }
    } finally {
      interactionLockRef.current = false;
      setInteractionLocked(false);
    }
  };

  const openQuestion = () => {
    if (phase !== "playerCommand" || processingRef.current) {
      return;
    }
    pendingResultRef.current = null;
    setMustAttackNextTurn(false);
    if (visualsRef.current) {
      visualsRef.current.sword.root.visible = false;
    }
    setPhase("question");
    setCombatMessage("문제를 풀고 해설을 확인하세요.");
  };

  const completeQuestionReview = () => {
    if (phase !== "review" || processingRef.current) {
      return;
    }
    const result = pendingResultRef.current;
    if (!result) {
      return;
    }
    beginAnswerSequence();
  };

  const initializeCombatEncounterState = () => {
    answersRef.current = [];
    questionIndexRef.current = 0;
    pendingResultRef.current = null;
    processingRef.current = false;
    interactionLockRef.current = false;
    enemyTurnProcessingRef.current = false;
    resultFinalizedRef.current = false;
    criticalStateRef.current = INITIAL_CRITICAL_STATE;
    forceCriticalNextAttackRef.current = false;
    itemProcessingRef.current = false;
    selectedPotionRef.current = null;
    pendingPotionResultRef.current = null;
    enemyTurnFromItemRef.current = false;
    visualsRef.current?.monster.reset();
    if (visualsRef.current) {
      visualsRef.current.sword.root.visible = true;
    }
    setQuestionIndex(0);
    setActualEnemyAttackCount(0);
    setSkippedEnemyAttackCount(0);
    setHasCriticalOccurred(false);
    setEnemyStunned(false);
    setCriticalEffect(false);
    setForceCriticalNextAttack(false);
    setInteractionLocked(false);
    setSelectedPotion(null);
    setMustAttackNextTurn(false);
    setResolution(null);
    setGoldDrop(0);
    setFloatingText(null);
    setDamageFlash(false);
    setCombatMessage(dungeonDialogue.encounter(
      activeMonsterName(),
      activeCombatKindRef.current === "elite",
    ));
    setPhase("intro");
  };

  const startCombatForRoom = (roomId: string) => {
    if (
      activeCombatRoomIdRef.current ||
      roomProgressRef.current[roomId]?.eventCompleted
    ) {
      return;
    }
    const room = getDungeonRoom(roomId);
    const combatKind: CombatKind = room.type === "elite" ? "elite" : "normal";
    const config =
      room.type === "elite" ? room.eliteConfig : room.combatConfig;
    if (!config) {
      throw new Error(`[DungeonScreen] Combat room ${roomId} has no config`);
    }
    const questions = runQuestionAssignments[roomId];
    if (!questions) {
      throw new Error(`[DungeonScreen] No run question assignment for ${roomId}`);
    }
    activeQuestionsRef.current = questions;
    setActiveQuestions(questions);
    activeCombatKindRef.current = combatKind;
    activeCombatRoomIdRef.current = roomId;
    void (async () => {
      await applyMonsterVisual(getMonsterVisualDefinition(config.monsterId));
      if (!mountedRef.current || activeCombatRoomIdRef.current !== roomId) return;
      setActiveCombatKind(combatKind);
      setActiveCombatRoomId(roomId);
      const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      visualsRef.current?.dungeonCamera.transitionToPose(
        config.combatCameraPose,
        reducedMotion,
        () => {
          if (
            !mountedRef.current ||
            activeCombatRoomIdRef.current !== roomId ||
            roomProgressRef.current[roomId]?.eventCompleted
          ) return;
          initializeCombatEncounterState();
          setDungeonMode("combat");
        },
      );
    })();
  };

  const continueExplorationAfterResult = (
    message = "전투 이벤트가 끝났다. 이동할 길을 선택하자.",
  ) => {
    if (phase !== "result") {
      return;
    }
    const roomId = activeCombatRoomIdRef.current;
    if (!roomId) {
      return;
    }
    const room = getDungeonRoom(roomId);
    activeCombatRoomIdRef.current = null;
    setActiveCombatRoomId(null);
    setDungeonMode("roomEvent");
    visualsRef.current?.monster.reset();
    if (visualsRef.current) {
      visualsRef.current.monsterRoot.visible = false;
      visualsRef.current.sword.root.visible = true;
    }
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    visualsRef.current?.dungeonCamera.transitionToPose(
      room.explorationCameraPose,
      reducedMotion,
      () => {
        if (!mountedRef.current) {
          return;
        }
        if (unit3Floor && roomId === findCartRoomId(dungeonMap) && !u3Flag(unit3Floor.flags.mainFight)) {
          setDungeonMode("roomEvent");
          setU3Story({ kind: "cartAfter", roomId });
          return;
        }
        const roomCombat = u3RoomCombatRef.current;
        if (unit3Floor && roomCombat && roomCombat.roomId === roomId) {
          // Phase 7 (Floor 6 event 1): the won fight → the event's after-story (the event is recorded when it ends)
          u3RoomCombatRef.current = null;
          setDungeonMode("roomEvent");
          setU3Story({ kind: "roomAfter", index: roomCombat.index, roomIndex: roomCombat.roomIndex, roomId });
          return;
        }
        setExplorationMessage(message);
        setDungeonMode("exploration");
      },
    );
  };

  const updateActiveRoomEvent = (event: ActiveRoomEvent | null) => {
    activeRoomEventRef.current = event;
    setActiveRoomEvent(event);
  };

  const beginRoomEventQuestion = (roomId: string, kind: RoomEventKind) => {
    if (
      eventInteractionLockRef.current ||
      activeRoomEventRef.current?.phase === "question" ||
      activeRoomEventRef.current?.phase === "review" ||
      roomProgressRef.current[roomId]?.eventCompleted
    ) {
      return;
    }
    eventInteractionLockRef.current = true;
    const questions = runQuestionAssignments[roomId];
    if (!questions || questions.length !== 1) {
      throw new Error(`[DungeonScreen] No unique run question assignment for ${roomId}`);
    }
    pendingRoomEventResultRef.current = null;
    updateActiveRoomEvent({ roomId, kind, phase: "question" });
    setActiveQuestions(questions);
    setDungeonMode("roomEvent");
    window.setTimeout(() => {
      eventInteractionLockRef.current = false;
    }, 0);
  };

  const investigateTreasure = () => {
    const event = activeRoomEventRef.current;
    if (!event || event.kind !== "treasure" || event.phase !== "treasurePrompt") {
      return;
    }
    beginRoomEventQuestion(event.roomId, "treasure");
  };

  const advanceTrapIntroduction = () => {
    const event = activeRoomEventRef.current;
    if (
      !event ||
      event.kind !== "trap" ||
      eventInteractionLockRef.current ||
      !event.phase.startsWith("trapIntro")
    ) {
      return;
    }
    eventInteractionLockRef.current = true;
    const next = advanceTrapIntro(event.phase);
    if (next.startsQuestion) {
      eventInteractionLockRef.current = false;
      beginRoomEventQuestion(event.roomId, "trap");
      return;
    }
    updateActiveRoomEvent({ ...event, phase: next.phase, message: next.message });
    window.setTimeout(() => {
      eventInteractionLockRef.current = false;
    }, 0);
  };

  const finishRoomEventAfterReview = () => {
    const event = activeRoomEvent;
    const result = pendingRoomEventResultRef.current;
    if (
      !event ||
      event.phase !== "review" ||
      !result ||
      eventResultProcessingRef.current
    ) {
      return;
    }
    eventResultProcessingRef.current = true;
    const room = getDungeonRoom(event.roomId);
    const resolution = resolveDungeonRoomEvent(room, result.isCorrect);
    const eventDamage = resolution.damage;
    if (eventDamage > 0) {
      const damageResult = applyPlayerDamage(eventDamage);
      setFloatingText(`-${eventDamage}`);
      setDamageFlash(true);
      window.setTimeout(() => {
        if (mountedRef.current) {
          setFloatingText(null);
          setDamageFlash(false);
        }
      }, 240);
      if (damageResult.isDefeated) {
        enterDefeatedState();
        return;
      }
    }
    const nextProgress = completeRoomEventWithResult(
      roomProgressRef.current,
      event.roomId,
      resolution.eventResult,
    );
    roomProgressRef.current = nextProgress;
    setRoomProgress(nextProgress);
    let resultMessage = resolution.message;
    if (event.kind === "treasure" && result.isCorrect) {
      const amount = resolveDungeonGoldDrop(
        dungeonRun.seed,
        event.roomId,
        "treasure",
        activeFloorNumber,
      );
      setPlayerState((current) => ({ ...current, gold: current.gold + amount }));
      onGoldAwarded();
      resultMessage = `보물상자에서 ${amount} Gold를 획득했다!`;
    }
    setExplorationMessage(resultMessage);
    updateActiveRoomEvent({
      ...event,
      phase: "result",
      isCorrect: result.isCorrect,
      message: resultMessage,
    });
  };

  const continueAfterRoomEvent = () => {
    if (!activeRoomEvent || activeRoomEvent.phase !== "result") {
      return;
    }
    pendingRoomEventResultRef.current = null;
    updateActiveRoomEvent(null);
    eventResultProcessingRef.current = false;
    setDungeonMode("exploration");
  };

  /** Boss-room first entry: hold → camera shake → crack ×2 → shatter → space → boss → BossCombat. */
  const playDungeon10BossEntrance = (presentation: Dungeon10BossPresentation) => {
    const token = ++dungeon10EntranceTokenRef.current;
    const isCancelled = () => !mountedRef.current || token !== dungeon10EntranceTokenRef.current;
    void presentation.preload(DUNGEON10_BOSS_IMAGE_URL);
    const hold = (durationMs: number) => new Promise<void>((resolve) => {
      const timer = window.setTimeout(() => {
        dungeon10EntranceTimersRef.current.delete(timer);
        resolve();
      }, durationMs);
      dungeon10EntranceTimersRef.current.add(timer);
    });
    void runDungeon10BossEntrance({
      hold,
      cameraShake: (durationMs) => dungeon10CollapseRef.current?.shakeCamera(durationMs) ?? hold(durationMs),
      crack1: () => {
        playDungeon10Sfx("crack1");
        dungeon10CollapseRef.current?.setStage("crack1");
      },
      crack2: () => {
        playDungeon10Sfx("crack2");
        dungeon10CollapseRef.current?.setStage("crack2");
      },
      shatter: () => {
        playDungeon10Sfx("shatter");
        dungeon10CollapseRef.current?.shatter();
      },
      bossAppear: () => presentation.appear(DUNGEON10_BOSS_IMAGE_URL),
      combat: () => {
        if (!isCancelled()) setFloor10BossPhase("combat");
      },
    }, isCancelled);
  };

  const handleRoomEntered = (roomId: string) => {
    if (roomEventProcessingRef.current) {
      return;
    }
    roomEventProcessingRef.current = true;
    setDungeonMode("roomEvent");
    try {
      if (floorId === "floor-10" && roomId === DUNGEON10_BOSS_ROOM_ID) {
        if (floor10BossPhase !== "idle") return;
        const presentation = visualsRef.current?.bossPresentation;
        if (!presentation) {
          setFloor10BossPhase("combat");
          return;
        }
        setFloor10BossPhase("playing");
        playDungeon10BossEntrance(presentation);
        return;
      }
      if (unit3Floor && questStoryEnabled && floorQuestStarted) {
        if (roomId === findCartRoomId(dungeonMap) && !u3Flag(unit3Floor.flags.mainFight)) {
          setU3Story({ kind: "cartIntro", roomId });
          return;
        }
        const roomIndex = getStoryIndexForRoom(roomId);
        const storyIndex = roomIndex >= 0 && !isUnit3StoryRoomDone(unit3Floor, u3FlagsRef.current, roomIndex)
          ? getUnit3StoryIndexForRoom(unit3Floor, u3FlagsRef.current, roomIndex) : -1;
        if (storyIndex >= 0) {
          // Phase 6 (Floor 5): story conditions (rescue / elite) — not yet: message only, the room stays unresolved.
          const blocked = unit3Floor.storyGate?.(storyIndex, u3FlagsRef.current, dungeonMap, roomProgressRef.current);
          if (blocked) {
            setExplorationMessage(blocked);
            setDungeonMode("exploration");
            return;
          }
          setU3Story({ kind: "room", index: storyIndex, roomIndex, roomId });
          return;
        }
        if (isFinalRoom(dungeonMap, roomId) && !u3Flag(unit3Floor.flags.finalStory)) {
          // The final room has no combat; the gate already required all three story events.
          setU3Story({ kind: "final", roomId });
          return;
        }
      }
      if (isUnit3StoryFloor && isFinalRoom(dungeonMap, roomId) && floorQuestStarted) {
        // Story already seen (or quest completed): offer the usual "return to base camp" prompt.
        setObjectiveEvent("retry");
        return;
      }
      if (questStoryEnabled && floorId === "floor-6") {
        const clueRoomIds = selectDungeon6StoryRoomIds(dungeonMap);
        const clueRooms = clueRoomIds.map((id) => dungeonMap.rooms.find((room) => room.id === id)).filter((room): room is DungeonRoomNode => Boolean(room));
        const clueIndex = clueRooms.findIndex((room) => room.id === roomId);
        if (clueIndex >= 0 && !roomProgressRef.current[roomId]?.eventCompleted) {
          setFloor6ClueStoryIndex(clueIndex);
          return;
        }
      }
      if (questStoryEnabled && floorId === "floor-2") {
        const clueIndex = selectDungeon2StoryRoomIds(dungeonMap).indexOf(roomId);
        if (clueIndex >= 0 && !roomProgressRef.current[roomId]?.eventCompleted) {
          setFloor2ClueStoryIndex(clueIndex);
          return;
        }
        if (floorQuestStarted && isFinalRoom(dungeonMap, roomId) && !firstObjectiveEventSeen) {
          setFloor2FinalStoryVisible(true);
          return;
        }
      }
      if (questStoryEnabled && floorId === "floor-3" && floorQuestStarted && isFinalRoom(dungeonMap, roomId) && !firstObjectiveEventSeen) {
        setFloor3FinalStoryVisible(true);
        return;
      }
      if (questStoryEnabled && floorId === "floor-4" && floorQuestStarted && isFinalRoom(dungeonMap, roomId) && !firstObjectiveEventSeen) {
        setFloor4FinalStoryVisible(true);
        return;
      }
      if (questStoryEnabled && floorId === "floor-5" && floorQuestStarted && isFinalRoom(dungeonMap, roomId) && !firstObjectiveEventSeen) {
        setFloor5FinalStoryVisible(true);
        return;
      }
      if (questStoryEnabled && floorId === "floor-1" && floorQuestStarted && (roomId === dungeonRun.generatedDungeon?.finalQuestRoomId || getDungeonRoom(roomId).type === "quest") && !firstObjectiveEventSeen) {
        setFloor1FinalStoryVisible(true);
        return;
      }
      if (questStoryEnabled && floorId === "floor-7") {
        const clueRoomIds = selectDungeon7StoryRoomIds(dungeonMap);
        const clueRooms = clueRoomIds.map((id) => dungeonMap.rooms.find((room) => room.id === id)).filter((room): room is DungeonRoomNode => Boolean(room));
        const clueIndex = clueRooms.findIndex((room) => room.id === roomId);
        if (clueIndex >= 0 && !roomProgressRef.current[roomId]?.eventCompleted) {
          setFloor7ClueStoryIndex(clueIndex);
          return;
        }
      }
      if (questStoryEnabled && floorId === "floor-8") {
        const clueIndex = selectDungeon8StoryRoomIds(dungeonMap).indexOf(roomId);
        if (clueIndex >= 0 && !roomProgressRef.current[roomId]?.eventCompleted) {
          setFloor8ClueStoryIndex(clueIndex);
          return;
        }
      }
      if (questStoryEnabled && floorId === "floor-9") {
        const clueRoomIds = selectDungeon9StoryRoomIds(dungeonMap);
        const clueRooms = clueRoomIds.map((id) => dungeonMap.rooms.find((room) => room.id === id)).filter((room): room is DungeonRoomNode => Boolean(room));
        const clueIndex = clueRooms.findIndex((room) => room.id === roomId);
        if (clueIndex >= 0 && !roomProgressRef.current[roomId]?.eventCompleted) {
          setFloor9ClueStoryIndex(clueIndex);
          return;
        }
      }
      const artifactByRoomId: Record<string, PrehistoryArtifactId> = {
        "room-story-hand-axe": "hand-axe",
        "room-story-tanged-point": "tanged-point",
        "room-story-pottery": "comb-pattern-pottery",
      };
      const artifactId = floorId === "floor-1" ? undefined : artifactByRoomId[roomId];
      const collectionRule = getItemCollectionQuestRuleForFloor(floorId);
      if (artifactId && collectionRule && !roomProgressRef.current[roomId]?.eventCompleted) {
        if (shouldRunItemCollectionQuestEvent(inventoryState, floorQuestStatus, collectionRule, roomId)) {
          setActiveArtifactEvent(artifactId);
          return;
        }
        const nextProgress = completeRoomEvent(roomProgressRef.current, roomId);
        roomProgressRef.current = nextProgress;
        setRoomProgress(nextProgress);
        setDungeonMode("exploration");
        return;
      }
      if (floorQuestStarted && (roomId === dungeonRun.generatedDungeon?.finalQuestRoomId || getDungeonRoom(roomId).type === "quest")) {
        setObjectiveEvent(
          floorQuestStatus === "completed" || floorId === "floor-1" || firstObjectiveEventSeen
            ? "retry"
            : "first",
        );
        return;
      }
      const room = getDungeonRoom(roomId);
      const action = resolveRoomEntry(room, roomProgressRef.current[roomId]);
      if (action.type === "startCombat" || action.type === "startEliteCombat") {
        startCombatForRoom(roomId);
        return;
      }
      if (action.type === "startTrap") {
        const step = getTrapIntroStep("trapIntroFloor");
        updateActiveRoomEvent({
          roomId,
          kind: "trap",
          phase: step.phase,
          message: step.message,
        });
        return;
      }
      if (action.type === "showTreasure" && !roomProgressRef.current[roomId]?.eventCompleted) {
        const step = getTreasurePromptStep();
        updateActiveRoomEvent({
          roomId,
          kind: "treasure",
          phase: step.phase,
          message: step.message,
        });
        return;
      }
      if (
        (room.type === "empty" || room.type === "start") &&
        !roomProgressRef.current[roomId]?.eventCompleted
      ) {
        const nextProgress = completeRoomEvent(
          roomProgressRef.current,
          roomId,
        );
        roomProgressRef.current = nextProgress;
        setRoomProgress(nextProgress);
      }
      setExplorationMessage(action.message);
      setDungeonMode("exploration");
    } finally {
      roomEventProcessingRef.current = false;
    }
  };
  resumeRoomEntryRef.current = handleRoomEntered;

  const moveToConnectedRoom = (route: TraversableDungeonConnection) => {
    if (
      dungeonMode !== "exploration" ||
      movementProcessingRef.current ||
      activeCombatRoomIdRef.current
    ) {
      return;
    }
    // Phase 10 (Floor 9): a room that cannot be entered yet (the elite dead end before event 2) — message, no move
    const roomBlocked = unit3Floor?.roomGate?.(route.targetRoomId, u3FlagsRef.current);
    if (roomBlocked) {
      setExplorationMessage(roomBlocked);
      return;
    }
    if (unit3Floor && isFinalRoom(dungeonMap, route.targetRoomId)) {
      // Phase 6 Hotfix 2: Unit 3 room-exploration floors — every room explored first (카이든's line, one per attempt)
      if (!canEnterFinalRoomAfterFullExploration(dungeonMap, roomProgressRef.current)) {
        if (!u3Story) setU3Story({ kind: "finalGate" });
        return;
      }
    } else if (
      isFinalRoom(dungeonMap, route.targetRoomId) &&
      !canEnterFinalRoom(dungeonMap, roomProgressRef.current)
    ) {
      setFinalGateDialogueStep(0);
      return;
    }
    const controller = visualsRef.current?.dungeonCamera;
    if (!controller) {
      return;
    }
    movementProcessingRef.current = true;
    setDungeonMode("moving");
    setExplorationMessage("복도를 따라 이동하는 중...");
    const sourceRoomId = currentRoomId;
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const targetRoom = getDungeonRoom(route.targetRoomId);
    const steps = buildDungeonNavigationPath({
      sourceRoom: getDungeonRoom(sourceRoomId),
      targetRoom,
      route,
    });
    controller.moveAlongSteps(steps, {
      reducedMotion,
      onComplete: () => {
        if (!mountedRef.current || !movementProcessingRef.current) {
          return;
        }
        if (floorId !== "floor-10") {
          controller.setPose({
            position: targetRoom.explorationCameraPose.position,
            lookAt: targetRoom.explorationCameraPose.lookAt,
            rotationY: DUNGEON_CANONICAL_YAW,
          });
        }
        movementProcessingRef.current = false;
        setPreviousRoomId(sourceRoomId);
        setCurrentRoomId(route.targetRoomId);
        visualAssemblyRef.current?.setActiveRoom(route.targetRoomId);
        handleRoomEntered(route.targetRoomId);
      },
    });
  };

  const restartTestDungeon = (restoreHp = true) => {
    visualsRef.current?.dungeonCamera.cancel();
    if (floorId === "floor-10") {
      dungeon10EntranceTokenRef.current += 1;
      dungeon10EntranceTimersRef.current.forEach((timer) => window.clearTimeout(timer));
      dungeon10EntranceTimersRef.current.clear();
      dungeon10CollapseRef.current?.reset();
      stopAllDungeon10Sfx(100);
      visualsRef.current?.bossPresentation.reset();
      setFloor10BossPhase("idle");
      setBossQuizAttemptSeed(createBossQuizAttemptSeed());
    }
    movementProcessingRef.current = false;
    roomEventProcessingRef.current = false;
    activeCombatRoomIdRef.current = null;
    activeCombatKindRef.current = "normal";
    pendingRoomEventResultRef.current = null;
    activeRoomEventRef.current = null;
    eventInteractionLockRef.current = false;
    eventResultProcessingRef.current = false;
    defeatProcessingRef.current = false;
    dungeonExitProcessingRef.current = false;
    let nextProgress = restoreRoomProgress(dungeonMap, undefined);
    // Unit 3: events already seen stay resolved after "다시 도전하기" (flags are persistent).
    if (unit3Floor) nextProgress = unit3Floor.applyProgress(dungeonMap, nextProgress, u3FlagsRef.current);
    if (floorId === "floor-2" && nextProgress[dungeonMap.startRoomId]) {
      nextProgress[dungeonMap.startRoomId] = { roomId: dungeonMap.startRoomId, eventCompleted: false };
    }
    roomProgressRef.current = nextProgress;
    setRoomProgress(nextProgress);
    setActiveCombatRoomId(null);
    setActiveCombatKind("normal");
    setActiveRoomEvent(null);
    setPreviousRoomId(null);
    setCurrentRoomId(dungeonMap.startRoomId);
    setVisitedRoomIds(new Set([dungeonMap.startRoomId]));
    setDungeonMode("exploration");
    setFailureState("none");
    setExitConfirmOpen(false);
    setRunActionBusy(false);
    setExplorationMessage("던전의 시작점이다.");
    if (floorId === "floor-2" && floorQuestStarted) {
      setDungeonMode("roomEvent");
      setFloor2EntryStoryVisible(true);
    }
    initializeCombatEncounterState();
    interactionLockRef.current = false;
    setInteractionLocked(false);
    if (restoreHp) {
      playerHpRef.current = maxHp;
      setPlayerHp(maxHp);
    }
    setSmallPotionQuantity(getItemQuantity(inventoryState, "potion-small"));
    setMediumPotionQuantity(getItemQuantity(inventoryState, "potion-medium"));
    const startRoom = getDungeonRoom(dungeonMap.startRoomId);
    visualAssemblyRef.current?.setActiveRoom(dungeonMap.startRoomId);
    visualsRef.current?.dungeonCamera.setPose(startRoom.explorationCameraPose);
    visualsRef.current?.monster.reset();
    if (visualsRef.current) {
      visualsRef.current.monsterRoot.visible = false;
      visualsRef.current.sword.root.visible = true;
    }
  };

  const retryAfterDefeat = () => {
    if (dungeonExitProcessingRef.current) return;
    dungeonExitProcessingRef.current = true;
    setRunActionBusy(true);
    if (floorId !== "floor-10") {
      const nextSeed = createQuestionAttemptSeed(dungeonRun.seed);
      setQuestionAttemptSeed(nextSeed);
      setRunQuestionAssignments(allocateDungeonRunQuestions(dungeonMap, nextSeed, floorId, unit3ResolvedAtStart(u3FlagsRef.current)));
    }
    restartTestDungeon(true);
  };

  const returnAfterDefeat = () => {
    if (dungeonExitProcessingRef.current) return;
    dungeonExitProcessingRef.current = true;
    setRunActionBusy(true);
    restartTestDungeon(true);
    onDungeonAbandoned("defeat");
    onNavigate("baseCamp");
  };

  const openExitConfirm = () => {
    if (exitConfirmOpen || failureState !== "none" || dungeonExitProcessingRef.current) return;
    interactionLockRef.current = true;
    setInteractionLocked(true);
    setExitConfirmOpen(true);
  };

  const closeExitConfirm = () => {
    if (dungeonExitProcessingRef.current) return;
    setExitConfirmOpen(false);
    interactionLockRef.current = false;
    setInteractionLocked(false);
  };

  const abandonDungeon = () => {
    if (dungeonExitProcessingRef.current) return;
    dungeonExitProcessingRef.current = true;
    setRunActionBusy(true);
    onCollectionRunReset();
    restartTestDungeon(false);
    onDungeonAbandoned("voluntary");
    onNavigate("baseCamp");
  };

  const currentResolutionOutcome = resolution
    ? resolutionOutcome(resolution)
    : null;
  const resultTitle =
    currentResolutionOutcome === "perfectVictory"
      ? activeCombatKind === "elite"
        ? "정예 몬스터를 쓰러뜨렸다!"
        : "완벽한 승리"
      : activeCombatKind === "elite"
        ? "정예 몬스터가 도망쳤다."
        : "몬스터가 도망쳤다.";
  const dialogueMode = dialogueModeForPhase(phase);
  const availableConnections = labelDungeonNavigationRoutes({
    currentRoom: getDungeonRoom(currentRoomId),
    routes: getConnectionsForRoom(currentRoomId),
    getRoom: getDungeonRoom,
  }).sort(
    (left, right) =>
      DIRECTION_ORDER.indexOf(left.direction) -
      DIRECTION_ORDER.indexOf(right.direction),
  );
  /** the "어느 길로 이동할까?" panel is shown (also gates the minimap's tap-to-move) */
  const movementPanelVisible = !floorIntroVisible && !floor1EntryStoryVisible && !floor1FinalStoryVisible && !floor2EntryStoryVisible && !floor2FinalStoryVisible && floor2ClueStoryIndex === null && !floor3EntryStoryVisible && !floor3FinalStoryVisible && !floor4EntryStoryVisible && !floor4FinalStoryVisible && !floor5EntryStoryVisible && !floor5FinalStoryVisible && !floor6EntryStoryVisible && !floor7EntryStoryVisible && !floor8EntryStoryVisible && !floor10EntryStoryVisible && floor6ClueStoryIndex === null && floor7ClueStoryIndex === null && floor8ClueStoryIndex === null && floor9ClueStoryIndex === null && floor10BossPhase === "idle" && u3Story === null && (dungeonMode === "exploration" || dungeonMode === "moving");
  const movementChoicesOpen = movementPanelVisible && finalGateDialogueStep === null && failureState === "none" && !exitConfirmOpen && objectiveEvent === null && !activeCombatRoomId;
  const animationInProgress = [
    "playerAttack",
    "enemyTurn",
    "finishingAttack",
    "victory",
    "enemyEscaped",
  ].includes(phase);
  const buttonsLocked = animationInProgress || interactionLocked;
  const exitButtonState = resolveDungeonExitButtonState({
    failureState,
    isScreenTransitioning: runActionBusy && !exitConfirmOpen,
    isFloorClearTransitioning: false,
    exitConfirmOpen,
    isCameraMoving: dungeonMode === "moving",
    isEnemyAttackAnimating: animationInProgress,
    isAtomicResultProcessing:
      eventResultProcessingRef.current || roomEventProcessingRef.current,
  });
  const currentRoom = getDungeonRoom(currentRoomId);
  const currentRoomProgress = roomProgress[currentRoomId];
  const treasureVisible = currentRoom.type === "treasure";
  const trapIntroVisible =
    activeRoomEvent?.kind === "trap" &&
    (activeRoomEvent.phase === "trapIntroReveal" ||
      activeRoomEvent.phase === "trapIntroChallenge");
  const roomEventImage =
    treasureVisible
      ? currentRoomProgress?.eventResult === "treasureOpened"
        ? treasureOpenUrl
        : treasureClosedUrl
      : activeRoomEvent?.kind === "trap" &&
          activeRoomEvent.phase !== "trapIntroFloor"
        ? activeRoomEvent.phase === "result"
          ? activeRoomEvent.isCorrect
            ? null
            : trapTriggeredUrl
          : trapIdleUrl
        : null;
  const playerStatusBar = <PlayerStatusBar {...playerState} />;
  const combatStatusBar = (
    <PlayerStatusBar
      {...playerState}
      questionLabel={`${Math.min(questionIndex + 1, combatQuestionCount)} / ${combatQuestionCount}`}
    />
  );

  return (
    <main
      className={`game-screen dungeon-screen ${criticalEffect ? "is-critical-impact" : ""} ${
        failureState !== "none" || exitConfirmOpen ? "has-blocking-modal" : ""
      }`}
    >
      <div
        ref={sceneContainerRef}
        className="dungeon-scene"
        aria-label="고정 테스트 던전"
      />
      {gridAttackVfx && <GridAttackVfx key={gridAttackVfx.key} spec={gridAttackVfx.spec} />}
      {attackVfxVisible && <div className={attackVfxVisible === "water-thunderbolt" ? "weapon-water-vfx" : attackVfxVisible === "ink-brush-attack" ? "weapon-ink-brush-vfx" : attackVfxVisible === "powerful-impact" ? "weapon-powerful-impact-vfx" : attackVfxVisible === UIBYEONG_HWANDO_SLASH_VFX.id ? "weapon-hwando-slash-vfx" : attackVfxVisible === INDEPENDENCE_RIFLE_HIT_VFX.id ? "weapon-hwando-slash-vfx weapon-rifle-hit-vfx" : "wooden-wand-fire-vfx"} style={{ backgroundImage: `url(${import.meta.env.BASE_URL}assets/combat/vfx/${attackVfxVisible === "water-thunderbolt" ? "water-blade-slash.png" : attackVfxVisible === "ink-brush-attack" ? "ink-brush-attack.png" : attackVfxVisible === "powerful-impact" ? "powerful-impact.png" : attackVfxVisible === UIBYEONG_HWANDO_SLASH_VFX.id ? UIBYEONG_HWANDO_SLASH_VFX.assetFile : attackVfxVisible === INDEPENDENCE_RIFLE_HIT_VFX.id ? INDEPENDENCE_RIFLE_HIT_VFX.assetFile : "fire-attack.png"})` }} aria-hidden="true" />}
      {floorIntroVisible && environmentReady && <DungeonFloorIntro floorId={floorId} />}
      {!environmentReady && <div className="screen-loading dungeon-environment-loading" role="status">던전으로 들어가는 중입니다.</div>}
      {exitButtonState.visible && floorId !== "floor-10" && (
        <DungeonExitButton
          disabled={exitButtonState.disabled}
          onClick={openExitConfirm}
        />
      )}
      {minimapVisible && (
        <DungeonMinimap
          map={dungeonMap}
          currentRoomId={currentRoomId}
          roomProgress={roomProgress}
          markers={unit3Floor?.minimapMarkers && floorQuestStarted ? unit3Floor.minimapMarkers(dungeonMap, u3FlagsRef.current, roomProgress) : undefined}
          fullExploration={Boolean(unit3Floor)}
          visitedRoomIds={visitedRoomIds}
          // Final release hotfix: tap / click a room joined to the current one to go there — the same move as the
          // direction buttons (their checks and lock), only while those buttons could be used
          selectableRoomIds={movementChoicesOpen && dungeonMode === "exploration" ? availableConnections.map((route) => route.targetRoomId) : []}
          onSelectRoom={(roomId) => {
            const route = availableConnections.find((candidate) => candidate.targetRoomId === roomId);
            if (route) moveToConnectedRoom(route);
          }}
        />
      )}
      {minimapVisible && unit3Floor?.investigationPlaces && floorQuestStarted && u3Flag(unit3Floor.flags.startEvent) && (
        // Phase 4 (Floor 3): 조사 현황 — the three dead-end story rooms by place name.
        <div className="u3-investigation-status" role="status" aria-label={unit3Floor.investigationTitle ?? "조사 현황"} data-testid="u3-investigation-status">
          <strong>{unit3Floor.investigationTitle ?? "조사 현황"}</strong>
          <ul>{unit3Floor.investigationPlaces.map((place, index) => {
            const done = u3Flag(unit3Floor.storyFlags[index]);
            return <li key={place} className={done ? "is-done" : ""} data-done={done ? "1" : "0"}><span aria-hidden="true">{done ? "✔" : "·"}</span>{place}</li>;
          })}</ul>
        </div>
      )}
      <div className={`combat-damage-flash ${damageFlash ? "is-active" : ""}`} />
      <div
        className={`combat-critical-accent ${criticalEffect ? "is-active" : ""}`}
        aria-hidden="true"
      />
      {dungeonMode === "combat" && enemyStunned && (
        <div
          className="monster-stun-indicator"
          role="status"
          aria-label={`${activeMonsterName()} 기절`}
        >
          <span aria-hidden="true">★ ✦ ★</span>
          <strong>기절</strong>
        </div>
      )}
      {dungeonMode === "combat" && floatingText && (
        <strong className={`combat-floating-text ${
          floatingText.startsWith("+")
            ? "is-heal"
            : `is-${floatingText.toLowerCase()}`
        }`}>
          {floatingText}
        </strong>
      )}

      {roomEventImage && (
        <div
          className="dungeon-room-event-image"
          aria-hidden="true"
          style={{
            transform: `translateY(${DUNGEON_EVENT_VISUAL_PLACEMENT.overlayTranslateYPercent}%)`,
          }}
        >
          <img
            src={roomEventImage}
            alt=""
            className={`${activeRoomEvent?.kind === "trap" ? "is-trap" : "is-treasure"} ${
              trapIntroVisible ? "is-revealing" : ""
            }`}
          />
        </div>
      )}

      {activeRoomEvent &&
        (activeRoomEvent.phase === "treasurePrompt" ||
          activeRoomEvent.phase.startsWith("trapIntro")) && (
          <CombatDialoguePanel
            mode="message"
            busy={eventInteractionLockRef.current}
            statusBar={playerStatusBar}
          >
            <div className="combat-message-layout">
              <p className="combat-message" role="status">
                {activeRoomEvent.message}
              </p>
              <button
                type="button"
                className="combat-message-next"
                onClick={
                  activeRoomEvent.phase === "treasurePrompt"
                    ? investigateTreasure
                    : advanceTrapIntroduction
                }
              >
                {activeRoomEvent.phase === "treasurePrompt" ? "조사하기" : "다음"}
              </button>
            </div>
          </CombatDialoguePanel>
        )}

      {activeRoomEvent &&
        (activeRoomEvent.phase === "question" ||
          activeRoomEvent.phase === "review") && (
          <section
            className="dungeon-room-event-panel is-question"
            aria-label={activeRoomEvent.kind === "treasure" ? "보물상자 문제" : "함정 문제"}
          >
            <QuestionScreen
              key={`${activeRoomEvent.roomId}-${activeRoomEvent.kind}`}
              embedded
              eyebrow={activeRoomEvent.kind === "treasure" ? "TREASURE QUESTION" : "TRAP QUESTION"}
              questions={activeQuestions}
              instanceSeed={`${questionAttemptSeed}::${activeRoomEvent.roomId}`}
              onNavigate={onNavigate}
              onReviewChange={(result) => {
                if (!pendingRoomEventResultRef.current && result.isCorrect) { runCorrectCountRef.current += 1; runCorrectIdsRef.current.add(result.questionId); onQuestionCorrect?.(result.questionId); }
                pendingRoomEventResultRef.current = result;
                const current = activeRoomEventRef.current;
                if (current) {
                  updateActiveRoomEvent({ ...current, phase: "review" });
                }
              }}
              onResult={(result) => {
                pendingRoomEventResultRef.current = result;
              }}
              onComplete={finishRoomEventAfterReview}
            />
          </section>
        )}

      {activeRoomEvent?.phase === "result" && (
        <CombatDialoguePanel mode="result" busy={false} statusBar={playerStatusBar}>
          <div className="combat-message-layout" role="status">
            <p className="eyebrow">
              {activeRoomEvent.kind === "treasure" ? "TREASURE RESULT" : "TRAP RESULT"}
            </p>
            <p className="combat-message">{activeRoomEvent.message}</p>
            {activeRoomEvent.kind === "treasure" && activeRoomEvent.isCorrect && (
              <p>보물을 획득했다!</p>
            )}
            <button
              type="button"
              className="combat-message-next"
              onClick={continueAfterRoomEvent}
            >
              다음
            </button>
          </div>
        </CombatDialoguePanel>
      )}

      {dungeonMode === "combat" && <section className="dungeon-overlay">
        <header className="combat-hud">
          <div className="monster-status-hud">
            <p className="eyebrow">
              {activeCombatKind === "elite" ? "ELITE COMBAT" : "NORMAL COMBAT"}
            </p>
            <h1>{activeMonsterName()}</h1>
            <small>
              {enemyStunned
                ? "기절"
                : phase === "enemyEscaped"
                ? "도주 중"
                : phase === "victory" || phase === "result"
                  ? "전투 종료"
                  : activeCombatKind === "elite"
                    ? "정예 몬스터"
                    : "일반 몬스터"}
            </small>
          </div>
        </header>
      </section>}

      {dungeonMode === "combat" && <CombatDialoguePanel
        mode={dialogueMode}
        busy={buttonsLocked}
        statusBar={combatStatusBar}
      >
        {(dialogueMode === "message" || dialogueMode === "command") && (
          <div className="combat-message-layout">
            <p className="combat-message" role="status">{combatMessage}</p>
            {phase === "playerCommand" && (
              <>
                <div className="combat-command-buttons">
                  <button type="button" onClick={openQuestion}>공격하기</button>
                  <button
                    type="button"
                    onClick={openItemSelect}
                    disabled={
                      mustAttackNextTurn ||
                      playerHp >= maxHp ||
                      (smallPotionQuantity <= 0 &&
                        mediumPotionQuantity <= 0)
                    }
                    title={
                      mustAttackNextTurn
                        ? "이번 턴에는 공격해야 합니다."
                        : playerHp >= maxHp
                          ? "HP가 가득 차 있습니다."
                          : undefined
                    }
                  >
                    아이템
                    {mustAttackNextTurn && (
                      <small>이번 턴에는 공격해야 합니다.</small>
                    )}
                  </button>
                </div>
                {import.meta.env.DEV && (
                  <div className="developer-combat-controls">
                    <button
                      type="button"
                      aria-pressed={forceCriticalNextAttack}
                      onClick={() => {
                        const next = !forceCriticalNextAttackRef.current;
                        forceCriticalNextAttackRef.current = next;
                        setForceCriticalNextAttack(next);
                      }}
                    >
                      {forceCriticalNextAttack
                        ? "다음 정답 크리티컬 강제: ON"
                        : "다음 정답 크리티컬 강제"}
                    </button>
                    <small>개발 빌드에서만 표시됩니다.</small>
                  </div>
                )}
              </>
            )}
            {phase === "itemSelect" && (
              <div className="combat-item-panel" aria-label="아이템 선택">
                {(
                  [
                    ["smallPotion", smallPotionQuantity],
                    ["mediumPotion", mediumPotionQuantity],
                  ] as const
                ).map(([kind, quantity]) => (
                  <button
                    key={kind}
                    type="button"
                    disabled={quantity <= 0 || playerHp >= maxHp}
                    onClick={() => selectPotion(kind)}
                  >
                    <ItemIcon item={getItemDefinition(kind === "smallPotion" ? "potion-small" : "potion-medium")!} />
                    <strong>{potionName(kind)}</strong>
                    <span>HP +{getPotionHealAmount(kind)}</span>
                    <small>보유 {quantity}개</small>
                  </button>
                ))}
                <button type="button" onClick={cancelItemSelect}>뒤로</button>
              </div>
            )}
            {phase === "awaitItemUse" && selectedPotion && (
              <div className="combat-item-confirm">
                <p>
                  {potionName(selectedPotion)} · HP +
                  {getPotionHealAmount(selectedPotion)} · 보유{" "}
                  {potionQuantity(selectedPotion)}개
                </p>
                <div>
                  <button type="button" onClick={confirmPotionUse}>사용</button>
                  <button type="button" onClick={cancelItemSelect}>취소</button>
                </div>
              </div>
            )}
            {[
              "itemUse",
              "awaitHealResult",
              "awaitPlayerAttack",
              "awaitAttackResult",
              "awaitCriticalResult",
              "awaitStunSkip",
              "awaitEnemyTurn",
              "awaitDamageResult",
              "awaitStagger",
              "awaitEscape",
            ].includes(phase) && (
              <button
                type="button"
                className="combat-message-next"
                disabled={buttonsLocked}
                onClick={() => void advanceCombatMessage()}
              >
                다음
              </button>
            )}
          </div>
        )}

        {(phase === "question" || phase === "review") && (
          <QuestionScreen
            key={`${activeCombatRoomId ?? "none"}-${questionIndex}`}
            embedded
            eyebrow={`QUESTION ${questionIndex + 1}`}
            questions={[activeQuestions[questionIndex]]}
            instanceSeed={`${questionAttemptSeed}::${activeCombatRoomId}::${questionIndex}`}
            onNavigate={onNavigate}
            onReviewChange={(result) => {
              if (!pendingResultRef.current) {
                if (result.isCorrect) { runCorrectCountRef.current += 1; runCorrectIdsRef.current.add(result.questionId); onQuestionCorrect?.(result.questionId); }
                pendingResultRef.current = result;
                setPhase("review");
              }
            }}
            onResult={(result) => {
              if (!pendingResultRef.current) {
                pendingResultRef.current = result;
              }
            }}
            onComplete={completeQuestionReview}
          />
        )}

        {phase === "result" && resolution && (
          <div className="combat-result-card" aria-labelledby="combat-result-title">
            <p className="eyebrow">
              {activeCombatKind === "elite"
                ? "ELITE COMBAT RESULT"
                : "COMBAT RESULT"}
            </p>
            <h2 id="combat-result-title">{resultTitle}</h2>
            <dl>
              <div><dt>정답 수</dt><dd>{resolution.correctAnswerCount} / {combatQuestionCount}</dd></div>
              <div><dt>획득 Gold</dt><dd>{goldDrop} Gold</dd></div>
            </dl>
            <div className="button-group">
              <button
                type="button"
                onClick={() => continueExplorationAfterResult()}
              >
                이동 계속하기
              </button>
            </div>
          </div>
        )}
      </CombatDialoguePanel>}

      {floorId === "floor-10" && floor10BossPhase === "combat" && (
        <BossCombatScreen
          seed={bossQuizAttemptSeed}
          playerState={playerState}
          onNavigate={onNavigate}
          onPlayerAttack={playDungeon10PlayerAttack}
          onBossAttack={() => playDungeon10BossAttack(DUNGEON10_DODGE_FAILURE_DAMAGE)}
          onWrongAnswerBossAttack={() => playDungeon10BossAttack(DUNGEON10_WRONG_ANSWER_DAMAGE)}
          onHeal={healDungeon10Player}
          inventoryState={inventoryState}
          setInventoryState={setInventoryState}
          onInventoryChanged={onInventoryChanged}
          onGameOver={() => {
            stopBgm("boss-battle");
            enterDefeatedState();
          }}
          onComplete={() => {
            onDungeon10EndingStarted();
            setFloor10BossPhase("ending");
          }}
        />
      )}

      {floorId === "floor-10" && floor10BossPhase === "ending" && (
        <Dungeon10FinalSequence
          playerName={playerState.name || DEFAULT_PLAYER_NAME}
          onComplete={onDungeon10EndingComplete}
        />
      )}

      {movementPanelVisible && (
        <section className="dungeon-movement-panel" aria-label="던전 이동 선택">
          {floorId !== "floor-10" && <p className="eyebrow">DUNGEON EXPLORATION</p>}
          {finalGateDialogueStep === null ? (
            <>
              {floorId !== "floor-10" && <p className="dungeon-movement-message" role="status">
                {explorationMessage}
              </p>}
              {floorId !== "floor-10" && <h2>어느 길로 이동할까?</h2>}
              {/* Final release hotfix: a direction pad — forward on top, left / right at the sides, back at the bottom
                  (relative to the way the camera faces in every room); a missing direction leaves its cell empty */}
              <div className="dungeon-direction-buttons is-dpad">
                {availableConnections.map((route) => (
                  <button
                    key={route.connection.id}
                    type="button"
                    className={`dungeon-direction-button is-${route.direction}`}
                    data-direction={route.direction}
                    disabled={dungeonMode === "moving"}
                    aria-label={`${DIRECTION_LABELS[route.direction]}: ${route.targetRoomId}`}
                    onClick={() => moveToConnectedRoom(route)}
                  >
                    {DIRECTION_LABELS[route.direction]}
                  </button>
                ))}
              </div>
              {import.meta.env.DEV && floorId !== "floor-10" && (
                <small className="dungeon-debug">
                  current: {currentRoomId} · previous: {previousRoomId ?? "none"} ·
                  mode: {dungeonMode} · completed:{" "}
                  {Object.values(roomProgress)
                    .filter((progress) => progress.eventCompleted)
                    .map((progress) => progress.roomId)
                    .join(", ") || "none"}
                </small>
              )}
            </>
          ) : (
            <>
              <p className="dungeon-movement-message" role="status">
                {finalGateDialogueStep === 0
                  ? "아직 살펴보지 않은 곳이 있다."
                  : "모두 살펴봐야 들어갈 수 있을 것 같다."}
                {finalGateDialogueStep === 1 && unit3Floor?.investigationPlaces && (() => {
                  const remaining = unit3Floor.investigationPlaces.filter((_, index) => !u3Flag(unit3Floor.storyFlags[index]));
                  return remaining.length > 0 ? <span className="u3-gate-remaining"> (남은 곳: {remaining.join(", ")})</span> : null;
                })()}
              </p>
              <button
                type="button"
                className="dungeon-reset-button"
                onClick={() =>
                  setFinalGateDialogueStep((current) =>
                    current === 0 ? 1 : null,
                  )
                }
              >
                {finalGateDialogueStep === 0 ? "다음" : "확인"}
              </button>
            </>
          )}
          {floorId !== "floor-10" && <footer className="dungeon-movement-status">
            {playerStatusBar}
          </footer>}
        </section>
      )}
      {exitConfirmOpen && failureState === "none" && (
        <DungeonExitConfirmDialog
          busy={runActionBusy}
          onCancel={closeExitConfirm}
          onConfirm={abandonDungeon}
        />
      )}
      {failureState === "playerDefeated" && (
        <PlayerDefeatedOverlay
          busy={runActionBusy}
          onRetry={retryAfterDefeat}
          onReturnToBaseCamp={returnAfterDefeat}
        />
      )}
      {objectiveEvent === "first" && floorId === "floor-3" && <TornClothEvent imageUrl={tornClothFoundUrl} onComplete={() => {
        playerHpRef.current = maxHp;
        setPlayerHp(maxHp);
        setInventoryState((current) => changeItemQuantity(current, "quest-torn-cloth", 1));
        onObjectiveAcquired(runCorrectCountRef.current);
        onInventoryChanged();
        onNavigate("baseCamp");
      }} />}
      {floor5EntryStoryVisible && floorId === "floor-5" && <div className="dungeon-story-overlay">
        <StoryPlayer
          sequence={DUNGEON5_ENTRY_STORY}
          playerName={playerState.name || DEFAULT_PLAYER_NAME}
          playerStatus={playerState}
          presentationMode="baseCampOverlay"
          onNavigate={onNavigate}
          onComplete={() => {
            const next = completeRoomEvent(roomProgressRef.current, dungeonMap.startRoomId);
            roomProgressRef.current = next;
            setRoomProgress(next);
            onStoryEventSeen("floor-5:start-story");
            setFloor5EntryStoryVisible(false);
            setDungeonMode("exploration");
          }}
        />
      </div>}
      {floor1EntryStoryVisible && floorId === "floor-1" && <div className="dungeon-story-overlay">
        <StoryPlayer sequence={DUNGEON1_ENTRY_STORY} playerName={playerState.name || DEFAULT_PLAYER_NAME} playerStatus={playerState} presentationMode="baseCampOverlay" onNavigate={onNavigate} onComplete={() => {
          const next = completeRoomEvent(roomProgressRef.current, dungeonMap.startRoomId); roomProgressRef.current = next; setRoomProgress(next); onStoryEventSeen("floor-1:start-story"); setFloor1EntryStoryVisible(false); setDungeonMode("exploration");
        }} />
      </div>}
      {floor1FinalStoryVisible && floorId === "floor-1" && <div className="dungeon-story-overlay">
        <StoryPlayer sequence={DUNGEON1_FINAL_STORY} playerName={playerState.name || DEFAULT_PLAYER_NAME} playerStatus={playerState} presentationMode="baseCampOverlay" onNavigate={onNavigate} onComplete={() => {
          setFloor1FinalStoryVisible(false); onStoryEventSeen("floor-1"); onFloorCleared(); onNavigate("baseCamp");
        }} />
      </div>}
      {floor2EntryStoryVisible && floorId === "floor-2" && <div className="dungeon-story-overlay">
        <StoryPlayer sequence={DUNGEON2_ENTRY_STORY} playerName={playerState.name || DEFAULT_PLAYER_NAME} playerStatus={playerState} presentationMode="baseCampOverlay" onNavigate={onNavigate} onComplete={() => {
          const next = completeRoomEvent(roomProgressRef.current, dungeonMap.startRoomId); roomProgressRef.current = next; setRoomProgress(next); setFloor2EntryStoryVisible(false); setDungeonMode("exploration");
        }} />
      </div>}
      {floor2ClueStoryIndex !== null && floorId === "floor-2" && <div className="dungeon-story-overlay">
        <StoryPlayer sequence={DUNGEON2_CLUE_STORIES[floor2ClueStoryIndex]!} playerName={playerState.name || DEFAULT_PLAYER_NAME} playerStatus={playerState} presentationMode="baseCampOverlay" onNavigate={onNavigate} onComplete={() => {
          const roomId = selectDungeon2StoryRoomIds(dungeonMap)[floor2ClueStoryIndex];
          if (roomId) { const next = completeRoomEvent(roomProgressRef.current, roomId); roomProgressRef.current = next; setRoomProgress(next); }
          setFloor2ClueStoryIndex(null); setDungeonMode("exploration");
        }} />
      </div>}
      {floor2FinalStoryVisible && floorId === "floor-2" && <div className="dungeon-story-overlay">
        <StoryPlayer sequence={DUNGEON2_FINAL_STORY} playerName={playerState.name || DEFAULT_PLAYER_NAME} playerStatus={playerState} presentationMode="baseCampOverlay" onNavigate={onNavigate} onComplete={() => {
          playerHpRef.current = maxHp; setPlayerHp(maxHp); setFloor2FinalStoryVisible(false); onStoryEventSeen("floor-2:chapter2-final"); onObjectiveAcquired(runCorrectCountRef.current); onFloorCleared(); onNavigate("baseCamp");
        }} />
      </div>}
      {floor3EntryStoryVisible && floorId === "floor-3" && <div className="dungeon-story-overlay">
        <StoryPlayer sequence={DUNGEON3_ENTRY_STORY} playerName={playerState.name || DEFAULT_PLAYER_NAME} playerStatus={playerState} presentationMode="baseCampOverlay" onNavigate={onNavigate} onComplete={() => {
          const next = completeRoomEvent(roomProgressRef.current, dungeonMap.startRoomId); roomProgressRef.current = next; setRoomProgress(next); setFloor3EntryStoryVisible(false); setDungeonMode("exploration");
        }} />
      </div>}
      {floor3FinalStoryVisible && floorId === "floor-3" && <div className="dungeon-story-overlay">
        <StoryPlayer sequence={DUNGEON3_FINAL_STORY} playerName={playerState.name || DEFAULT_PLAYER_NAME} playerStatus={playerState} presentationMode="baseCampOverlay" onNavigate={onNavigate} onComplete={() => {
          playerHpRef.current = maxHp; setPlayerHp(maxHp); setFloor3FinalStoryVisible(false); onStoryEventSeen("floor-3:chapter2-final"); onObjectiveAcquired(runCorrectCountRef.current); onFloorCleared(); onNavigate("baseCamp");
        }} />
      </div>}
      {floor4EntryStoryVisible && floorId === "floor-4" && <div className="dungeon-story-overlay">
        <StoryPlayer sequence={DUNGEON4_ENTRY_STORY} playerName={playerState.name || DEFAULT_PLAYER_NAME} playerStatus={playerState} presentationMode="baseCampOverlay" onNavigate={onNavigate} onComplete={() => {
          const next = completeRoomEvent(roomProgressRef.current, dungeonMap.startRoomId); roomProgressRef.current = next; setRoomProgress(next); setFloor4EntryStoryVisible(false); setDungeonMode("exploration");
        }} />
      </div>}
      {floor4FinalStoryVisible && floorId === "floor-4" && <div className="dungeon-story-overlay">
        <StoryPlayer sequence={DUNGEON4_FINAL_STORY} playerName={playerState.name || DEFAULT_PLAYER_NAME} playerStatus={playerState} presentationMode="baseCampOverlay" onNavigate={onNavigate} onComplete={() => {
          playerHpRef.current = maxHp; setPlayerHp(maxHp); setFloor4FinalStoryVisible(false); onStoryEventSeen("floor-4:chapter2-final"); onObjectiveAcquired(runCorrectCountRef.current); onFloorCleared(); onNavigate("baseCamp");
        }} />
      </div>}
      {floor5FinalStoryVisible && floorId === "floor-5" && <div className="dungeon-story-overlay">
        <StoryPlayer sequence={DUNGEON5_FINAL_STORY} playerName={playerState.name || DEFAULT_PLAYER_NAME} playerStatus={playerState} presentationMode="baseCampOverlay" onNavigate={onNavigate} onComplete={() => {
          playerHpRef.current = maxHp; setPlayerHp(maxHp); setFloor5FinalStoryVisible(false); onStoryEventSeen("floor-5:chapter2-final"); onObjectiveAcquired(runCorrectCountRef.current); onFloorCleared(); onNavigate("baseCamp");
        }} />
      </div>}
      {floor6EntryStoryVisible && floorId === "floor-6" && <div className="dungeon-story-overlay">
        <StoryPlayer sequence={DUNGEON6_ENTRY_STORY} playerName={playerState.name || DEFAULT_PLAYER_NAME} playerStatus={playerState}
          presentationMode="baseCampOverlay" onNavigate={onNavigate} onComplete={() => {
            const next = completeRoomEvent(roomProgressRef.current, dungeonMap.startRoomId);
            roomProgressRef.current = next; setRoomProgress(next); setFloor6EntryStoryVisible(false); setDungeonMode("exploration");
          }} />
      </div>}
      {floor7EntryStoryVisible && floorId === "floor-7" && <div className="dungeon-story-overlay">
        <StoryPlayer sequence={DUNGEON7_ENTRY_STORY} playerName={playerState.name || DEFAULT_PLAYER_NAME} playerStatus={playerState}
          presentationMode="baseCampOverlay" onNavigate={onNavigate} onComplete={() => {
            const next = completeRoomEvent(roomProgressRef.current, dungeonMap.startRoomId);
            roomProgressRef.current = next; setRoomProgress(next); setFloor7EntryStoryVisible(false); setDungeonMode("exploration");
          }} />
      </div>}
      {floor8EntryStoryVisible && floorId === "floor-8" && <div className="dungeon-story-overlay">
        <StoryPlayer sequence={DUNGEON8_ENTRY_STORY} playerName={playerState.name || DEFAULT_PLAYER_NAME} playerStatus={playerState}
          presentationMode="baseCampOverlay" onNavigate={onNavigate} onComplete={() => {
            const next = completeRoomEvent(roomProgressRef.current, dungeonMap.startRoomId);
            roomProgressRef.current = next; setRoomProgress(next); setFloor8EntryStoryVisible(false); setDungeonMode("exploration");
          }} />
      </div>}
      {floor10EntryStoryVisible && floorId === "floor-10" && <div className="dungeon-story-overlay">
        <StoryPlayer sequence={DUNGEON10_ENTRY_STORY} playerName={playerState.name || DEFAULT_PLAYER_NAME} playerStatus={playerState}
          presentationMode="baseCampOverlay" onNavigate={onNavigate} onComplete={() => {
            if (!roomProgressRef.current[dungeonMap.startRoomId]?.eventCompleted) {
              const next = completeRoomEvent(roomProgressRef.current, dungeonMap.startRoomId);
              roomProgressRef.current = next; setRoomProgress(next);
            }
            setFloor10EntryStoryVisible(false);
            setDungeonMode("exploration");
          }} />
      </div>}
      {floor6ClueStoryIndex !== null && floorId === "floor-6" && <div className="dungeon-story-overlay dungeon6-clue-story-overlay">
        <StoryPlayer sequence={DUNGEON6_CLUE_STORIES[floor6ClueStoryIndex]!} playerName={playerState.name || DEFAULT_PLAYER_NAME} playerStatus={playerState}
          presentationMode="baseCampOverlay" onNavigate={onNavigate} onComplete={() => {
            const clueRoomIds = selectDungeon6StoryRoomIds(dungeonMap);
            const clueRooms = clueRoomIds.map((id) => dungeonMap.rooms.find((room) => room.id === id)).filter((room): room is DungeonRoomNode => Boolean(room));
            const roomId = clueRooms[floor6ClueStoryIndex]?.id;
            if (roomId) { const next = completeRoomEvent(roomProgressRef.current, roomId); roomProgressRef.current = next; setRoomProgress(next); }
            setFloor6ClueStoryIndex(null); setDungeonMode("exploration");
          }} />
      </div>}
      {floor7ClueStoryIndex !== null && floorId === "floor-7" && <div className="dungeon-story-overlay dungeon7-clue-story-overlay">
        <StoryPlayer sequence={DUNGEON7_CLUE_STORIES[floor7ClueStoryIndex]!} playerName={playerState.name || DEFAULT_PLAYER_NAME} playerStatus={playerState}
          presentationMode="baseCampOverlay" onNavigate={onNavigate} onComplete={() => {
            const clueRoomIds = selectDungeon7StoryRoomIds(dungeonMap);
            const clueRooms = clueRoomIds.map((id) => dungeonMap.rooms.find((room) => room.id === id)).filter((room): room is DungeonRoomNode => Boolean(room));
            const roomId = clueRooms[floor7ClueStoryIndex]?.id;
            if (roomId) { const next = completeRoomEvent(roomProgressRef.current, roomId); roomProgressRef.current = next; setRoomProgress(next); }
            setFloor7ClueStoryIndex(null); setDungeonMode("exploration");
          }} />
      </div>}
      {floor8ClueStoryIndex !== null && floorId === "floor-8" && <div className="dungeon-story-overlay dungeon7-clue-story-overlay">
        <StoryPlayer sequence={DUNGEON8_CLUE_STORIES[floor8ClueStoryIndex]!} playerName={playerState.name || DEFAULT_PLAYER_NAME} playerStatus={playerState}
          presentationMode="baseCampOverlay" onNavigate={onNavigate} onComplete={() => {
            const roomId = selectDungeon8StoryRoomIds(dungeonMap)[floor8ClueStoryIndex];
            if (roomId) { const next = completeRoomEvent(roomProgressRef.current, roomId); roomProgressRef.current = next; setRoomProgress(next); }
            setFloor8ClueStoryIndex(null); setDungeonMode("exploration");
          }} />
      </div>}
      {floor9ClueStoryIndex !== null && floorId === "floor-9" && <div className="dungeon-story-overlay dungeon7-clue-story-overlay">
        <StoryPlayer sequence={DUNGEON9_CLUE_STORIES[floor9ClueStoryIndex]!} playerName={playerState.name || DEFAULT_PLAYER_NAME} playerStatus={playerState}
          presentationMode="baseCampOverlay" onNavigate={onNavigate} onComplete={() => {
            const clueRoomIds = selectDungeon9StoryRoomIds(dungeonMap);
            const clueRooms = clueRoomIds.map((id) => dungeonMap.rooms.find((room) => room.id === id)).filter((room): room is DungeonRoomNode => Boolean(room));
            const roomId = clueRooms[floor9ClueStoryIndex]?.id;
            if (roomId) { const next = completeRoomEvent(roomProgressRef.current, roomId); roomProgressRef.current = next; setRoomProgress(next); }
            setFloor9ClueStoryIndex(null); setDungeonMode("exploration");
          }} />
      </div>}
      {objectiveEvent === "first" && floorId === "floor-6" && <div className="dungeon-story-overlay">
        <StoryPlayer sequence={DUNGEON6_FINAL_STORY} playerName={playerState.name || DEFAULT_PLAYER_NAME} playerStatus={playerState}
          presentationMode="baseCampOverlay" onNavigate={onNavigate} onComplete={() => {
            playerHpRef.current = maxHp; setPlayerHp(maxHp); onStoryEventSeen("floor-6:balhae-spirits-restored");
            onObjectiveAcquired(runCorrectCountRef.current); setObjectiveEvent(null); onFloorCleared(); onNavigate("baseCamp");
          }} />
      </div>}
      {objectiveEvent === "first" && floorId === "floor-7" && <div className="dungeon-story-overlay">
        <StoryPlayer sequence={DUNGEON7_FINAL_STORY} playerName={playerState.name || DEFAULT_PLAYER_NAME} playerStatus={playerState}
          presentationMode="baseCampOverlay" onNavigate={onNavigate} onComplete={() => {
            setObjectiveEvent(null); setFloor7RescueStoryVisible(true);
          }} />
      </div>}
      {floor7RescueStoryVisible && floorId === "floor-7" && <Dungeon7RescueStory playerName={playerState.name || DEFAULT_PLAYER_NAME} onComplete={() => {
        playerHpRef.current = maxHp; setPlayerHp(maxHp); onStoryEventSeen("floor-7:deneb-rescued");
        onObjectiveAcquired(runCorrectCountRef.current); setFloor7RescueStoryVisible(false); onFloorCleared(); onNavigate("baseCamp");
      }} />}
      {objectiveEvent === "first" && floorId === "floor-8" && <div className="dungeon-story-overlay">
        <StoryPlayer sequence={DUNGEON8_FINAL_STORY} playerName={playerState.name || DEFAULT_PLAYER_NAME} playerStatus={playerState}
          presentationMode="baseCampOverlay" onNavigate={onNavigate}
          onCheckpointReached={(_storyId, checkpointId) => {
            if (checkpointId === "start-sacrifice-theme") {
              playBgm("sacrifice", undefined, { loop: true, volume: 0.42 });
            }
          }}
          onComplete={() => {
            playerHpRef.current = maxHp; setPlayerHp(maxHp); onStoryEventSeen("floor-8:gongmin-returned-to-history");
            onObjectiveAcquired(runCorrectCountRef.current); setObjectiveEvent(null); onFloorCleared(); onNavigate("baseCamp");
          }} />
      </div>}
      {objectiveEvent === "first" && floorId === "floor-9" && <div className="dungeon-story-overlay">
        <Dungeon9ScriptedEncounter playerName={playerState.name || DEFAULT_PLAYER_NAME} playerState={playerState}
          prepareMonster={prepareDungeon9ScriptedMonster}
          revealMonster={revealDungeon9ScriptedMonster}
          playEnemyAttack={playDungeon9ScriptedEnemyAttack}
          playPlayerStrike={playDungeon9ScriptedStrike}
          playFullHeal={playDungeon9FullHeal}
          hideMonster={hideDungeon9ScriptedMonster}
          onComplete={() => {
            playerHpRef.current = maxHp; setPlayerHp(maxHp); onStoryEventSeen("floor-9:tenth-floor-door-opened");
            onObjectiveAcquired(runCorrectCountRef.current); setObjectiveEvent(null); onFloorCleared(); onNavigate("baseCamp");
          }} />
      </div>}
      {u3MonsterVfx && <Unit3MonsterAttackVfx key={u3MonsterVfx.key} vfxId={u3MonsterVfx.id} onDone={() => setU3MonsterVfx(null)} />}
      {unit3Floor && u3Story && (() => {
        const stories = unit3Floor.stories;
        const sequence = u3Story.kind === "start" ? stories.start
          : u3Story.kind === "cartIntro" ? stories.fightIntro
          : u3Story.kind === "cartAfter" ? stories.fightAfter
          : u3Story.kind === "room" ? stories.rooms[u3Story.index ?? 0]!
          : u3Story.kind === "roomAfter" ? unit3Floor.storyRoomCombat![u3Story.index ?? 0]!.after
          : u3Story.kind === "postEvents" ? stories.postEvents
          : u3Story.kind === "finalGate" ? UNIT3_FINAL_GATE_STORY
          : stories.final;
        const backToExploration = () => {
          setU3Story(null);
          const roomId = u3Story.roomId ?? currentRoomId;
          setExplorationMessage(u3Story.kind === "cartAfter"
            ? unit3Floor.afterFightMessage
            : (() => { const action = resolveRoomEntry(getDungeonRoom(roomId), { roomId, eventCompleted: true }); return "message" in action ? action.message : "조용한 방이다."; })());
          setDungeonMode("exploration");
        };
        const finishStory = () => {
          const story = u3Story;
          unit3Floor.onStoryEnd?.(); // Phase 6: no story sound outlives its story (played or skipped)
          if (story.kind === "finalGate") {
            // the move was cancelled: stay in this room, exploration as before
            setU3Story(null);
            setDungeonMode("exploration");
          } else if (story.kind === "start") {
            setU3Flag(unit3Floor.flags.startEvent);
            const next = completeRoomEvent(roomProgressRef.current, dungeonMap.startRoomId);
            roomProgressRef.current = next; setRoomProgress(next);
            backToExploration();
          } else if (story.kind === "cartIntro" && unit3Floor.mainEventFightless) {
            // Phase 4 (Floor 3): the main-route story room (조선총독부) is dialogue only — no fight.
            setU3Flag(unit3Floor.flags.mainFight);
            if (story.roomId) { const next = completeRoomEvent(roomProgressRef.current, story.roomId); roomProgressRef.current = next; setRoomProgress(next); }
            backToExploration();
          } else if (story.kind === "cartIntro") {
            // The rescue is a normal question-driven combat with 먹물 든 을사늑약 문서.
            setU3Story(null);
            if (story.roomId) startCombatForRoom(story.roomId);
          } else if (story.kind === "cartAfter") {
            setU3Flag(unit3Floor.flags.mainFight);
            backToExploration();
          } else if (story.kind === "room" && story.roomId && story.roomIndex !== undefined && unit3Floor.storyRoomCombat?.[story.index ?? 0]) {
            // Phase 7 (Floor 6 event 1): the story leads into the room's quiz fight (a skip cannot avoid it);
            // nothing is recorded until the after-story ends after a won fight.
            u3RoomCombatRef.current = { roomId: story.roomId, index: story.index ?? 0, roomIndex: story.roomIndex };
            setU3Story(null);
            startCombatForRoom(story.roomId);
          } else if (story.kind === "room" || story.kind === "roomAfter") {
            if (unit3Floor.storyRooms && story.roomIndex !== undefined) unit3Floor.storyRooms.completionFlags(u3FlagsRef.current, story.roomIndex).forEach((flag) => setU3Flag(flag));
            setU3Flag(unit3Floor.storyFlags[story.index ?? 0]);
            unit3Floor.storyRoomExtraFlags?.[story.index ?? 0]?.forEach((flag) => setU3Flag(flag));
            if (story.roomId) { const next = completeRoomEvent(roomProgressRef.current, story.roomId); roomProgressRef.current = next; setRoomProgress(next); }
            if (allUnit3StoryEventsDone(unit3Floor, u3FlagsRef.current) && !u3Flag(unit3Floor.flags.postEventTalk)) setU3Story({ kind: "postEvents" });
            else backToExploration();
          } else if (story.kind === "postEvents") {
            setU3Flag(unit3Floor.flags.postEventTalk);
            backToExploration();
          } else {
            setU3Flag(unit3Floor.flags.finalStory);
            playerHpRef.current = maxHp; setPlayerHp(maxHp);
            setU3Story(null);
            onFloorCleared(runCorrectIdsRef.current.size);
            onNavigate("baseCamp");
          }
        };
        if (u3Story.kind === "final" && unit3Floor.renderFinal) {
          // Phase 4 (Floor 3): the side-scrolling evacuation event map replaces the final story (BGM untouched).
          return <div key="u3-final-event-map">{unit3Floor.renderFinal({ playerName: playerState.name || DEFAULT_PLAYER_NAME, playerStatus: playerState, onComplete: finishStory })}</div>;
        }
        return <div className="dungeon-story-overlay unit3-floor1-story-overlay">
          <StoryPlayer key={`${u3Story.kind}-${u3Story.index ?? 0}`} sequence={sequence} playerName={playerState.name || DEFAULT_PLAYER_NAME} playerStatus={playerState}
            presentationMode="baseCampOverlay" onNavigate={() => undefined}
            stageRenderers={{ [unit3Floor.stageId]: (stagePhase: string) => unit3Floor.renderStage(stagePhase) }}
            onCheckpointReached={(_storyId, checkpointId) => unit3Floor.onCheckpoint(checkpointId)}
            onComplete={finishStory} />
        </div>;
      })()}
      {activeArtifactEvent && <PrehistoryArtifactEvent
        artifactId={activeArtifactEvent}
        imageUrl={activeArtifactEvent === "hand-axe" ? handAxeFoundUrl : activeArtifactEvent === "tanged-point" ? tangedPointFoundUrl : potteryFoundUrl}
        onComplete={() => {
          const itemId = activeArtifactEvent === "hand-axe" ? "quest-hand-axe" : activeArtifactEvent === "tanged-point" ? "quest-tanged-point" : "quest-comb-pattern-pottery";
          const roomId = activeArtifactEvent === "hand-axe" ? "room-story-hand-axe" : activeArtifactEvent === "tanged-point" ? "room-story-tanged-point" : "room-story-pottery";
          setInventoryState((current) => changeItemQuantity(current, itemId, 1));
          onStoryEventSeen(`floor-1:${activeArtifactEvent}`);
          const nextProgress = completeRoomEvent(roomProgressRef.current, roomId);
          roomProgressRef.current = nextProgress;
          setRoomProgress(nextProgress);
          setActiveArtifactEvent(null);
          setDungeonMode("exploration");
          onInventoryChanged();
        }}
      />}
      {objectiveEvent === "retry" && <DungeonReturnPrompt onCancel={() => {
    setObjectiveEvent(null);
    setFinalGateDialogueStep(null);
        setDungeonMode("exploration");
      }} onConfirm={() => {
        playerHpRef.current = maxHp;
        setPlayerHp(maxHp);
        onBestCorrect(runCorrectCountRef.current);
        onFloorCleared(runCorrectIdsRef.current.size);
        onNavigate("baseCamp");
      }} />}
    </main>
  );
}
