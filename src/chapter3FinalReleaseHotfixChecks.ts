import { existsSync, readFileSync } from "node:fs";
import { createUnit3CampIdleStory, getUnit3CampIdleState, pickUnit3CampTalk, type CampIdleNpc, type CampIdleState, type CampQuestGiver } from "./data/chapter3/campIdleStories";
import { createDungeonRun } from "./game/dungeon/generation/floor1DungeonRuntime";
import { prepareFloorDungeonMap } from "./screens/DungeonScreen/DungeonScreen";
import { UNIT3_SCORED_QUESTIONS_PER_ATTEMPT, allocateDungeonRunQuestions, planUnit3RoomQuestionCounts } from "./game/dungeon/dungeonRunQuestionAllocator";
import { getUnit3StoryFloor } from "./game/chapter3/unit3StoryFloors";
import { UNIT3_FLOOR6_EVENT_ROOM_FLAGS } from "./game/chapter3/unit3Floor6";
import { drawUnit3Floor4Questions } from "./data/chapter3/floor4Questions";
import { drawUnit3Floor7Questions } from "./data/chapter3/floor7Questions";
import { UNIT3_FLOOR10_QUESTIONS, drawUnit3Floor10Questions } from "./data/chapter3/floor10Questions";
import { UNIT3_QUESTION_BANKS } from "./data/chapter3/unit3QuestionBank.generated";
import { questionTextKey, uniqueQuestions } from "./game/question/questionIdentity";
import { UNIT3_FLOOR4_DEFENSE } from "./game/chapter3/unit3Floor4";
import { HOPE_FLOOR_IDS, HOPE_MAX_TOTAL, HOPE_TARGET_QUESTIONS, getHopeFloorBestCorrect, getHopeTotal, hopeBestKey, hopeScaleKey, recordUnit3HopeClear } from "./game/hope/hopeSystem";
import { createInitialGameSaveState, applySaveDataToGameState, createSaveDataFromGameState } from "./save/saveStateAdapter";
import { gradeQuestion } from "./game/question/questionGrading";
import type { ShortAnswerQuestion } from "./types/question";
import { getItemDefinition } from "./game/inventory/itemDefinitions";
import { calculatePlayerMaxHp } from "./game/inventory/inventoryState";
import { getItemTooltipContent } from "./components/InventoryPopup";
import { HOPE_ENDING_THRESHOLDS } from "./game/hope/HopeGauge";
import { FLOOR10_CONFIG } from "./game/chapter3/floor10/floor10Config";
import { floor10EndingForHope } from "./game/chapter3/floor10/floor10Battle";
import { parseFloor10Checkpoint, type Floor10Checkpoint } from "./game/chapter3/floor10/floor10Checkpoint";
import { U4_SFX } from "./game/chapter3/floor4/Unit3Floor4Screen";
import { navigationLabelFromWorldDirection } from "./game/dungeon/navigation/dungeonNavigationLabelResolver";
import { resolveNormalCombat } from "./game/combat/normalCombatResolver";
import { resolveEliteCombat } from "./game/combat/eliteCombatResolver";
import { AUDIO_PREFS_KEY } from "./game/audioMaster";
import { DEBUG_SESSION_SAVE_KEY, LEGACY_MIGRATION_DONE_KEY, SAVE_STORAGE_KEYS } from "./save/saveConstants";
import { HEADPHONE_NOTICE_TEXT, HEADPHONE_NOTICE_TIMING } from "./components/HeadphoneNotice";

/** Final release hotfix — the 20 requested items (pure rules + source wiring). */
function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`[chapter3FinalReleaseHotfixChecks] ${message}`);
}
const src = (path: string) => readFileSync(`${process.cwd()}/src/${path}`, "utf8");

/* 1 · 2 — camp talks: only the giver offers / completes; everyone else waits; nothing changes progress */
function campTalkChecks() {
  const givers: Record<number, CampQuestGiver> = { 1: "deneb", 2: "deneb", 3: "kaiden", 4: "deneb", 5: "deneb", 6: "deneb", 7: "deneb", 8: "aron", 9: "kaiden" };
  const npcs: CampIdleNpc[] = ["deneb", "kaiden", "kaf", "luna", "aron", "theo"];
  for (const [floor, giver] of Object.entries(givers)) {
    for (const target of npcs) {
      const isGiver = target === giver;
      const offer = pickUnit3CampTalk({ target, questGiver: giver, questPhase: "notAccepted", finalOpen: false, needsHopeIntro: false });
      assert(isGiver ? offer.kind === "offer" : offer.kind === "idle" && offer.state === "waitGiver", `floor ${floor}: ${target} before acceptance (${JSON.stringify(offer)})`);
      const active = pickUnit3CampTalk({ target, questGiver: giver, questPhase: "active", finalOpen: false, needsHopeIntro: false });
      assert(active.kind === "idle" && active.state === "accepted", `floor ${floor}: ${target} after acceptance waits (no offer replay)`);
      const report = pickUnit3CampTalk({ target, questGiver: giver, questPhase: "readyToComplete", finalOpen: false, needsHopeIntro: false });
      assert(isGiver ? report.kind === "complete" : report.kind === "idle" && report.state === "report", `floor ${floor}: ${target} report`);
    }
  }
  assert(pickUnit3CampTalk({ target: "kaiden", questGiver: "deneb", questPhase: "notAccepted", finalOpen: false, needsHopeIntro: true }).kind === "idle", "카이든 never opens 데네브's Floor 1–2 offer (the old bug)");
  assert(pickUnit3CampTalk({ target: "deneb", questGiver: "deneb", questPhase: "notAccepted", finalOpen: false, needsHopeIntro: true }).kind === "hopeD2", "the 소망 explanation still precedes the Floor 2 offer");
  assert(pickUnit3CampTalk({ target: "deneb", questGiver: "kaiden", questPhase: "completed", finalOpen: true, needsHopeIntro: false }).kind === "offer10", "Floor 10 offer by 데네브");
  assert(pickUnit3CampTalk({ target: "kaiden", questGiver: "kaiden", questPhase: "completed", finalOpen: true, needsHopeIntro: false }).kind === "idle", "others wait once the final battle is open");
  const states: CampIdleState[] = ["waitGiver", "accepted", "report", "done", "final"];
  const texts = new Set<string>();
  for (const npc of npcs) for (const state of states) for (const giver of ["deneb", "kaiden", "aron"] as CampQuestGiver[]) {
    const story = createUnit3CampIdleStory(npc, state, giver);
    const steps = story.scenes.flatMap((scene) => scene.steps);
    assert(story.replayable && steps.length === 1 && steps[0].type === "dialogue" && story.onCompleteScreen === "baseCamp", `${npc}/${state}: one replayable line`);
    assert(!steps.some((step) => step.type === "checkpoint" || step.type === "choice"), `${npc}/${state}: no checkpoint / choice (progress never changes)`);
    texts.add(steps[0].type === "dialogue" ? steps[0].text : "");
  }
  for (const t of texts) assert(t && !/undefined|null/.test(t), `waiting line text (${t})`);
  assert(createUnit3CampIdleStory("deneb", "waitGiver", "kaiden").scenes[0].steps[0].type === "dialogue"
    && (createUnit3CampIdleStory("deneb", "waitGiver", "kaiden").scenes[0].steps[0] as { text: string }).text.startsWith("카이든이"), "particle after the giver name");
  assert((createUnit3CampIdleStory("aron", "waitGiver", "deneb").scenes[0].steps[0] as { text: string }).text.startsWith("데네브님께서"), "아론 adds 님");
  assert(getUnit3CampIdleState("completed", false, false) === "done", "done state");
  const camp = src("screens/Chapter3BaseCamp/Chapter3BaseCampScreen.tsx");
  assert(/pickUnit3CampTalk\(\{[\s\S]{0,200}target: npc, questGiver, questPhase, finalOpen: floor10Open/.test(camp) && !/UNIT3_KAF_BASE_TALK_STORY|UNIT3_FLOOR7_ARON_CAMP_STORY/.test(camp), "the camp uses the shared resolver; no copied scene lines replayed");
}

/* 3 · 5 — exactly 10 scored questions per attempt, no repeats */
function questionCountChecks() {
  const floors = ["unit3-floor-1", "unit3-floor-2", "unit3-floor-3", "unit3-floor-5", "unit3-floor-6", "unit3-floor-8", "unit3-floor-9"] as const;
  for (const floorId of floors) {
    const floor = getUnit3StoryFloor(floorId)!;
    for (const replay of [false, true]) {
      for (let i = 0; i < 25; i += 1) {
        const run = createDungeonRun(floorId as never, `release-check-${floorId}-${i}`);
        const map = prepareFloorDungeonMap(run.map, floorId as never, run.seed);
        const flags: Record<string, boolean> = {};
        if (replay) [...floor.storyFlags, ...Object.values(floor.flags), ...(floorId === "unit3-floor-6" ? UNIT3_FLOOR6_EVENT_ROOM_FLAGS : [])].forEach((flag) => { flags[flag as string] = true; });
        const resolved = new Set(Object.values(floor.applyProgress(map, {}, flags)).filter((entry) => entry.eventCompleted).map((entry) => entry.roomId));
        const assignments = allocateDungeonRunQuestions(map, run.seed, floorId, resolved);
        const asked = Object.entries(assignments).filter(([roomId]) => !resolved.has(roomId)).flatMap(([, questions]) => questions);
        assert(asked.length === UNIT3_SCORED_QUESTIONS_PER_ATTEMPT, `${floorId} ${replay ? "later" : "first"} attempt ${i}: ${asked.length} questions`);
        assert(new Set(asked.map((q) => q.id)).size === asked.length && new Set(asked.map(questionTextKey)).size === asked.length, `${floorId}: no question twice in one attempt`);
        assert(Object.entries(assignments).every(([roomId, list]) => resolved.has(roomId) || list.length >= 1), `${floorId}: every fight asks at least one question`);
      }
    }
  }
  // the planner: too many / too few
  const room = (id: string, type: "combat" | "elite" | "trap", isRequired = false) => ({ id, type, isRequired }) as never;
  const many = planUnit3RoomQuestionCounts([room("a", "elite", true), room("b", "elite", true), room("c", "elite", true), room("d", "combat", true), room("e", "combat"), room("f", "combat"), room("g", "trap")]);
  assert(Object.values(many).reduce((s, v) => s + v, 0) === 10 && many.g === 1 && Object.values(many).every((v) => v >= 1), `Floor 6-like layout → 10 (${JSON.stringify(many)})`);
  const few = planUnit3RoomQuestionCounts([room("a", "elite", true), room("b", "combat", true), room("c", "combat"), room("d", "trap")]);
  assert(Object.values(few).reduce((s, v) => s + v, 0) === 10 && few.d === 1, `Floor 3-like layout → 10 (${JSON.stringify(few)})`);
  // Floors 4 · 7 · 10
  assert(UNIT3_FLOOR4_DEFENSE.total === 10 && drawUnit3Floor4Questions().length === 10, "Floor 4: 10 questions");
  assert(drawUnit3Floor7Questions().length === 10, "Floor 7: 10 questions");
  for (let i = 0; i < 20; i += 1) {
    const list = drawUnit3Floor10Questions(25);
    assert(list.length === 25 && new Set(list.map((q) => q.id)).size === 25 && new Set(list.map(questionTextKey)).size === 25, "Floor 10: 25 different questions over the three phases");
  }
  assert(uniqueQuestions(UNIT3_FLOOR10_QUESTIONS).length === UNIT3_FLOOR10_QUESTIONS.length, "Floor 10 pool deduplicated");
  for (const [floorId, bank] of Object.entries(UNIT3_QUESTION_BANKS)) {
    assert(uniqueQuestions(bank).length === bank.length && bank.length >= 15, `${floorId}: ${bank.length} distinct questions (≥ 15, no duplicate entries)`);
  }
  // combat resolvers accept the per-room counts
  assert(resolveNormalCombat([true]).outcome === "perfectVictory" && resolveNormalCombat([true, false, true]).outcome === "enemyEscaped" && resolveNormalCombat([true, true]).enemyAttackCount === 1, "normal fights of 1–3 questions");
  assert(resolveEliteCombat({ answers: [{ isCorrect: true }, { isCorrect: true }] }, 2).result === "perfectVictory" && resolveEliteCombat({ answers: [{ isCorrect: true }, { isCorrect: true }, { isCorrect: false }] }).result === "enemyEscaped", "elite fights of 2 / 3 questions");
}

/* 3 · 6 — one point per correct answer, max 10 per floor, 90 in all; bests only rise; old Floor 4 bests not inflated */
function hopeChecks() {
  assert(HOPE_FLOOR_IDS.every((id) => HOPE_TARGET_QUESTIONS[id] === 10) && HOPE_MAX_TOTAL === 90, "10 per floor, 90 total");
  let s = createInitialGameSaveState();
  for (const id of HOPE_FLOOR_IDS) s = recordUnit3HopeClear(s, id, 10);
  assert(getHopeTotal(s) === 90, "a perfect Floor 1–9 playthrough = 90 / 90");
  s = recordUnit3HopeClear(createInitialGameSaveState(), "unit3-floor-2", 8);
  assert(getHopeFloorBestCorrect(s, "unit3-floor-2") === 8, "first clear 8/10");
  assert(recordUnit3HopeClear(s, "unit3-floor-2", 6) === s, "a lower score never overwrites");
  s = recordUnit3HopeClear(s, "unit3-floor-2", 10);
  assert(getHopeFloorBestCorrect(s, "unit3-floor-2") === 10 && recordUnit3HopeClear(s, "unit3-floor-2", 12) === s && getHopeTotal(s) === 10, "improves to 10, never past it");
  const legacy = { ...createInitialGameSaveState(), floorBestCorrect: { [hopeBestKey("unit3-floor-4")]: 11 } };
  assert(getHopeFloorBestCorrect(legacy, "unit3-floor-4") === 9, "old Floor 4 best 11/12 reads as the 9 it was worth (not raised to 10)");
  const raised = recordUnit3HopeClear(legacy, "unit3-floor-4", 10);
  assert(getHopeFloorBestCorrect(raised, "unit3-floor-4") === 10 && raised.floorBestCorrect[hopeScaleKey("unit3-floor-4")] === 10, "a new 10/10 clear on the new scale");
  assert(recordUnit3HopeClear(legacy, "unit3-floor-4", 9) === legacy, "an equal new score leaves the old best");
  const camp = src("screens/Chapter3BaseCamp/Chapter3BaseCampScreen.tsx");
  assert(camp.includes("getHopeFloorBestCorrect(game, floorId)") && camp.includes('{score ?? "최종 결전"}'), "floor buttons show the best x/10 (Floor 10: no score)");
  assert(/\.chapter3-floor-score \{[^}]*white-space: nowrap/.test(src("styles/chapter3.css")), "score never wraps");
}

/* 4 — equivalent short answers, nothing looser */
function answerChecks() {
  const q = (accepted: string[]): ShortAnswerQuestion => ({ id: "t", lessonId: "t", tags: [], type: "shortAnswer", prompt: "?", acceptedAnswers: accepted, explanation: "" } as unknown as ShortAnswerQuestion);
  const ok = (accepted: string[], answer: string) => gradeQuestion(q(accepted), answer);
  assert(ok(["윤봉길"], "윤봉길 의사") && ok(["윤봉길"], " 윤봉길의사 ") && ok(["김좌진"], "김좌진 장군") && ok(["유관순"], "유관순 열사"), "name + title accepted");
  assert(ok(["윤봉길 의사"], "윤봉길"), "title optional both ways");
  assert(ok(["1950년"], "1950") && ok(["1950"], "1950년") && ok(["1919년", "1919"], "1919 년"), "year with / without 년");
  assert(!ok(["윤봉길"], "윤봉길 장군") && !ok(["김좌진"], "김좌진 의사") && !ok(["윤봉길"], "윤봉") && !ok(["윤봉길"], "윤봉길입니다") && !ok(["윤봉길"], "이봉창 의사"), "wrong title / partial / sentence / other person rejected");
  assert(!ok(["1950년"], "1951") && !ok(["1950년"], "195") && !ok(["1950년"], "1950년대"), "wrong / incomplete years rejected");
  assert(ok(["헌병 경찰", "헌병경찰제"], "헌병경찰") && ok(["8, 15", "8 15"], "8·15"), "existing alternatives kept");
}

/* 7 — the three ending boundaries on the gauge come from the ending config */
function gaugeChecks() {
  const E = FLOOR10_CONFIG.endings;
  assert(HOPE_ENDING_THRESHOLDS.join() === [E.bMin, E.cMin, E.dMin].join() && HOPE_ENDING_THRESHOLDS.length === 3, "markers = A|B, B|C, C|D boundaries");
  assert(floor10EndingForHope(E.bMin - 1) === "A" && floor10EndingForHope(E.bMin) === "B" && floor10EndingForHope(E.cMin) === "C" && floor10EndingForHope(E.dMin) === "D", "boundaries match the endings");
  const gauge = src("game/hope/HopeGauge.tsx");
  assert(/left: `\$\{Math\.max\(0, Math\.min\(1, threshold \/ max\)\) \* 100\}%`/.test(gauge) && gauge.includes('value >= threshold ? "is-passed"'), "position = value / 90; passed state");
}

/* 8 · 9 · 10 — minimap, tap-to-move, direction pad */
function navigationChecks() {
  const minimap = src("components/DungeonMinimap.tsx");
  const dungeon = src("screens/DungeonScreen/DungeonScreen.tsx");
  const css = src("styles/chapter3.css");
  assert(!/has-marker:not\(\.is-resolved\) rect \{ fill: #e9c46a/.test(css) && /is-unvisited rect \{ fill: rgba\(20, 20, 26/.test(css), "event rooms are not pre-filled; unvisited rooms neutral");
  assert(minimap.includes('visited ? "is-visited" : "is-unvisited"') && minimap.includes("dungeon-minimap-here"), "visited filled; current marked");
  assert(/selectableRoomIds=\{movementChoicesOpen && dungeonMode === "exploration" \? availableConnections\.map\(\(route\) => route\.targetRoomId\) : \[\]\}/.test(dungeon), "only rooms joined to the current one, only when moving is allowed");
  assert(/onSelectRoom=\{\(roomId\) => \{[\s\S]{0,160}if \(route\) moveToConnectedRoom\(route\);/.test(dungeon), "the same move function (its locks / gates)");
  assert(/const movementChoicesOpen = movementPanelVisible && finalGateDialogueStep === null && failureState === "none" && !exitConfirmOpen && objectiveEvent === null && !activeCombatRoomId;/.test(dungeon), "disabled in combat / dialogue / failure");
  assert(navigationLabelFromWorldDirection("north") === "forward" && navigationLabelFromWorldDirection("west") === "left" && navigationLabelFromWorldDirection("east") === "right" && navigationLabelFromWorldDirection("south") === "back", "labels follow the camera's facing");
  assert(/grid-template-areas: "\. forward \." "left \. right" "\. back \.";/.test(css) && dungeon.includes("dungeon-direction-button is-${route.direction}"), "direction pad cells");
}

/* 11 — 빼앗긴 땅문서 */
function itemChecks() {
  const deed = getItemDefinition("decor-taken-land-deed")!;
  const base = calculatePlayerMaxHp({ items: {}, equippedItemIds: { weaponSkin: null, armor: null } });
  assert(deed.equipmentStats?.maxHpBonus === 5 && calculatePlayerMaxHp({ items: { "decor-taken-land-deed": 1 }, equippedItemIds: { weaponSkin: null, armor: "decor-taken-land-deed" } }) === base + 5, "equipped: max HP +5");
  assert(getItemTooltipContent(deed).includes("최대체력 +5"), "tooltip shows the stat");
  const state = createInitialGameSaveState();
  const equipped = { ...state, inventoryState: { items: { ...state.inventoryState.items, "decor-taken-land-deed": 1 }, equippedItemIds: { ...state.inventoryState.equippedItemIds, armor: "decor-taken-land-deed" } } };
  assert(applySaveDataToGameState(createSaveDataFromGameState(equipped)).playerState.maxHp === base + 5, "save / load rebuilds the bonus");
}

/* 12 · 13 · 14 — removed SFX / VFX */
function removalChecks() {
  assert(!Object.keys(U4_SFX).some((key) => key.startsWith("declaration")) && !existsSync(`${process.cwd()}/public/assets/audio/sfx/unit3-f4/declaration-01.mp3`) && !existsSync(`${process.cwd()}/public/assets/audio/sfx/unit3-f4/declaration-02.mp3`), "정재용 voice SFX gone (files only used there)");
  assert(!/declaration-0[12]\.mp3|sfx\("declaration/.test(src("game/chapter3/floor4/Unit3Floor4Screen.tsx")), "no reference left");
  assert(!/door: true/.test(src("game/chapter3/floor4/Unit3Floor4Screen.tsx")), "Floor 4 final alley: no record-door portal VFX");
  const ending = src("game/chapter3/floor10/Floor10Ending.tsx");
  assert(/setCommon\("dissolve"\);\s*sfx\("bossDissolve"\);/.test(ending) && !/setCommon\("sky"\);\s*sfx\("nameRise"/.test(ending) && /sfx\("nameRise", \{ level: 0\.25 \}\)/.test(ending), "boss disappearance: no 「또로롱」 chime (the file still plays in the name scene)");
}

/* 15 · 16 · 17 — checkpoint, viewed events, save */
function saveChecks() {
  const cp: Floor10Checkpoint = { version: 1, phase: 3, hp: 33, maxHp: 60, revivesUsed: 1, lastReviveAlly: "luna", answeredTotal: 15, correctTotal: 11, potions: { small: 2, medium: 1 },
    questionIds: drawUnit3Floor10Questions(25).map((q) => q.id), hope: 63, equipped: { weaponSkin: "weapon-wooden-wand", armor: null } };
  const state = { ...createInitialGameSaveState(), unit3Floor10Checkpoint: cp };
  const round = applySaveDataToGameState(JSON.parse(JSON.stringify(createSaveDataFromGameState(state))));
  assert(JSON.stringify(round.unit3Floor10Checkpoint) === JSON.stringify(cp), "checkpoint survives save / load");
  assert(applySaveDataToGameState(createSaveDataFromGameState(createInitialGameSaveState())).unit3Floor10Checkpoint === null && createInitialGameSaveState().unit3Floor10Checkpoint === null, "no checkpoint in a new game / old save");
  assert(parseFloor10Checkpoint({ ...cp, phase: 2 }) === null && parseFloor10Checkpoint({ ...cp, hp: 0 }) === null && parseFloor10Checkpoint({ ...cp, questionIds: [cp.questionIds[0], cp.questionIds[0]] }) === null && parseFloor10Checkpoint("x") === null, "malformed checkpoints dropped");
  const screen = src("game/chapter3/floor10/Unit3Floor10Screen.tsx");
  assert((screen.match(/reachPhase3Checkpoint\(\);/g) ?? []).length === 2, "written only where Phase 3 begins (played / skipped)");
  assert(/if \(cp\) \{[\s\S]{0,200}commitBattle\(checkpointBattle\(cp\)\);[\s\S]{0,360}const start = checkpointPotionsRef\.current \?\? cp\.potions;\s*setPotions\(\{ \.\.\.start \}\)/.test(screen) && /if \(checkpointRef\.current\) startFromCheckpoint\(\);\s*else void startBattleFromSkip\(\);/.test(screen), "a defeat in Phase 3 restarts at Phase 3 with the checkpoint state; before it, at Phase 1");
  assert(/if \(!debugStart && checkpointRef\.current\) \{ startFromCheckpoint\(\); return; \}/.test(screen), "entering again resumes at Phase 3");
  const app = src("app/App.tsx");
  assert(/recordUnit3Floor10Clear\(current, ending\), unit3Floor10Checkpoint: null/.test(app) && /state\.unit3Floor10Checkpoint\) \{[\s\S]{0,260}setDungeonFloorId\(UNIT3_FLOOR10_ID\)/.test(app), "cleared on success; a reload resumes Phase 3");
  assert(app.includes('floor7StartStory: "unit3-floor-7:start-story-seen"') && app.includes('floor10Encounter: "unit3-floor-10:encounter-seen"'), "viewed-scene flags (Floor 7 hideout story, Floor 10 encounter)");
  assert(/if \(storySeenRef\.current\) \{ toEscortStart\(\); void runEscortIntro\(\); \}/.test(src("game/chapter3/floor7/Unit3Floor7Screen.tsx")), "Floor 7 retry starts at the escort once the story was watched");
  assert(![...Object.values(SAVE_STORAGE_KEYS), LEGACY_MIGRATION_DONE_KEY, DEBUG_SESSION_SAVE_KEY].includes(AUDIO_PREFS_KEY), "audio preference stored apart from the save");
}

/* 18 · 19 · 20 */
function presentationChecks() {
  const css = src("game/chapter3/floor10/unit3Floor10.css");
  assert(/\.u3f10-credit, \.u3f10-credit-title, \.u3f10-protagonist, \.u3f10-thanks p, \.u3f10-world p, \.u3f10-epilogue-caption, \.u3f10-bubble \{\s*word-break: keep-all;/.test(css), "credits wrap at eojeol boundaries");
  assert(HEADPHONE_NOTICE_TEXT === "더 나은 플레이 경험을 위해 이어폰 또는 헤드폰 착용을 권장합니다." && HEADPHONE_NOTICE_TIMING.holdMs === 3000, "headphone notice text / 3 s hold");
  const app = src("app/App.tsx");
  assert(/if \(newGameStartedRef\.current\) \{ newGameStartedRef\.current = false; setHeadphoneNoticeOpen\(true\); \} else setCurrentScreen\("story"\);/.test(app) && /onContinue=\{\(\) => \{\s*newGameStartedRef\.current = false;/.test(app), "notice for 새로 시작하기 only");
  assert(src("main.tsx").includes("installAudioMaster();") && app.includes("<SoundToggle place={soundTogglePlace} />"), "global mute installed before anything plays; toggle on every screen");
}

export function runChapter3FinalReleaseHotfixChecks() {
  campTalkChecks();
  questionCountChecks();
  hopeChecks();
  answerChecks();
  gaugeChecks();
  navigationChecks();
  itemChecks();
  removalChecks();
  saveChecks();
  presentationChecks();
}
