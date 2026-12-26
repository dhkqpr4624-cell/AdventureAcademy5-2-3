import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { TitleScreen } from "../screens/TitleScreen/TitleScreen";
import { UNIT3_DEBUG_FLOORS, createUnit3DebugStart, createUnit3EditorTestPlayStart } from "../debug/unit3DebugStart";
import { isSaveDebugSession, setSaveDebugSession } from "../save/SaveManager";
import type { DungeonFloorRunState } from "../game/dungeon/dungeonTypes";
import type { ScreenId } from "./routes";
import { SaveManagementPanel } from "../components/SaveManagementPanel";
import { SaveManager } from "../save/SaveManager";
import { AutoSaveCoordinator } from "../save/AutoSaveCoordinator";
import { applySaveDataToGameState, createInitialGameSaveState, createSaveDataFromGameState, type GameSaveState } from "../save/saveStateAdapter";
import type { SaveReason } from "../save/saveTypes";
import { PlayerNamePopup } from "../components/PlayerNamePopup";
import { OrientationHint } from "../components/OrientationHint";
import { HeadphoneNotice } from "../components/HeadphoneNotice";
import { SoundToggle } from "../components/SoundToggle";
import { playRandomizedOneShot } from "../game/audioOneShot";
import { fadeOutBgm, playBgm, stopBgm, type BgmTrackId } from "../game/audioBgm";
import { stopAllChapter3Sfx } from "../game/audio/chapter3ProceduralSfx";
import { completeChapter3Intro, resolveContinueScreen } from "./chapter3Flow";
import type { SetStateAction } from "react";
import { UNIT3_FLOOR1_FLAGS, UNIT3_FLOOR1_ID, UNIT3_FLOOR1_QUEST_ID, finishUnit3Floor1Run, markUnit3Flag } from "../game/chapter3/unit3Floor1";
import { UNIT3_FLOOR2_FLAGS, UNIT3_FLOOR2_ID, UNIT3_FLOOR2_QUEST_ID, finishUnit3Floor2Run } from "../game/chapter3/unit3Floor2";
import { UNIT3_FLOOR3_FLAGS, UNIT3_FLOOR3_ID, UNIT3_FLOOR3_QUEST_ID, finishUnit3Floor3Run } from "../game/chapter3/unit3Floor3";
import { UNIT3_FLOOR4_FLAGS, UNIT3_FLOOR4_ID, UNIT3_FLOOR4_QUEST_ID, finishUnit3Floor4Run, markUnit3Floor4DefenseReady } from "../game/chapter3/unit3Floor4";
import { UNIT3_FLOOR5_FLAGS, UNIT3_FLOOR5_ID, UNIT3_FLOOR5_QUEST_ID, finishUnit3Floor5Run } from "../game/chapter3/unit3Floor5";
import { UNIT3_FLOOR6_FLAGS, UNIT3_FLOOR6_ID, UNIT3_FLOOR6_QUEST_ID, finishUnit3Floor6Run } from "../game/chapter3/unit3Floor6";
import { UNIT3_FLOOR7_FLAGS, UNIT3_FLOOR7_ID, UNIT3_FLOOR7_QUEST_ID, finishUnit3Floor7Run } from "../game/chapter3/unit3Floor7";
import { UNIT3_FLOOR8_FLAGS, UNIT3_FLOOR8_ID, UNIT3_FLOOR8_QUEST_ID, finishUnit3Floor8Run } from "../game/chapter3/unit3Floor8";
import { UNIT3_FLOOR9_FLAGS, UNIT3_FLOOR9_ID, UNIT3_FLOOR9_QUEST_ID, finishUnit3Floor9Run } from "../game/chapter3/unit3Floor9";
import { UNIT3_FLOOR10_FLAGS, UNIT3_FLOOR10_ID, UNIT3_FLOOR10_QUEST_ID, recordUnit3Floor10Clear } from "../game/chapter3/unit3Floor10";
import type { Floor10DebugStart } from "../game/chapter3/floor10/Unit3Floor10Screen";
import { getHopeTotal, recordUnit3HopeClear } from "../game/hope/hopeSystem";
/** Final release hotfix: story scenes watched to the end once (played again only with a new game). */
const UNIT3_VIEWED_EVENT_FLAGS = { floor7StartStory: "unit3-floor-7:start-story-seen", floor10Encounter: "unit3-floor-10:encounter-seen" } as const;
import { getItemQuantity } from "../game/inventory/inventoryState";
import { migrateUnit3SpecialRewards, recordUnit3CorrectAnswer } from "../game/chapter3/unit3Achievements";

/** Save → game state, with the Phase 3 hotfix special-reward migration (idempotent, never removes anything). */
const loadGameState = (data: Parameters<typeof applySaveDataToGameState>[0]): GameSaveState =>
  migrateUnit3SpecialRewards(applySaveDataToGameState(data));

/** Unit 3 floors routed from the base camp (Phase 3: Floor 1 and Floor 2). */
/** `bgm`: the floor's dungeon theme (Phase 3 hotfix: one shared track for Floors 1–2; set per floor later). */
const UNIT3_DUNGEON_FLOORS = {
  [UNIT3_FLOOR1_ID]: { questId: UNIT3_FLOOR1_QUEST_ID, finalFlag: UNIT3_FLOOR1_FLAGS.finalStory, finish: finishUnit3Floor1Run, bgm: "unit3-dungeon" },
  [UNIT3_FLOOR2_ID]: { questId: UNIT3_FLOOR2_QUEST_ID, finalFlag: UNIT3_FLOOR2_FLAGS.finalStory, finish: finishUnit3Floor2Run, bgm: "unit3-dungeon" },
  [UNIT3_FLOOR3_ID]: { questId: UNIT3_FLOOR3_QUEST_ID, finalFlag: UNIT3_FLOOR3_FLAGS.finalStory, finish: finishUnit3Floor3Run, bgm: "unit3-dungeon" },
  // Phase 5: Floor 4 is its own event / shield-defense screen (no 3D dungeon); it drives its single BGM itself.
  [UNIT3_FLOOR4_ID]: { questId: UNIT3_FLOOR4_QUEST_ID, finalFlag: UNIT3_FLOOR4_FLAGS.finalStory, finish: finishUnit3Floor4Run, bgm: "unit3-dungeon4" },
  // Phase 6: Floor 5 uses the Floors 1–3 dungeon theme (request).
  [UNIT3_FLOOR5_ID]: { questId: UNIT3_FLOOR5_QUEST_ID, finalFlag: UNIT3_FLOOR5_FLAGS.finalStory, finish: finishUnit3Floor5Run, bgm: "unit3-dungeon" },
  // Phase 7: Floor 6 — the same dungeon theme (its final 2D event map keeps it; no new BGM was supplied).
  [UNIT3_FLOOR6_ID]: { questId: UNIT3_FLOOR6_QUEST_ID, finalFlag: UNIT3_FLOOR6_FLAGS.finalStory, finish: finishUnit3Floor6Run, bgm: "unit3-dungeon" },
  // Phase 8: Floor 7 is its own escort screen (no 3D dungeon); it drives its own BGM.
  [UNIT3_FLOOR7_ID]: { questId: UNIT3_FLOOR7_QUEST_ID, finalFlag: UNIT3_FLOOR7_FLAGS.finalStory, finish: finishUnit3Floor7Run, bgm: "unit3-dungeon4" },
  // Phase 9: Floor 8 is a normal 3D dungeon with the usual dungeon theme (no Floor 8 BGM was supplied).
  [UNIT3_FLOOR8_ID]: { questId: UNIT3_FLOOR8_QUEST_ID, finalFlag: UNIT3_FLOOR8_FLAGS.finalStory, finish: finishUnit3Floor8Run, bgm: "unit3-dungeon" },
  // Phase 10: Floor 9 — 3D dungeon with the supplied Dungeon9_BGM (no separate cutscene BGM was supplied).
  [UNIT3_FLOOR9_ID]: { questId: UNIT3_FLOOR9_QUEST_ID, finalFlag: UNIT3_FLOOR9_FLAGS.finalStory, finish: finishUnit3Floor9Run, bgm: "unit3-dungeon9" },
  // Phase 11: Floor 10 is its own final-battle screen (no 3D dungeon); it drives its own BGM. `finish` is unused there.
  [UNIT3_FLOOR10_ID]: { questId: UNIT3_FLOOR10_QUEST_ID, finalFlag: UNIT3_FLOOR10_FLAGS.bossCleared, finish: (state: GameSaveState) => state, bgm: "unit3-boss12" },
} as const satisfies Record<string, { bgm: BgmTrackId } & Record<string, unknown>>;
type Unit3DungeonFloorId = keyof typeof UNIT3_DUNGEON_FLOORS;

const StoryScreen = lazy(() => import("../screens/StoryScreen/StoryScreen").then((module) => ({ default: module.StoryScreen })));
const DungeonScreen = lazy(() => import("../screens/DungeonScreen/DungeonScreen").then((module) => ({ default: module.DungeonScreen })));
const Unit3Floor4Screen = lazy(() => import("../game/chapter3/floor4/Unit3Floor4Screen").then((module) => ({ default: module.Unit3Floor4Screen })));
const Unit3Floor7Screen = lazy(() => import("../game/chapter3/floor7/Unit3Floor7Screen").then((module) => ({ default: module.Unit3Floor7Screen })));
// Phase 11: the final battle (its own lazy chunk — its assets load per scene).
const Unit3Floor10Screen = lazy(() => import("../game/chapter3/floor10/Unit3Floor10Screen").then((module) => ({ default: module.Unit3Floor10Screen })));
// Phase 9B: the 3D Dungeon Editor is its own lazy chunk (Debug menu / #dungeon-editor only; never in the student UI).
const DungeonEditorScreen = lazy(() => import("../editor/dungeon/DungeonEditorScreen").then((module) => ({ default: module.DungeonEditorScreen })));
// (optional chaining: offline esbuild builds define only BASE_URL / DEV / MODE / PROD)
export const DUNGEON_EDITOR_ENABLED = import.meta.env?.VITE_DUNGEON_EDITOR !== "off";
const Chapter3BaseCampScreen = lazy(() => import("../screens/Chapter3BaseCamp/Chapter3BaseCampScreen").then((module) => ({ default: module.Chapter3BaseCampScreen })));

const BUTTON_CLICK_SFX_URL = `${import.meta.env.BASE_URL}assets/audio/button-clicked-sfx.mp3`;

/**
 * Unit 3 (5학년 2학기 3단원) — Phase 2 flow:
 * title → new game → name → intro (작전본부 → 던전 도착) → base camp ⇄ dungeon Floor 1.
 * Unit 2 floors stay in the codebase as reusable systems but are not routed from the Unit 3 base camp.
 */
export function App() {
  const loaded = useRef(SaveManager.load());
  const initial = useRef(loaded.current.success ? loadGameState(loaded.current.data) : createInitialGameSaveState());
  const [currentScreen, setCurrentScreen] = useState<ScreenId>("title");
  /** Floor opened by the next "dungeon" navigation (chosen at the base camp entrance). */
  const [dungeonFloorId, setDungeonFloorId] = useState<Unit3DungeonFloorId>(UNIT3_FLOOR1_ID);
  const dungeonFloorRef = useRef<Unit3DungeonFloorId>(UNIT3_FLOOR1_ID);
  const [game, setGame] = useState<GameSaveState>(initial.current);
  const gameRef = useRef(game);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [namePopupOpen, setNamePopupOpen] = useState(false);
  /** final release hotfix: the headphone notice — only on the way from 「새로 시작하기」 to the opening story */
  const [headphoneNoticeOpen, setHeadphoneNoticeOpen] = useState(false);
  const newGameStartedRef = useRef(false);
  const [saveMessage, setSaveMessage] = useState(loaded.current.success && loaded.current.source !== "main" ? "메인 세이브가 손상되어 최근 백업을 복구했습니다." : "");
  const startedAtRef = useRef(Date.now());
  const editorModeRef = useRef<"closed" | "open" | "testplay">("closed");
  const coordinatorRef = useRef<AutoSaveCoordinator | null>(null);
  /** Phase 8 · Debug: where the next Floor 7 screen starts (dev scene access only — not a game checkpoint). */
  const debugFloor7StartRef = useRef<"escort" | "liberation" | undefined>(undefined);
  /** Phase 11 · Debug: where the next Floor 10 screen starts, and the 소망 score it uses (session only). */
  const debugFloor10StartRef = useRef<{ start: Floor10DebugStart; hope?: number } | undefined>(undefined);
  /** Phase 11: the 소망 total snapshotted when a Floor 10 attempt is entered (the ending uses this value). */
  const floor10HopeRef = useRef(0);
  /** Phase 4 hotfix · Debug 후반: the prepared run restored once by the next DungeonScreen mount. */
  const debugFloorRunRef = useRef<DungeonFloorRunState | null>(null);
  gameRef.current = game;
  /** Phase 9B · Dungeon Editor: open / Test Play (the game's dungeon screen on a session-only debug state). */
  const [editorMode, setEditorMode] = useState<"closed" | "open" | "testplay">(() => DUNGEON_EDITOR_ENABLED && typeof window !== "undefined" && window.location.hash === "#dungeon-editor" ? "open" : "closed");
  editorModeRef.current = editorMode;

  const snapshot = useCallback(() => createSaveDataFromGameState({
    ...gameRef.current,
    playTimeSeconds: gameRef.current.playTimeSeconds + Math.floor((Date.now() - startedAtRef.current) / 1000),
  }), []);
  const requestSave = useCallback((reason: SaveReason, immediate = false) => {
    // Phase 9B: nothing is saved while the Dungeon Editor is open (its time is not play time either)
    if (editorModeRef.current === "open") return;
    // Final release hotfix: the timed / page-hide saves never create a save before a game has begun (a fresh title
    // left open 30 s, or reloaded, used to write an empty save and enable 「이어하기」)
    if ((reason === "interval" || reason === "visibilityHidden" || reason === "pageHide") && !gameRef.current.playerState.name?.trim() && !SaveManager.load().success) return;
    if (immediate) coordinatorRef.current?.flush(reason);
    else coordinatorRef.current?.requestSave(reason);
  }, []);
  /** Replace the game state synchronously (ref first) so an immediate save sees it. */
  const commitGame = useCallback((next: GameSaveState) => {
    gameRef.current = next;
    setGame(next);
  }, []);
  const leaveTestPlay = useCallback(async () => {
    const runtime = await import("../three/dungeon/editor/dungeonVisualRuntime");
    runtime.setDungeonTestPlaySource(null);
    stopBgm(); stopAllChapter3Sfx(100);
    setSaveDebugSession(false);
    debugFloorRunRef.current = null;
    const latest = SaveManager.load();
    commitGame(latest.success ? loadGameState(latest.data) : createInitialGameSaveState());
    startedAtRef.current = Date.now();
    setCurrentScreen("title");
    setEditorMode("open");
  }, [commitGame]);
  useEffect(() => {
    if (!DUNGEON_EDITOR_ENABLED) return;
    const onHash = () => { if (window.location.hash === "#dungeon-editor") setEditorMode((mode) => mode === "closed" ? "open" : mode); };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  /** Functional update against the latest state (ref first, so an immediate save sees it). */
  const updateGame = useCallback((update: (current: GameSaveState) => GameSaveState) => {
    commitGame(update(gameRef.current));
  }, [commitGame]);
  const navigate = useCallback((screen: ScreenId) => {
    if (screen !== "story") stopAllChapter3Sfx(250);
    if (screen !== "dungeon") debugFloorRunRef.current = null;
    // Unit 3 routes: intro story, base camp and the Floor 1 dungeon; anything else falls back to the title.
    const dungeonAllowed = screen === "dungeon" && gameRef.current.floorUnlockState.unlockedFloorIds.includes(dungeonFloorRef.current);
    setCurrentScreen(screen === "story" || screen === "baseCamp" || dungeonAllowed ? screen : "title");
    if (screen === "baseCamp") requestSave("baseCampEntered");
  }, [requestSave]);
  const hydrate = (data: ReturnType<typeof snapshot>) => {
    commitGame(loadGameState(data));
    startedAtRef.current = Date.now(); setCurrentScreen("title");
  };
  const reset = () => {
    commitGame(createInitialGameSaveState());
    startedAtRef.current = Date.now(); setSettingsOpen(false); setCurrentScreen("title");
  };

  useEffect(() => {
    coordinatorRef.current = new AutoSaveCoordinator(snapshot, (result) => {
      if (!result.success) {
        if (import.meta.env.DEV) console.warn("[Save] non-fatal save failure", result);
        setSaveMessage((current) => current || "자동 저장에 실패했습니다. 게임은 계속 진행할 수 있습니다.");
      }
    });
    const interval = window.setInterval(() => requestSave("interval"), 30_000);
    const visibility = () => { if (document.visibilityState === "hidden") requestSave("visibilityHidden", true); };
    const pagehide = () => requestSave("pageHide", true);
    document.addEventListener("visibilitychange", visibility); window.addEventListener("pagehide", pagehide);
    return () => {
      window.clearInterval(interval); document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", pagehide); coordinatorRef.current?.dispose(); coordinatorRef.current = null;
    };
  }, [requestSave, snapshot]);

  useEffect(() => {
    const playButtonClick = (event: MouseEvent) => {
      if (event.detail === 0 || !(event.target instanceof Element)) return;
      const button = event.target.closest("button");
      if (!button || button.disabled) return;
      playRandomizedOneShot(BUTTON_CLICK_SFX_URL);
    };
    document.addEventListener("click", playButtonClick, true);
    return () => document.removeEventListener("click", playButtonClick, true);
  }, []);

  useEffect(() => {
    if (currentScreen === "baseCamp") {
      // Base camp theme: loops through NPC talk, the shop and quest dialogue (all overlays on this screen).
      // Entering the dungeon fades it out (1.2 s, below); returning / continuing starts it again.
      playBgm("unit3-basecamp", undefined, { loop: true, volume: 0.42, fadeInMs: 1500 });
      return;
    }
    if (currentScreen === "title") {
      stopBgm();
      stopAllChapter3Sfx(200);
      if (isSaveDebugSession()) {
        // Leaving a Debug session: drop the debug state and go back to the real save (never written meanwhile).
        setSaveDebugSession(false);
        debugFloorRunRef.current = null;
        const latest = SaveManager.load();
        commitGame(latest.success ? loadGameState(latest.data) : createInitialGameSaveState());
      }
      return;
    }
    if (currentScreen === "dungeon" && dungeonFloorId === UNIT3_FLOOR10_ID) {
      // Floor 10: the final battle screen starts and switches its own tracks.
      void fadeOutBgm(1200, "unit3-basecamp");
      return;
    }
    if (currentScreen === "dungeon" && dungeonFloorId === UNIT3_FLOOR7_ID) {
      // Floor 7: the escort screen starts and crossfades its own tracks.
      void fadeOutBgm(1200, "unit3-basecamp");
      return;
    }
    if (currentScreen === "dungeon" && dungeonFloorId === UNIT3_FLOOR4_ID) {
      // Floor 4: no BGM until the 탑골공원 declaration and 만세 end (the screen starts its track then).
      void fadeOutBgm(1200, "unit3-basecamp");
      return;
    }
    if (currentScreen === "dungeon") {
      // Phase 3 hotfix: dungeon theme. It starts on entry (the camp theme releases over 1 s while it fades in) and
      // loops through exploration, normal / elite fights, story events, illustrations and "다시 도전하기" — all of
      // those stay on this screen, and playBgm() never restarts the active track. Returning to the base camp
      // starts the camp theme, which fades this one out; the title stops everything.
      playBgm(UNIT3_DUNGEON_FLOORS[dungeonFloorId].bgm, undefined, { loop: true, volume: 0.42, fadeInMs: 1800 });
      return;
    }
    // Leaving the base camp for the intro story: the camp theme fades out instead of carrying into the story.
    void fadeOutBgm(1200, "unit3-basecamp");
    // The intro (story) drives its own BGM / ambience through the chapter3 stage.
  }, [currentScreen, dungeonFloorId]);

  const content = (() => {
    if (editorMode === "open") {
      return <DungeonEditorScreen
        onExit={() => { if (window.location.hash === "#dungeon-editor") window.history.replaceState(null, "", window.location.pathname + window.location.search); startedAtRef.current = Date.now(); setEditorMode("closed"); setCurrentScreen("title"); }}
        onTestPlay={(source, seed) => {
          void import("../three/dungeon/editor/dungeonVisualRuntime").then((runtime) => {
            runtime.setDungeonTestPlaySource(source);
            const floorId = source.data.dungeonId as Unit3DungeonFloorId;
            const start = createUnit3EditorTestPlayStart(floorId, seed);
            setSaveDebugSession(true); // session key only: the real save is never touched by Test Play
            commitGame(start.state);
            debugFloorRunRef.current = start.floorRun;
            dungeonFloorRef.current = floorId; setDungeonFloorId(floorId);
            setEditorMode("testplay");
            setCurrentScreen("dungeon");
          });
        }} />;
    }
    switch (currentScreen) {
      case "story": return <StoryScreen
        key={`intro-${game.playerState.name}`}
        playerName={game.playerState.name ?? ""}
        onNavigate={navigate}
        onStoryStarted={() => requestSave("storyStarted")}
        onStoryCompleted={() => {
          // Completion flag + player name are committed to the ref and written in the same tick,
          // then the base camp is shown. A reload afterwards resumes at the base camp.
          commitGame(completeChapter3Intro(gameRef.current));
          requestSave("introCompleted", true);
          setCurrentScreen("baseCamp");
        }}
      />;
      case "baseCamp": return <Chapter3BaseCampScreen game={game} updateGame={updateGame} requestSave={requestSave} onNavigate={navigate}
        onEnterDungeon={(floorId) => {
          // Phase 11: each Floor 10 attempt snapshots the 소망 total at its start (Floor 10 never adds 소망).
          // Final release hotfix: a saved Phase 3 checkpoint keeps the 소망 of that attempt.
          if (floorId === UNIT3_FLOOR10_ID) floor10HopeRef.current = gameRef.current.unit3Floor10Checkpoint?.hope ?? getHopeTotal(gameRef.current);
          dungeonFloorRef.current = floorId; setDungeonFloorId(floorId); navigate("dungeon");
        }} />;
      case "dungeon": {
        const floorId = dungeonFloorId;
        if (floorId === UNIT3_FLOOR4_ID) {
          const leave = () => { void fadeOutBgm(1200, "unit3-dungeon4"); updateGame((current) => ({ ...current, currentFloorId: null, currentFloorRun: null })); navigate("baseCamp"); };
          return <Unit3Floor4Screen
            key={floorId}
            playerName={game.playerState.name ?? ""}
            playerStatus={game.playerState}
            defenseReady={Boolean(game.firstObjectiveEventSeen[UNIT3_FLOOR4_FLAGS.defenseReady])}
            cleared={Boolean(game.firstObjectiveEventSeen[UNIT3_FLOOR4_FLAGS.finalStory])}
            onNavigate={navigate}
            onQuestionCorrect={(questionId) => {
              const before = gameRef.current;
              const next = recordUnit3CorrectAnswer(before, floorId, questionId);
              if (next !== before) { commitGame(next); requestSave("itemAcquired"); }
            }}
            onDefenseReady={() => {
              if (gameRef.current.firstObjectiveEventSeen[UNIT3_FLOOR4_FLAGS.defenseReady]) return;
              updateGame((current) => markUnit3Floor4DefenseReady({ ...current, currentFloorId: floorId })); requestSave("storyCompleted", true);
            }}
            // Phase 6: the successful attempt's distinct correct answers raise the Floor 4 소망 best (saved before the camp).
            onCleared={(runCorrect) => { updateGame((current) => finishUnit3Floor4Run(recordUnit3HopeClear(current, floorId, runCorrect))); requestSave("floorCleared", true); navigate("baseCamp"); }}
            onReturnToCamp={leave}
          />;
        }
        if (floorId === UNIT3_FLOOR10_ID) {
          const debug = debugFloor10StartRef.current;
          debugFloor10StartRef.current = undefined;
          return <Unit3Floor10Screen
            key={`${floorId}-${startedAtRef.current}`}
            playerName={game.playerState.name ?? ""}
            playerStatus={game.playerState}
            potions={{ small: getItemQuantity(game.inventoryState, "potion-small"), medium: getItemQuantity(game.inventoryState, "potion-medium") }}
            equippedWeaponId={game.inventoryState.equippedItemIds.weaponSkin ?? null}
            hopeScore={debug?.hope ?? floor10HopeRef.current}
            debugStart={debug?.start}
            checkpoint={debug ? null : game.unit3Floor10Checkpoint}
            encounterSeen={Boolean(game.firstObjectiveEventSeen[UNIT3_VIEWED_EVENT_FLAGS.floor10Encounter])}
            onEncounterSeen={() => { updateGame((current) => markUnit3Flag(current, UNIT3_VIEWED_EVENT_FLAGS.floor10Encounter)); requestSave("storyCompleted", true); }}
            // Final release hotfix: Phase 3 began — the checkpoint and its potion counts are saved at once (the potions
            // used in Phases 1–2 are spent for good, so a retry can never give them back)
            onCheckpoint={(checkpoint) => {
              updateGame((current) => ({
                ...current,
                unit3Floor10Checkpoint: { ...checkpoint, equipped: { weaponSkin: current.inventoryState.equippedItemIds.weaponSkin ?? null, armor: current.inventoryState.equippedItemIds.armor ?? null } },
                inventoryState: { ...current.inventoryState, items: { ...current.inventoryState.items, "potion-small": checkpoint.potions.small, "potion-medium": checkpoint.potions.medium } },
              }));
              requestSave("storyCheckpoint", true);
            }}
            onNavigate={navigate}
            // The ending (credits / epilogue included, or skipped): ONLY the records, on the state from before the
            // attempt (nothing was saved during it, so HP / potions are back to their pre-attempt values) → title.
            onCleared={(ending) => {
              updateGame((current) => ({ ...recordUnit3Floor10Clear(current, ending), unit3Floor10Checkpoint: null }));
              requestSave("floorCleared", true);
              setCurrentScreen("title");
            }}
            onReturnToCamp={() => { updateGame((current) => ({ ...current, currentFloorId: null, currentFloorRun: null })); navigate("baseCamp"); }}
          />;
        }
        if (floorId === UNIT3_FLOOR7_ID) {
          const debugStart = debugFloor7StartRef.current;
          debugFloor7StartRef.current = undefined;
          return <Unit3Floor7Screen
            key={floorId}
            playerName={game.playerState.name ?? ""}
            playerStatus={game.playerState}
            debugStart={debugStart}
            startStorySeen={Boolean(game.firstObjectiveEventSeen[UNIT3_VIEWED_EVENT_FLAGS.floor7StartStory])}
            onStartStorySeen={() => { updateGame((current) => markUnit3Flag(current, UNIT3_VIEWED_EVENT_FLAGS.floor7StartStory)); requestSave("storyCompleted", true); }}
            onNavigate={navigate}
            // A successful escort: its distinct correct answers (special reward count + 소망), the rescue and the
            // clear are saved together, before the camp. A failed / abandoned attempt saves nothing.
            onCleared={(correctIds) => {
              updateGame((current) => finishUnit3Floor7Run(recordUnit3HopeClear(
                correctIds.reduce((state, questionId) => recordUnit3CorrectAnswer(state, floorId, questionId), current), floorId, correctIds.length)));
              requestSave("floorCleared", true);
              navigate("baseCamp");
            }}
            onReturnToCamp={() => { updateGame((current) => ({ ...current, currentFloorId: null, currentFloorRun: null })); navigate("baseCamp"); }}
          />;
        }
        const floor = UNIT3_DUNGEON_FLOORS[floorId];
        const applyState = <T,>(value: SetStateAction<T>, current: T): T => typeof value === "function" ? (value as (previous: T) => T)(current) : value;
        return <DungeonScreen
          key={floorId}
          floorId={floorId}
          onNavigate={navigate}
          playerState={game.playerState}
          setPlayerState={(value) => updateGame((current) => ({ ...current, playerState: applyState(value, current.playerState) }))}
          inventoryState={game.inventoryState}
          setInventoryState={(value) => updateGame((current) => ({ ...current, inventoryState: applyState(value, current.inventoryState) }))}
          onInventoryChanged={() => requestSave("itemAcquired")}
          onGoldAwarded={() => requestSave("itemAcquired")}
          onDungeonEntered={() => { updateGame((current) => ({ ...current, currentFloorId: floorId })); requestSave("dungeonEntered"); }}
          onDungeonAbandoned={(reason) => updateGame((current) => ({
            ...current,
            currentFloorId: null,
            currentFloorRun: null,
            playerState: reason === "defeat" ? { ...current.playerState, currentHp: current.playerState.maxHp } : current.playerState,
          }))}
          // Every entry starts a fresh run; persisted story flags keep finished events from replaying.
          savedFloorRun={debugFloorRunRef.current?.floorId === floorId ? debugFloorRunRef.current : null}
          onFloorRunChanged={() => undefined}
          firstObjectiveEventSeen={Boolean(game.firstObjectiveEventSeen[floor.finalFlag])}
          floor1StartStorySeen
          storyFlags={game.firstObjectiveEventSeen}
          onStoryEventSeen={(eventId) => { updateGame((current) => markUnit3Flag(current, eventId)); requestSave("storyCompleted", true); }}
          onCollectionRunReset={() => undefined}
          // Phase 3 hotfix: Unit 3 counts distinct correct question ids per floor (unit3Achievements.ts);
          // the Unit 2 per-run best (`floorBestCorrect`) is no longer written, so old saves keep their legacy value.
          onObjectiveAcquired={() => undefined}
          onBestCorrect={() => undefined}
          onQuestionCorrect={(questionId) => {
            const before = gameRef.current;
            const next = recordUnit3CorrectAnswer(before, floorId, questionId);
            if (next !== before) { commitGame(next); requestSave("itemAcquired"); }
          }}
          floorQuestStarted={game.questState[floor.questId] === "active" || game.questState[floor.questId] === "completed"}
          floorQuestStatus={game.questState[floor.questId] ?? "locked"}
          // Phase 6: a confirmed clear records the run's distinct correct answers for 소망 (saved before the camp).
          onFloorCleared={(runCorrect) => { updateGame((current) => floor.finish(recordUnit3HopeClear(current, floorId, runCorrect ?? 0))); requestSave("floorCleared", true); }}
          onDungeon10EndingStarted={() => undefined}
          onDungeon10EndingComplete={() => undefined}
        />;
      }
      default: return <TitleScreen
        onOpenSettings={() => setSettingsOpen(true)}
        hasSave={SaveManager.load().success}
        debugFloors={UNIT3_DEBUG_FLOORS}
        onOpenDungeonEditor={DUNGEON_EDITOR_ENABLED ? () => setEditorMode("open") : undefined}
        onDebugStart={(floorId, phase) => {
          const start = createUnit3DebugStart(floorId as Unit3DungeonFloorId, phase as Parameters<typeof createUnit3DebugStart>[1]);
          debugFloor7StartRef.current = start.floor7Start;
          debugFloor10StartRef.current = start.floor10Start;
          if (start.floor10Start) floor10HopeRef.current = start.floor10Start.hope ?? getHopeTotal(start.state);
          setSaveDebugSession(true); // from here every save goes to the debug session key only
          commitGame(start.state);
          startedAtRef.current = Date.now();
          debugFloorRunRef.current = start.floorRun;
          if (start.floorRun || start.enterDungeon) {
            dungeonFloorRef.current = floorId as Unit3DungeonFloorId; setDungeonFloorId(floorId as Unit3DungeonFloorId);
            setCurrentScreen("dungeon");
          } else setCurrentScreen("baseCamp");
        }}
        onContinue={() => {
          newGameStartedRef.current = false;
          const latest = SaveManager.load();
          const state = latest.success ? loadGameState(latest.data) : gameRef.current;
          commitGame(state);
          startedAtRef.current = Date.now();
          const next = resolveContinueScreen(state);
          if (next === "name") setNamePopupOpen(true);
          else if (next === "baseCamp" && state.unit3Floor10Checkpoint) {
            // Final release hotfix: a reload / closed browser during Phase 3 resumes at the beginning of Phase 3
            floor10HopeRef.current = state.unit3Floor10Checkpoint.hope;
            dungeonFloorRef.current = UNIT3_FLOOR10_ID; setDungeonFloorId(UNIT3_FLOOR10_ID); setCurrentScreen("dungeon");
          } else setCurrentScreen(next);
        }}
        onNewGame={() => {
          if (SaveManager.load().success && !window.confirm("기존 모험 기록이 있습니다.\n새로 시작하면 현재 기록이 초기화됩니다.\n\n새로 시작하시겠습니까?")) return;
          SaveManager.clear(); commitGame(createInitialGameSaveState());
          newGameStartedRef.current = true;
          startedAtRef.current = Date.now(); setNamePopupOpen(true);
        }} />;
    }
  })();
  // final release hotfix: the global sound toggle on every screen (placed clear of that screen's own top-right control)
  const soundTogglePlace = currentScreen === "title" ? "title" : currentScreen === "baseCamp" ? "camp"
    : currentScreen === "dungeon" && dungeonFloorId !== UNIT3_FLOOR4_ID && dungeonFloorId !== UNIT3_FLOOR7_ID && dungeonFloorId !== UNIT3_FLOOR10_ID ? "dungeon" : "stage";
  return <><OrientationHint />{editorMode !== "open" && <SoundToggle place={soundTogglePlace} />}<Suspense fallback={<div className="screen-loading" role="status">화면을 불러오는 중입니다.</div>}>{content}</Suspense>{editorMode === "testplay" && <>
    <div className="editor-testplay-badge">Test Play — 실제 저장·보상·소망에 반영되지 않습니다</div>
    <button type="button" className="editor-testplay-return" data-testid="editor-testplay-return" onClick={() => void leaveTestPlay()}>에디터로 돌아가기</button>
  </>}{namePopupOpen && <PlayerNamePopup onCancel={() => setNamePopupOpen(false)} onConfirm={(name) => {
    const nextPlayer = { ...gameRef.current.playerState, name };
    commitGame({ ...gameRef.current, playerState: nextPlayer });
    // Final release hotfix: a new game shows the headphone recommendation first, then the opening story
    setNamePopupOpen(false); requestSave("manual", true);
    if (newGameStartedRef.current) { newGameStartedRef.current = false; setHeadphoneNoticeOpen(true); } else setCurrentScreen("story");
  }} />}{headphoneNoticeOpen && <HeadphoneNotice onDone={() => { setHeadphoneNoticeOpen(false); setCurrentScreen("story"); }} />}{settingsOpen && <SaveManagementPanel currentData={snapshot} onImport={hydrate} onReset={reset} onClose={() => setSettingsOpen(false)} />}{saveMessage && <div className="save-toast" role="status" onClick={() => setSaveMessage("")}>{saveMessage}</div>}</>;
}

