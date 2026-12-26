import { runChapter3Phase6Checks } from "./chapter3Phase6Checks";
import { runChapter3Phase7Checks } from "./chapter3Phase7Checks";
import { runChapter3Phase8Checks } from "./chapter3Phase8Checks";
import { runChapter3Phase9Checks } from "./chapter3Phase9Checks";
import { runChapter3Phase9Hotfix1Checks } from "./chapter3Phase9Hotfix1Checks";
import { runChapter3Phase10Checks } from "./chapter3Phase10Checks";
import { runChapter3Phase11Checks } from "./chapter3Phase11Checks";
import { runChapter3Phase11Hotfix1Checks } from "./chapter3Phase11Hotfix1Checks";
import { runChapter3Phase11Hotfix2Checks } from "./chapter3Phase11Hotfix2Checks";
import { runChapter3Phase11Hotfix3Checks } from "./chapter3Phase11Hotfix3Checks";
import { runChapter3FinalHotfixChecks } from "./chapter3FinalHotfixChecks";
import { runChapter3FinalReleaseHotfixChecks } from "./chapter3FinalReleaseHotfixChecks";
import { runChapter3Phase11Hotfix4Checks } from "./chapter3Phase11Hotfix4Checks";
import { runChapter3Phase5Checks } from "./chapter3Phase5Checks";
import { runFinalNineFixesChecks } from "./finalNineFixesChecks";
import { runPlayerStatusChecks } from "./components/playerStatusChecks";
import { runCriticalChecks } from "./game/combat/criticalChecks";
import { runFinalCriticalTurnSkipChecks } from "./game/combat/finalCriticalTurnSkipChecks";
import { runRelativeDirectionChecks } from "./game/dungeon/navigation/relativeDirectionChecks";
import { runCorridorAssemblyChecks, runDungeonVisualChecks } from "./three/dungeon/visuals/dungeonVisualChecks";
import { runNormalCombatChecks } from "./game/combat/normalCombatChecks";
import { runPotionChecks } from "./game/combat/potionChecks";
import { runDungeonCameraChecks } from "./game/dungeon/dungeonCameraChecks";
import { runDungeonCompletionChecks } from "./game/dungeon/dungeonCompletionChecks";
import { runDungeonEventFlowChecks } from "./game/dungeon/dungeonEventFlowChecks";
import { runDungeonMapChecks } from "./game/dungeon/dungeonMapChecks";
import { runDungeonPlayerStateChecks } from "./game/dungeon/dungeonPlayerStateChecks";
import { runDungeonQuestionChecks } from "./game/dungeon/dungeonQuestionSets";
import { runDungeonRoomEventChecks } from "./game/dungeon/dungeonRoomEventChecks";
import { TEST_DUNGEON_MAP } from "./game/dungeon/testDungeonMap";
import { runNpcChecks } from "./game/npc/npcChecks";
import { runQuestChecks } from "./game/quest/questChecks";
import { runQuestionGradingChecks } from "./game/question/questionGradingChecks";
import { runStoryPresentationChecks } from "./game/story/storyPresentationChecks";
import { runFloorUnlockChecks } from "./game/floor/floorUnlockChecks";
import { runQuestMarkerChecks } from "./game/quest/questMarkerChecks";
import { runBaseCampInteractionChecks } from "./game/baseCamp/baseCampInteractionChecks";
import { runAutoSaveChecks, runSaveBackupChecks, runSaveChecks, runSaveMigrationChecks } from "./save/saveChecks";
import { runStoryChoiceChecks } from "./game/story/storyChoiceChecks";
import { runEliteCombatChecks } from "./game/combat/eliteCombatChecks";
import { runEliteRoomChecks } from "./game/dungeon/eliteRoomChecks";
import { runPlayerDamageChecks } from "./game/player/playerDamageChecks";
import { runDungeonRunExitChecks } from "./game/dungeon/dungeonRunExitChecks";
import { runDungeonFailureChecks } from "./game/dungeon/dungeonFailureChecks";
import { runSeededRandomChecks } from "./game/dungeon/generation/seededRandomChecks";
import { runDungeonRunQuestionAllocatorChecks } from "./game/dungeon/dungeonRunQuestionAllocatorChecks";
import { runDungeonGoldDropChecks } from "./game/dungeon/dungeonGoldDropChecks";
import { runDungeonGeneratorChecks } from "./game/dungeon/generation/dungeonGeneratorChecks";
import { runDungeonValidatorChecks } from "./game/dungeon/generation/dungeonValidatorChecks";
import { runDungeonNavigationPathChecks } from "./game/dungeon/navigation/dungeonNavigationPathChecks";
import { runDungeonNavigationLabelChecks } from "./game/dungeon/navigation/dungeonNavigationLabelChecks";
import { runDungeonWallVisibilityChecks } from "./three/dungeon/visuals/dungeonWallVisibilityChecks";
import { runDungeonVisualFocusChecks } from "./three/dungeon/visuals/dungeonVisualFocusChecks";
import { runDungeonEventVisualPlacementChecks } from "./game/dungeon/dungeonEventVisualPlacementChecks";
import { runDungeonExitButtonChecks } from "./game/dungeon/dungeonExitButtonChecks";
import { runWorldDirectionNavigationChecks } from "./game/dungeon/navigation/worldDirectionNavigationChecks";
import { runInventoryChecks } from "./game/inventory/inventoryChecks";
import { runPhase21ArmorDebugChecks } from "./debug/Phase21ArmorDebug";
import { runFloorBalanceChecks } from "./game/balance/floorBalanceChecks";
import { runDungeonExplorationChecks } from "./game/dungeon/dungeonExplorationChecks";
import { runDungeonDialogueChecks } from "./game/dungeon/dungeonDialogueChecks";
import { runItemCollectionQuestRulesChecks } from "./game/quest/itemCollectionQuestRulesChecks";
import { runPhase29_8Checks } from "./phase29_8Checks";
import { runPhase29_9Checks } from "./phase29_9Checks";
import { runPhase29_11Checks } from "./phase29_11Checks";
import { runDungeon8ContentChecks } from "./dungeon8ContentChecks";
import { runDungeon9ContentChecks } from "./dungeon9ContentChecks";
import { runDungeon5Chapter2Checks } from "./dungeon5Chapter2Checks";
import { runDungeon7Chapter2Checks } from "./dungeon7Chapter2Checks";
import { runDungeon10ContentChecks } from "./dungeon10ContentChecks";
import { runDungeon3FollowupChecks } from "./dungeon3FollowupChecks";
import { runBgmFollowupChecks } from "./bgmFollowupChecks";
import { runDungeonPerfFollowupChecks } from "./dungeonPerfFollowupChecks";
import { runChapter3Checks } from "./chapter3Checks";
import { runChapter3Phase2Checks } from "./chapter3Phase2Checks";
import { runChapter3Phase3Checks } from "./chapter3Phase3Checks";
import { runChapter3Phase3HotfixChecks } from "./chapter3Phase3HotfixChecks";
import { runChapter3Phase4Checks } from "./chapter3Phase4Checks";
import { runUnit2QuestionContentChecks } from "./unit2QuestionContentChecks";

const checks = [
  ["final nine fixes checks", runFinalNineFixesChecks],
  ["relative direction checks", runRelativeDirectionChecks],
  ["dungeon navigation path checks", runDungeonNavigationPathChecks],
  ["dungeon navigation label checks", runDungeonNavigationLabelChecks],
  ["world direction navigation checks", runWorldDirectionNavigationChecks],
  ["dungeon event visual placement checks", runDungeonEventVisualPlacementChecks],
  ["dungeon exit button checks", runDungeonExitButtonChecks],
  ["dungeon visual checks", runDungeonVisualChecks],
  ["corridor assembly checks", runCorridorAssemblyChecks],
  ["dungeon wall visibility checks", runDungeonWallVisibilityChecks],
  ["dungeon visual focus checks", runDungeonVisualFocusChecks],
  ["final critical turn-skip checks", runFinalCriticalTurnSkipChecks],
  ["npc checks", runNpcChecks],
  ["quest checks", runQuestChecks],
  ["quest marker checks", runQuestMarkerChecks],
  ["floor unlock checks", runFloorUnlockChecks],
  ["base camp interaction checks", runBaseCampInteractionChecks],
  ["player status checks", runPlayerStatusChecks],
  ["story presentation checks", runStoryPresentationChecks],
  ["dungeon map checks", runDungeonMapChecks],
  ["dungeon camera checks", runDungeonCameraChecks],
  ["dungeon question checks", () => runDungeonQuestionChecks(TEST_DUNGEON_MAP)],
  ["dungeon completion checks", runDungeonCompletionChecks],
  ["dungeon exploration/minimap checks", runDungeonExplorationChecks],
  ["dungeon room event checks", runDungeonRoomEventChecks],
  ["dungeon event flow checks", runDungeonEventFlowChecks],
  ["dungeon player state checks", runDungeonPlayerStateChecks],
  ["question grading checks", runQuestionGradingChecks],
  ["normal combat checks", runNormalCombatChecks],
  ["critical checks", runCriticalChecks],
  ["potion checks", runPotionChecks],
  ["elite combat checks", runEliteCombatChecks],
  ["elite room checks", runEliteRoomChecks],
  ["player damage checks", runPlayerDamageChecks],
  ["dungeon run exit checks", runDungeonRunExitChecks],
  ["dungeon failure checks", runDungeonFailureChecks],
  ["seeded random checks", runSeededRandomChecks],
  ["dungeon run question allocator checks", runDungeonRunQuestionAllocatorChecks],
  ["dungeon gold drop checks", runDungeonGoldDropChecks],
  ["dungeon generator checks", runDungeonGeneratorChecks],
  ["dungeon validator checks", runDungeonValidatorChecks],
  ["save checks", runSaveChecks],
  ["save migration checks", runSaveMigrationChecks],
  ["save backup checks", runSaveBackupChecks],
  ["autosave checks", runAutoSaveChecks],
  ["story choice checks", runStoryChoiceChecks],
  ["inventory/shop checks", runInventoryChecks],
  ["phase21 armor/debug checks", runPhase21ArmorDebugChecks],
  ["phase22 floor balance checks", runFloorBalanceChecks],
  ["dungeon dialogue checks", runDungeonDialogueChecks],
  ["item collection quest rule checks", runItemCollectionQuestRulesChecks],
  ["phase29-8 dungeon4 content checks", runPhase29_8Checks],
  ["phase29-9 quest reward and story checks", runPhase29_9Checks],
  ["phase29-11 dungeon4 monsters/debug floor jump checks", runPhase29_11Checks],
  ["dungeon8 content checks", runDungeon8ContentChecks],
  ["dungeon9 content checks", runDungeon9ContentChecks],
  ["dungeon5 chapter2 content checks", runDungeon5Chapter2Checks],
  ["dungeon7 chapter2 content checks", runDungeon7Chapter2Checks],
  ["dungeon10 / ending checks", runDungeon10ContentChecks],
  ["dungeon3 follow-up portrait/dialogue/basecamp npc checks", runDungeon3FollowupChecks],
  ["bgm follow-up mapping/delayed-loop/cleanup checks", runBgmFollowupChecks],
  ["dungeon monster texture cache checks", runDungeonPerfFollowupChecks],
  ["unit 2 question content / Dungeon10 pool checks", runUnit2QuestionContentChecks],
  ["chapter3 intro / stage / base camp / save checks", runChapter3Checks],
  ["chapter3 phase 2 checks", runChapter3Phase2Checks],
  ["chapter3 phase 3 checks", runChapter3Phase3Checks],
  ["chapter3 phase 3 hotfix checks", runChapter3Phase3HotfixChecks],
  ["chapter3 phase 4 checks", runChapter3Phase4Checks],
  ["chapter3 phase 5 checks (floor 4 defense / rewards / save isolation / bgm)", runChapter3Phase5Checks],
  ["chapter3 phase 6 checks (floor 5 / 소망)", runChapter3Phase6Checks],
  ["chapter3 phase 7 checks (floor 6 / hideout map / toon / floor 5 uniform)", runChapter3Phase7Checks],
  ["chapter3 phase 8 checks (floor 7 escort / parallax / rescue / rewards)", runChapter3Phase8Checks],
  ["chapter3 phase 9 checks (floor 8 / dungeon editor data / export)", runChapter3Phase9Checks],
  ["chapter3 phase 9 hotfix 1 checks (floor 8 script / data street / overrides / conversion / 10 layout presets)", runChapter3Phase9Hotfix1Checks],
  ["chapter3 phase 10 checks (floor 9 route / gates / quest / armor / 소망 / dungeon 9 editor data / decals / emitters)", runChapter3Phase10Checks],
  ["chapter3 phase 11 checks (floor 10 battle rules / revives / events / endings / records / final attack / debug / assets / balance)", runChapter3Phase11Checks],
  ["chapter3 phase 11 hotfix 1 checks (turn / shatter / beam-cut timings / formation / P1 idle / barrier / SFX mapping / gauge / offer / script / credits)", runChapter3Phase11Hotfix1Checks],
  ["chapter3 phase 11 hotfix 2 checks (camp entry / intro cuts / wind / boss size / barrier layer / idle-skill size / support / wrong order / direction defence / removed overlays / white timings / revive / teleport / thanks / credits / epilogue / skip)", runChapter3Phase11Hotfix2Checks],
  ["chapter3 phase 11 hotfix 3 checks (encounter layers / battle BGM volume / revive lines / souls removed / section skips / epilogue feet + HQ zoom / weapon hit VFX)", runChapter3Phase11Hotfix3Checks],
  ["chapter3 phase 11 hotfix 4 checks (question banks / per-floor + Floor 10 selection / grading / old saves / ending map layers / white-space crowd + loop / cadets / office feet / Deneb smile / HQ group)", runChapter3Phase11Hotfix4Checks],
  ["chapter3 final hotfix checks (approved dialogue fixes / weapon-name narration / floor number grid / weapon HUD on demand / narrow-screen camp / portrait hint / first-launch storage)", runChapter3FinalHotfixChecks],
  ["chapter3 final release hotfix checks (quest givers / waiting lines / 10 questions · 90 / answer forms / no repeats / floor scores / ending markers / minimap / direction pad / 땅문서 / removed SFX·VFX / Phase 3 checkpoint / viewed scenes / save / credits / headphones / mute)", runChapter3FinalReleaseHotfixChecks],
] as const;

for (const [label, run] of checks) {
  await run();
  console.info(`${label}: PASS`);
}
