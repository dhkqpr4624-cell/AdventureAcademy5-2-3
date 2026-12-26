import { createInitialGameSaveState, createSaveDataFromGameState, applySaveDataToGameState, type GameSaveState } from "./save/saveStateAdapter";
import { completeChapter3Intro } from "./app/chapter3Flow";
import { createDungeonRun } from "./game/dungeon/generation/floor1DungeonRuntime";
import { getItemDefinition } from "./game/inventory/itemDefinitions";
import { getItemQuantity } from "./game/inventory/inventoryState";
import { findCartRoomId, markUnit3Flag } from "./game/chapter3/unit3Floor1";
import {
  UNIT3_FLOOR5_FLAGS, UNIT3_FLOOR5_ID, UNIT3_FLOOR5_MONSTER_IDS, UNIT3_FLOOR5_QUEST_ID, UNIT3_FLOOR5_REWARD, UNIT3_FLOOR5_STORY_ROOM_IDS,
  acceptUnit3Floor5Quest, completeUnit3Floor5Quest, finishUnit3Floor5Run, getUnit3Floor5QuestPhase, getUnit3Floor5StoryGate, prepareUnit3Floor5Map, getUnit3Floor5EliteRoomIds,
  getUnit3Floor5NextStoryIndex, getUnit3Floor5RoomCompletionFlags, isUnit3Floor5EventRoomDone,
} from "./game/chapter3/unit3Floor5";
import { UNIT3_FINAL_GATE_STORY, getUnit3StoryFloor } from "./game/chapter3/unit3StoryFloors";
import { canEnterFinalRoom, canEnterFinalRoomAfterFullExploration, getUnexploredRoomIds } from "./game/dungeon/dungeonExplorationResolver";
import { completeUnit3QuestWithSpecialReward, getUnit3FloorAchievement } from "./game/chapter3/unit3Achievements";
import { UNIT3_FLOOR5_QUESTIONS_ARE_INTERIM } from "./data/chapter3/floor5Questions";
import { UNIT3_FLOOR5_ACTORS, UNIT3_FLOOR5_ALL_STORIES, UNIT3_FLOOR5_CUE_PREFIX, UNIT3_FLOOR5_STORY_ROOM_STORIES, UNIT3_HOPE_D2_INTRO_STORY, UNIT3_HOPE_SPOTLIGHT_END_CHECKPOINT } from "./data/chapter3/floor5Stories";
import { createUnit3DebugStart } from "./debug/unit3DebugStart";
import { getMonsterVisualDefinition } from "./game/monster/monsterDefinitions";
import {
  HOPE_INTRO_FLAG, HOPE_MAX_TOTAL, HOPE_SHOWN_KEY, floorHopeFromCorrect, getFloorHope, getHopeTotal, hopeBestKey, markHopeShown, needsHopeD2Intro, HOPE_D2_INTRO_FLAG,
  planHopeArrival, recordUnit3HopeClear,
} from "./game/hope/hopeSystem";
import { UNIT3_FLOOR5_STAGE_PHASES } from "./game/chapter3/Unit3Floor5Stage";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`[chapter3Phase6Checks] ${message}`);
}

const base = (): GameSaveState => completeChapter3Intro({ ...createInitialGameSaveState(), playerState: { ...createInitialGameSaveState().playerState, name: "별" } });

function hopeChecks() {
  // the one conversion
  assert([[6, 10], [8, 10], [9, 12], [11, 12], [12, 12], [0, 10], [15, 10]].map(([c, t]) => floorHopeFromCorrect(c, t)).join() === "6,8,7,9,10,0,10", "10 / 12 question conversion");
  assert(HOPE_MAX_TOTAL === 90, "max 90");
  let s = base();
  for (let n = 1; n <= 9; n += 1) s = recordUnit3HopeClear({ ...s, clearedFloorIds: [...s.clearedFloorIds, `unit3-floor-${n}`] }, `unit3-floor-${n}`, 99);
  assert(getHopeTotal(s) === 90, "all floors perfect = 90 (capped per floor)");
  // only the improvement counts; lower / equal never changes anything; same record never stacks
  s = base();
  s = recordUnit3HopeClear(s, UNIT3_FLOOR5_ID, 6);
  assert(getFloorHope(s, UNIT3_FLOOR5_ID) === 6 && getHopeTotal(s) === 6, "first clear 6/10 → 6");
  const before = s;
  assert(recordUnit3HopeClear(s, UNIT3_FLOOR5_ID, 6) === before && recordUnit3HopeClear(s, UNIT3_FLOOR5_ID, 4) === before, "equal / lower: unchanged");
  s = recordUnit3HopeClear(s, UNIT3_FLOOR5_ID, 8);
  assert(getHopeTotal(s) === 8, "6 → 8: +2 only");
  s = recordUnit3HopeClear(s, "unit3-floor-4", 9);
  // final release hotfix: Floor 4 asks 10 questions now (one correct answer = one point)
  assert(getFloorHope(s, "unit3-floor-4") === 9 && getHopeTotal(s) === 17, "Floor 4 (10 questions): 9 → 9");
  assert(recordUnit3HopeClear(s, "floor-3", 10) === s && recordUnit3HopeClear(s, UNIT3_FLOOR5_ID, Number.NaN) === s, "Unit 2 floors / bad counts ignored");
  // failure / abandon: no call happens (App records only in onFloorCleared / Floor 4 onCleared) — nothing else writes it
  // absorb plan: animation only for a rise since the last shown total; never again after it is marked
  let camp = markHopeShown(base(), 0);
  camp = recordUnit3HopeClear(camp, UNIT3_FLOOR5_ID, 7);
  const plan = planHopeArrival(camp);
  assert(plan.animate && plan.from === 0 && plan.to === 7, "rise → animate 0 → 7");
  camp = markHopeShown(camp, plan.to);
  assert(!planHopeArrival(camp).animate && planHopeArrival(camp).to === 7, "same increase never replays (reload / re-entry)");
  assert(!planHopeArrival(recordUnit3HopeClear(camp, UNIT3_FLOOR5_ID, 5)).animate, "no rise (lower retry) → no orb");
  // the shown / best values survive the save round trip (Unit 3 save namespace, schema unchanged)
  const round = applySaveDataToGameState(createSaveDataFromGameState(camp));
  assert(round.floorBestCorrect[hopeBestKey(UNIT3_FLOOR5_ID)] === 7 && round.floorBestCorrect[HOPE_SHOWN_KEY] === 7 && getHopeTotal(round) === 7, "hope data saved / loaded");
  // older saves: never shown → set without animation; a recorded per-run best of a CLEARED floor counts, nothing is estimated
  const legacy: GameSaveState = { ...base(), clearedFloorIds: ["unit3-floor-1", "unit3-floor-2"], floorBestCorrect: { "unit3-floor-1": 8, "unit3-floor-3": 9 } };
  assert(getHopeTotal(legacy) === 8 && !planHopeArrival(legacy).animate && planHopeArrival(legacy).to === 8, "legacy: F1 best 8 → 8, F2 cleared w/o record → 0, F3 not cleared → 0, no replayed animation");
  // explanation (hotfix): once, right before the first Dungeon 2 offer; never after D2 started/completed; 0 소망 too
  assert(needsHopeD2Intro(base(), "notAccepted") && !needsHopeD2Intro(markUnit3Flag(base(), HOPE_D2_INTRO_FLAG), "notAccepted")
    && !needsHopeD2Intro(base(), "active") && !needsHopeD2Intro(base(), "readyToComplete") && !needsHopeD2Intro(base(), "completed")
    && !needsHopeD2Intro(base(), "locked"), "hope explanation once before the Dungeon 2 offer, never retroactive");
  const d2Steps = UNIT3_HOPE_D2_INTRO_STORY.scenes.flatMap((scene) => scene.steps);
  const d2Texts = d2Steps.flatMap((step) => "text" in step && typeof step.text === "string" ? [step.text] : []);
  assert(d2Texts[0] === "그나저나, 이것은..?" && d2Texts.filter((text) => text.includes("<blue><b>던전 안에서 맞힌 문제 개수</b></blue>")).length === 1
    && d2Steps.some((step) => step.type === "checkpoint" && (step as { checkpointId: string }).checkpointId === UNIT3_HOPE_SPOTLIGHT_END_CHECKPOINT), "D2 hope script: first line, one blue bold phrase, spotlight end");
}

function floor5Checks() {
  // map: rescue room = mandatory 먹물 fight right after the start; story rooms dialogue-only; elite = 추격병, required
  for (let n = 0; n < 6; n += 1) {
    const run = createDungeonRun(UNIT3_FLOOR5_ID as Parameters<typeof createDungeonRun>[0], `p6-${n}`);
    const map = prepareUnit3Floor5Map(run.map, run.seed);
    const rescue = map.rooms.find((room) => room.id === findCartRoomId(map))!;
    assert(rescue.type === "combat" && rescue.combatConfig?.monsterId === UNIT3_FLOOR5_MONSTER_IDS.ink && rescue.isRequired, "rescue room: 검열의 먹물");
    assert(UNIT3_FLOOR5_STORY_ROOM_IDS.every((id) => map.rooms.find((room) => room.id === id)?.type === "empty"), "story rooms: dialogue only");
    const elites = map.rooms.filter((room) => room.type === "elite");
    assert(elites.length >= 1 && elites.every((room) => room.eliteConfig?.monsterId === UNIT3_FLOOR5_MONSTER_IDS.pursuer && room.isRequired), "elite 일제 추격병, required");
    assert(map.rooms.filter((room) => room.type === "combat").every((room) => [UNIT3_FLOOR5_MONSTER_IDS.ink, UNIT3_FLOOR5_MONSTER_IDS.sunsa].includes(room.combatConfig!.monsterId as never)), "normal monsters: 먹물 / 순사");
    // hotfix: rooms in any order, stories always 1 → 2 → (elite) 3
    const progress = Object.fromEntries(map.rooms.map((room) => [room.id, { roomId: room.id, eventCompleted: false }]));
    let flags: Record<string, boolean> = {};
    assert(getUnit3Floor5StoryGate(0, flags, map, progress) !== null, "story 1 waits for the rescue");
    flags = { [UNIT3_FLOOR5_FLAGS.liaisonRescue]: true };
    assert(getUnit3Floor5StoryGate(0, flags, map, progress) === null, "story 1 open after the rescue");
    // visit C → A → B: stories 1, 2, 3; a done room is never replayed
    const sim = { ...flags };
    const visit = (roomIndex: number) => {
      if (isUnit3Floor5EventRoomDone(sim, roomIndex)) return -1;
      const story = getUnit3Floor5NextStoryIndex(sim);
      getUnit3Floor5RoomCompletionFlags(sim, roomIndex).forEach((flag) => { sim[flag] = true; });
      sim[UNIT3_FLOOR5_FLAGS[`story${story + 1}` as "story1"]] = true;
      return story;
    };
    assert(visit(2) === 0 && visit(2) === -1 && visit(0) === 1 && visit(1) === 2 && getUnit3Floor5NextStoryIndex(sim) === -1, "C → A → B plays 물산장려 → 봉오동 → 청산리, no replay");
    // an old save (story 1 done in room A, no room flags) keeps room A done when the next room is used
    const old: Record<string, boolean> = { ...flags, [UNIT3_FLOOR5_FLAGS.story1]: true };
    assert(isUnit3Floor5EventRoomDone(old, 0) && !isUnit3Floor5EventRoomDone(old, 2) && getUnit3Floor5RoomCompletionFlags(old, 2).length === 2, "legacy room mapping kept");
    flags = { ...flags, [UNIT3_FLOOR5_FLAGS.story1]: true, [UNIT3_FLOOR5_FLAGS.story2]: true };
    assert(getUnit3Floor5StoryGate(2, flags, map, progress)?.includes("추격병"), "story 3 waits for the elite");
    const won = { ...progress, [elites[0].id]: { roomId: elites[0].id, eventCompleted: true } };
    assert(getUnit3Floor5StoryGate(2, flags, map, won) === null, "story 3 open after the elite");
    const floor = getUnit3StoryFloor(UNIT3_FLOOR5_ID)!;
    const markers = floor.minimapMarkers!(map, flags, progress);
    assert(UNIT3_FLOOR5_STORY_ROOM_IDS.every((id) => markers[id].label === "?" && markers[id].locked) && markers[findCartRoomId(map)]?.label === "!" && markers[elites[0].id]?.label === "⚔", "minimap: one plain event marker, rescue / elite kept");
  }
  // completed story rooms are resolved by flags (no replay), post-event talk never due
  const floor = getUnit3StoryFloor(UNIT3_FLOOR5_ID)!;
  assert(floor.flags.postEventTalk === UNIT3_FLOOR5_FLAGS.story3 && floor.storyRoomExtraFlags?.[2]?.includes(UNIT3_FLOOR5_FLAGS.erasedRecordKept), "no post-event talk; record kept with story 3");
  assert(!UNIT3_FLOOR5_QUESTIONS_ARE_INTERIM, "supplied questions (hotfix 4)");
  assert(Object.values(UNIT3_FLOOR5_MONSTER_IDS).every((id) => getMonsterVisualDefinition(id).image.includes("floor5/monsters/")), "monster art");
  // script stage phases exist; stories used in order
  const phases = UNIT3_FLOOR5_ALL_STORIES.flatMap((story) => story.scenes.flatMap((scene) => scene.steps)).filter((step) => step.type === "setStagePhase").map((step) => (step as { phase: string }).phase);
  assert(phases.every((phase) => UNIT3_FLOOR5_STAGE_PHASES[phase]), `stage phases defined (${phases.filter((p) => !UNIT3_FLOOR5_STAGE_PHASES[p]).join()})`);
  assert(UNIT3_FLOOR5_STORY_ROOM_STORIES.length === 3, "three story rooms");
  // hotfix SFX: the two victory cheers are gone (the battle-start cheers stay); gunfire cues are one-shots
  const cues = (index: number) => UNIT3_FLOOR5_STORY_ROOM_STORIES[index].scenes.flatMap((scene) => scene.steps)
    .flatMap((step) => step.type === "checkpoint" ? [(step as { checkpointId: string }).checkpointId.replace(UNIT3_FLOOR5_CUE_PREFIX, "")] : []);
  assert(cues(1).join() === "gunfire-start,cheer,gunfire-stop" && cues(2).join() === "gunfire-start,footsteps,cheer,gunfire-fade,gunfire-stop,faint-voice", `floor 5 cues (${cues(1)} | ${cues(2)})`);
  // quest: offered after Floor 4, ② does nothing, ① opens Floor 5; report once
  const early = createUnit3DebugStart(UNIT3_FLOOR5_ID, "early").state;
  assert(getUnit3Floor5QuestPhase(early) === "notAccepted" && !early.floorUnlockState.unlockedFloorIds.includes(UNIT3_FLOOR5_ID), "debug 5층 초반: Floors 1–4 done, quest offered");
  assert(early.floorBestCorrect[HOPE_SHOWN_KEY] === getHopeTotal(early) && early.firstObjectiveEventSeen[HOPE_INTRO_FLAG] === true, "debug 초반: hope shown (session save only)");
  const accepted = acceptUnit3Floor5Quest(early);
  assert(accepted.floorUnlockState.unlockedFloorIds.includes(UNIT3_FLOOR5_ID) && acceptUnit3Floor5Quest(accepted) === accepted, "accept opens Floor 5 once");
  const late = createUnit3DebugStart(UNIT3_FLOOR5_ID, "late");
  const lf = late.state.firstObjectiveEventSeen;
  assert(late.floorRun && lf[UNIT3_FLOOR5_FLAGS.liaisonRescue] && lf[UNIT3_FLOOR5_FLAGS.story2] && !lf[UNIT3_FLOOR5_FLAGS.story3] && !lf[UNIT3_FLOOR5_FLAGS.finalStory], "debug 5층 후반: rescue + 1·2 done");
  const unresolved = Object.values(late.floorRun!.roomProgress).filter((p) => !p.eventCompleted).map((p) => p.roomId);
  assert(unresolved.includes(UNIT3_FLOOR5_STORY_ROOM_IDS[2]) && unresolved.length >= 3, "debug 후반: elite, story 3, final room ahead");
  let done = finishUnit3Floor5Run(recordUnit3HopeClear(late.state, UNIT3_FLOOR5_ID, 8));
  assert(getUnit3Floor5QuestPhase(done) === "readyToComplete" && done.clearedFloorIds.includes(UNIT3_FLOOR5_ID), "finish → report ready");
  const gold = done.playerState.gold, potions = getItemQuantity(done.inventoryState, "potion-small");
  done = completeUnit3QuestWithSpecialReward(done, UNIT3_FLOOR5_ID, completeUnit3Floor5Quest);
  assert(done.playerState.gold === gold + 10 && getItemQuantity(done.inventoryState, "potion-small") === potions + 2 && done.achievementReceived["achievement-unit3-road-beyond-border"], "reward 10 G + 2 potions + achievement");
  assert(completeUnit3QuestWithSpecialReward(done, UNIT3_FLOOR5_ID, completeUnit3Floor5Quest) === done && done.questState[UNIT3_FLOOR5_QUEST_ID] === "completed", "no second report");
  // Phase 7: the Floor 5 special reward is 독립군의 군복 (armor, max HP +10 — Unit 2's Floor 5 armor rule); the rifle
  // keeps its assets but no longer carries any critical bonus
  const uniform = getItemDefinition(UNIT3_FLOOR5_REWARD.weaponItemId)!;
  const rifle = getItemDefinition("weapon-independence-rifle")!;
  assert(getUnit3FloorAchievement(UNIT3_FLOOR5_ID)?.requiredCorrect === 7 && uniform.type === "armor" && uniform.equipmentStats?.maxHpBonus === 10
    && uniform.description === "만주에서 나라의 독립을 위해 싸운 독립군의 군복. (최대 체력 +10)" && !rifle.equipmentStats?.criticalChanceBonus, "독립군의 군복 (+10), rifle without crit");
}

/** Phase 6 Hotfix 2: final room only after full exploration on every Unit 3 room-exploration floor; F5 portraits. */
function hotfix2Checks() {
  const floors = ["unit3-floor-1", "unit3-floor-2", "unit3-floor-3", UNIT3_FLOOR5_ID];
  for (const floorId of floors) {
    const floor = getUnit3StoryFloor(floorId);
    assert(floor !== null, `${floorId}: room-exploration story floor (final gate applies)`);
    for (let n = 0; n < 4; n += 1) {
      const run = createDungeonRun(floorId as Parameters<typeof createDungeonRun>[0], `p6h2-${floorId}-${n}`);
      const map = floor!.prepareMap(run.map, run.seed);
      const final = map.rooms.find((room) => room.isFinalQuestRoom)!;
      const optional = map.rooms.filter((room) => room.isRequired === false && room.type !== "start" && !room.isFinalQuestRoom);
      // the old rule (required rooms only) would open the final room with the optional rooms unexplored; the new one never does
      const requiredDone = Object.fromEntries(map.rooms.map((room) => [room.id, { roomId: room.id, eventCompleted: room.isRequired !== false || room.type === "start" }]));
      if (optional.length) assert(canEnterFinalRoom(map, requiredDone) && !canEnterFinalRoomAfterFullExploration(map, requiredDone), `${floorId}: optional rooms now required`);
      const allDone = Object.fromEntries(map.rooms.map((room) => [room.id, { roomId: room.id, eventCompleted: room.id !== final.id }]));
      assert(canEnterFinalRoomAfterFullExploration(map, allDone) && getUnexploredRoomIds(map, allDone).length === 0, `${floorId}: all explored → final opens (final itself excluded)`);
      const start = { ...allDone, [map.startRoomId]: { roomId: map.startRoomId, eventCompleted: false } };
      assert(canEnterFinalRoomAfterFullExploration(map, start), `${floorId}: the start room never blocks`);
      const one = map.rooms.find((room) => room.type !== "start" && !room.isFinalQuestRoom)!;
      assert(!canEnterFinalRoomAfterFullExploration(map, { ...allDone, [one.id]: { roomId: one.id, eventCompleted: false } }), `${floorId}: one unexplored room blocks`);
    }
  }
  assert(getUnit3StoryFloor("unit3-floor-4") === null, "Floor 4 defense: not a room-exploration floor (gate not applied)");
  const gate = UNIT3_FINAL_GATE_STORY.scenes[0].steps[0] as { speakerId: string; expression: string; text: string };
  assert(gate.speakerId === "kaiden" && gate.expression === "default" && gate.text === "아직 탐색하지 못한 곳이 남아있다. 모든 곳을 탐색하고 돌아오자.", "final gate line (카이든 default)");
  // debug 후반 (Floors 1–3, 5) starts are still playable: everything but the remaining rooms explored
  for (const floorId of floors) {
    const debugStart = createUnit3DebugStart(floorId as Parameters<typeof createUnit3DebugStart>[0], "late");
    const run = debugStart.floorRun!;
    const floor = getUnit3StoryFloor(floorId)!;
    const map = floor.prepareMap(createDungeonRun(floorId as Parameters<typeof createDungeonRun>[0], run.seed).map, run.seed);
    const left = getUnexploredRoomIds(map, run.roomProgress);
    assert(left.every((id) => floorId === UNIT3_FLOOR5_ID ? [UNIT3_FLOOR5_STORY_ROOM_IDS[2], ...getUnit3Floor5EliteRoomIds(map)].includes(id as never) : false), `${floorId} debug 후반: only intended rooms left (${left})`);
  }
  // Floor 5: 민수 (Floor 1 porter.png) is never reused
  const urls = Object.values(UNIT3_FLOOR5_ACTORS).map((actor) => actor.portraits.default?.imageUrl ?? "");
  assert(!urls.some((url) => url.endsWith("/porter.png")) && UNIT3_FLOOR5_ACTORS.messenger.portraits.default?.imageUrl?.endsWith("floor1/portraits/street-resident-2.png"), "floor 5: 연락병 → street-resident-2, no 민수 portrait");
}

export function runChapter3Phase6Checks() {
  hopeChecks();
  floor5Checks();
  hotfix2Checks();
}
