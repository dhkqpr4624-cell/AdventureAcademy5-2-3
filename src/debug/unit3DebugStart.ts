import { completeChapter3Intro } from "../app/chapter3Flow";
import { FLOOR_QUESTION_POOLS } from "../data/floorQuestionPools";
import { createDungeonRun } from "../game/dungeon/generation/floor1DungeonRuntime";
import type { DungeonFloorRunState, DungeonRoomProgress } from "../game/dungeon/dungeonTypes";
import type { FloorId } from "../game/floor/floorTypes";
import { changeItemQuantity, getItemQuantity } from "../game/inventory/inventoryState";
import { completeUnit3QuestWithSpecialReward, getUnit3FloorAchievement, recordUnit3CorrectAnswer } from "../game/chapter3/unit3Achievements";
import { UNIT3_FLOOR1_FLAGS, UNIT3_FLOOR1_ID, UNIT3_FLOOR1_TITLE, acceptUnit3Floor1Quest, completeUnit3Floor1Quest, finishUnit3Floor1Run, markUnit3Flag } from "../game/chapter3/unit3Floor1";
import { UNIT3_FLOOR2_ID, UNIT3_FLOOR2_TITLE, acceptUnit3Floor2Quest, completeUnit3Floor2Quest, finishUnit3Floor2Run } from "../game/chapter3/unit3Floor2";
import { UNIT3_FLOOR3_ID, UNIT3_FLOOR3_TITLE, acceptUnit3Floor3Quest, completeUnit3Floor3Quest, finishUnit3Floor3Run } from "../game/chapter3/unit3Floor3";
import { UNIT3_FLOOR4_ID, UNIT3_FLOOR4_TITLE, acceptUnit3Floor4Quest, completeUnit3Floor4Quest, finishUnit3Floor4Run, markUnit3Floor4DefenseReady } from "../game/chapter3/unit3Floor4";
import { getUnit3StoryFloor } from "../game/chapter3/unit3StoryFloors";
import { UNIT3_FLOOR5_FLAGS, UNIT3_FLOOR5_ID, UNIT3_FLOOR5_STORY_ROOM_IDS, UNIT3_FLOOR5_TITLE, acceptUnit3Floor5Quest, completeUnit3Floor5Quest, finishUnit3Floor5Run } from "../game/chapter3/unit3Floor5";
import { findCartRoomId } from "../game/chapter3/unit3Floor1";
import { UNIT3_FLOOR6_ID, UNIT3_FLOOR6_TITLE, acceptUnit3Floor6Quest, completeUnit3Floor6Quest, finishUnit3Floor6Run } from "../game/chapter3/unit3Floor6";
import { UNIT3_FLOOR7_ID, UNIT3_FLOOR7_TITLE, acceptUnit3Floor7Quest, completeUnit3Floor7Quest, finishUnit3Floor7Run } from "../game/chapter3/unit3Floor7";
import { UNIT3_FLOOR8_ID, UNIT3_FLOOR8_TITLE, acceptUnit3Floor8Quest, completeUnit3Floor8Quest, finishUnit3Floor8Run } from "../game/chapter3/unit3Floor8";
import { UNIT3_FLOOR9_FLAGS, UNIT3_FLOOR9_ID, UNIT3_FLOOR9_TITLE, acceptUnit3Floor9Quest, completeUnit3Floor9Quest, finishUnit3Floor9Run } from "../game/chapter3/unit3Floor9";
import { HOPE_INTRO_FLAG, getHopeTotal, markHopeShown, recordUnit3HopeClear } from "../game/hope/hopeSystem";
import { UNIT3_FLOOR10_ID, UNIT3_FLOOR10_TITLE, acceptUnit3Floor10Quest } from "../game/chapter3/unit3Floor10";
import type { Floor10DebugStart } from "../game/chapter3/floor10/Unit3Floor10Screen";
import { createInitialGameSaveState, type GameSaveState } from "../save/saveStateAdapter";

/**
 * Phase 4 hotfix · Debug Mode (title: Ctrl+Shift+D → Debug → floor → 초반 / 후반). Only implemented Unit 3 floors
 * are listed; a new floor is one entry here (quest ops) — its story flags come from the unit3StoryFloors registry.
 * The states are built with the real quest / story / reward functions, so they match normal play.
 */
type Op = (state: GameSaveState) => GameSaveState;
/** `afterRunFlags`: one-time camp scenes that normally play after the floor's run (seen when the floor is done). */
export type Unit3DebugFloor = { floorId: FloorId; label: string; title: string; accept: Op; complete: Op; finish: Op; afterRunFlags?: readonly string[]; extraPhase?: { id: string; label: string };
  /** Phase 11: several extra entries (Floor 10 scenes) */
  extraPhases?: readonly { id: string; label: string }[] };
/**
 * Phase 11 · Floor 10 debug scenes (session-only save; never the real save / achievements / 소망 / endings).
 * The ending entries run with a fixed 소망 score inside the band of that ending.
 */
export const UNIT3_FLOOR10_DEBUG_PHASES: readonly { id: Floor10DebugStart; label: string; hope?: number }[] = [
  { id: "encounter", label: "10층 조우 이벤트" }, { id: "p1", label: "1페이즈" }, { id: "p2", label: "2페이즈" }, { id: "white", label: "흰 공간" },
  { id: "p3", label: "3페이즈" }, { id: "final", label: "마지막 공격" },
  { id: "endingA", label: "엔딩 A", hope: 20 }, { id: "endingB", label: "엔딩 B", hope: 50 }, { id: "endingC", label: "엔딩 C", hope: 80 }, { id: "endingD", label: "엔딩 D", hope: 90 },
  { id: "epilogue", label: "특별 에필로그 확인", hope: 90 },
];
export const UNIT3_DEBUG_FLOORS: readonly Unit3DebugFloor[] = [
  { floorId: UNIT3_FLOOR1_ID, label: "던전 1층", title: UNIT3_FLOOR1_TITLE, accept: acceptUnit3Floor1Quest, complete: completeUnit3Floor1Quest, finish: finishUnit3Floor1Run, afterRunFlags: [UNIT3_FLOOR1_FLAGS.baseCampReturn, HOPE_INTRO_FLAG] },
  { floorId: UNIT3_FLOOR2_ID, label: "던전 2층", title: UNIT3_FLOOR2_TITLE, accept: acceptUnit3Floor2Quest, complete: completeUnit3Floor2Quest, finish: finishUnit3Floor2Run },
  { floorId: UNIT3_FLOOR3_ID, label: "던전 3층", title: UNIT3_FLOOR3_TITLE, accept: acceptUnit3Floor3Quest, complete: completeUnit3Floor3Quest, finish: finishUnit3Floor3Run },
  // Phase 5: Floor 4 is an event / defense screen — 후반 = quest accepted + story up to the shield creation seen.
  { floorId: UNIT3_FLOOR4_ID, label: "던전 4층", title: UNIT3_FLOOR4_TITLE, accept: acceptUnit3Floor4Quest, complete: completeUnit3Floor4Quest, finish: finishUnit3Floor4Run },
  // Phase 6: Floor 5 — 후반 = rescue + story events 1·2 done; the elite, story 3 and the final room are still ahead.
  { floorId: UNIT3_FLOOR5_ID, label: "던전 5층", title: UNIT3_FLOOR5_TITLE, accept: acceptUnit3Floor5Quest, complete: completeUnit3Floor5Quest, finish: finishUnit3Floor5Run, afterRunFlags: [UNIT3_FLOOR5_FLAGS.baseCampReturn] },
  // Phase 7: Floor 6 — 초반 = from the quest offer; 후반 = every room explored and every fight / event done, one room
  // before the final room (its door illustrations and the whole 2D event map can be tested).
  { floorId: UNIT3_FLOOR6_ID, label: "던전 6층", title: UNIT3_FLOOR6_TITLE, accept: acceptUnit3Floor6Quest, complete: completeUnit3Floor6Quest, finish: finishUnit3Floor6Run },
  // Phase 8: Floor 7 (escort screen) — 초반 = Floors 1–6 done, right before the quest offer; 후반 = right after a
  // successful escort, before 광복 거리 (both memories back, NOT rescued yet); 호위 = the escort start (dev only).
  { floorId: UNIT3_FLOOR7_ID, label: "던전 7층", title: UNIT3_FLOOR7_TITLE, accept: acceptUnit3Floor7Quest, complete: completeUnit3Floor7Quest, finish: finishUnit3Floor7Run, extraPhase: { id: "escort", label: "호위 시작" } },
  // Phase 9: Floor 8 — Early = Floors 1–7 done, right before 아론's quest offer; Late = quest accepted, start + rescue /
  // newspaper + events 1–3 done (every event room flag written), every other room resolved, one room before the final
  // room (the generic late start below).
  { floorId: UNIT3_FLOOR8_ID, label: "던전 8층", title: UNIT3_FLOOR8_TITLE, accept: acceptUnit3Floor8Quest, complete: completeUnit3Floor8Quest, finish: finishUnit3Floor8Run },
  // Phase 10: Floor 9 — Early = Floors 1–8 done, right before 카이든's quest offer; Late = quest accepted, start +
  // rescue + events 1–2 done, every other room (the elite included) resolved, one room before the final room — the
  // final cutscene is the next room.
  { floorId: UNIT3_FLOOR9_ID, label: "던전 9층", title: UNIT3_FLOOR9_TITLE, accept: acceptUnit3Floor9Quest, complete: completeUnit3Floor9Quest, finish: finishUnit3Floor9Run, afterRunFlags: [UNIT3_FLOOR9_FLAGS.baseCampReturn] },
  // Phase 11: Floor 10 — 초반 = Floors 1–9 done, right before 데네브's offer; the scene entries start the final battle
  // screen at that scene (quest accepted; nothing of the attempt is saved).
  { floorId: UNIT3_FLOOR10_ID, label: "던전 10층", title: UNIT3_FLOOR10_TITLE, accept: acceptUnit3Floor10Quest, complete: (state) => state, finish: (state) => state,
    extraPhases: UNIT3_FLOOR10_DEBUG_PHASES.map(({ id, label }) => ({ id, label })) },
];
export type Unit3DebugPhase = "early" | "late" | "escort" | Floor10DebugStart;

/** Every in-dungeon story flag of a floor except the final room's (start, main event, 3 rooms, post-event talk). */
function markDungeonStoriesBeforeFinal(state: GameSaveState, floorId: FloorId): GameSaveState {
  const floor = getUnit3StoryFloor(floorId);
  if (!floor) return state;
  // Phase 7: floors whose physical event rooms are separate from the story progress also get every room flag
  // (room i ↔ story i), so those rooms count as explored.
  const roomFlags = floor.storyRooms ? floor.storyFlags.flatMap((_, index) => floor.storyRooms!.completionFlags(state.firstObjectiveEventSeen, index)) : [];
  return [floor.flags.startEvent, floor.flags.mainFight, ...floor.storyFlags, ...roomFlags, floor.flags.postEventTalk].reduce(markUnit3Flag, state);
}

/** A whole floor played: accepted, every story, final event, the special reward's correct answers, reported. */
function completeFloor(state: GameSaveState, floor: Unit3DebugFloor): GameSaveState {
  let next = markDungeonStoriesBeforeFinal(floor.accept(state), floor.floorId);
  next = (floor.afterRunFlags ?? []).reduce(markUnit3Flag, floor.finish(next));
  const spec = getUnit3FloorAchievement(floor.floorId);
  const pool = (FLOOR_QUESTION_POOLS as Record<string, readonly { id: string }[]>)[floor.floorId] ?? [];
  for (const question of pool.slice(0, spec?.requiredCorrect ?? 0)) next = recordUnit3CorrectAnswer(next, floor.floorId, question.id);
  // Phase 6: the debug clear counts like a run with that many correct answers (session save only) …
  next = recordUnit3HopeClear(next, floor.floorId, spec?.requiredCorrect ?? 0);
  next = completeUnit3QuestWithSpecialReward(next, floor.floorId, floor.complete);
  // … and the camp has already shown it (no absorb animation for floors finished before the debug start).
  return markHopeShown(next, getHopeTotal(next));
}

/**
 * Phase 9B · Dungeon Editor Test Play: a session-only state on an editable dungeon (debug save key — the real save
 * is never written) with the floor's quest accepted and every story / room already resolved, starting in the start
 * room, so the street can be walked freely (no story, no fight, no reward, no 소망).
 */
export function createUnit3EditorTestPlayStart(floorId: FloorId, seed = `editor-testplay-${floorId}`): { state: GameSaveState; floorRun: DungeonFloorRunState } {
  const index = UNIT3_DEBUG_FLOORS.findIndex((floor) => floor.floorId === floorId);
  if (index < 0) throw new Error(`[debug] not a Unit 3 floor: ${floorId}`);
  let { state } = createUnit3DebugStart(floorId, "early");
  state = markDungeonStoriesBeforeFinal(UNIT3_DEBUG_FLOORS[index].accept(state), floorId);
  const floor = getUnit3StoryFloor(floorId)!;
  state = markUnit3Flag(state, floor.flags.finalStory); // the final room story never starts in Test Play
  // Phase 9 Hotfix 1: the editor's preview seed (incl. its layout preset) — Test Play walks the same map
  const run = createDungeonRun(floorId, seed);
  const map = floor.prepareMap(run.map, run.seed);
  const roomProgress: Record<string, DungeonRoomProgress> = Object.fromEntries(map.rooms.map((room) => [room.id, { roomId: room.id, eventCompleted: true }]));
  return { state, floorRun: { floorId, seed: run.seed, currentRoomId: map.startRoomId, roomProgress, minimapVisible: true } };
}

export function createUnit3DebugStart(floorId: FloorId, phase: Unit3DebugPhase): { state: GameSaveState; floorRun: DungeonFloorRunState | null; enterDungeon?: boolean; floor7Start?: "escort" | "liberation"; floor10Start?: { start: Floor10DebugStart; hope?: number } } {
  const index = UNIT3_DEBUG_FLOORS.findIndex((floor) => floor.floorId === floorId);
  if (index < 0) throw new Error(`[debug] not a Unit 3 floor: ${floorId}`);
  const initial = createInitialGameSaveState();
  let state = completeChapter3Intro({ ...initial, playerState: { ...initial.playerState, name: "DEBUG" } });
  for (const floor of UNIT3_DEBUG_FLOORS.slice(0, index)) state = completeFloor(state, floor);
  // Enough HP and potions to test the next part normally.
  const potions = getItemQuantity(state.inventoryState, "potion-small");
  if (potions < 5) state = { ...state, inventoryState: changeItemQuantity(state.inventoryState, "potion-small", 5 - potions) };
  state = { ...state, playerState: { ...state.playerState, currentHp: state.playerState.maxHp }, currentFloorId: null, currentFloorRun: null };
  if (phase === "early") return { state, floorRun: null };
  if (floorId === UNIT3_FLOOR10_ID) {
    const scene = UNIT3_FLOOR10_DEBUG_PHASES.find((entry) => entry.id === phase) ?? UNIT3_FLOOR10_DEBUG_PHASES[0];
    return { state: acceptUnit3Floor10Quest(state), floorRun: null, enterDungeon: true, floor10Start: { start: scene.id, hope: scene.hope } };
  }
  if (floorId === UNIT3_FLOOR7_ID) {
    // 후반 / 호위: quest accepted; the screen starts at the scene (no rescue, no reward, nothing saved for the run).
    return { state: acceptUnit3Floor7Quest(state), floorRun: null, enterDungeon: true, floor7Start: phase === "escort" ? "escort" : "liberation" };
  }
  if (floorId === UNIT3_FLOOR4_ID) {
    // shield 60 · processed 0 come from the screen's fresh defense; 루나 not joined, no reward.
    return { state: markUnit3Floor4DefenseReady(acceptUnit3Floor4Quest(state)), floorRun: null, enterDungeon: true };
  }

  if (floorId === UNIT3_FLOOR5_ID) {
    // 후반: accepted, start + 연락원 rescue + story events 1·2 seen. The run starts in the rescue room (won); the
    // elite (일제 추격병), story room 3 and the final room are unresolved — elite → 청산리 → 은신처 can be tested.
    state = [UNIT3_FLOOR5_FLAGS.startEvent, UNIT3_FLOOR5_FLAGS.liaisonRescue, UNIT3_FLOOR5_FLAGS.story1, UNIT3_FLOOR5_FLAGS.story2]
      .reduce(markUnit3Flag, acceptUnit3Floor5Quest(state));
    const run = createDungeonRun(floorId, `debug-late-${floorId}`);
    const map = getUnit3StoryFloor(floorId)!.prepareMap(run.map, run.seed);
    const ahead = new Set<string>([UNIT3_FLOOR5_STORY_ROOM_IDS[2], ...map.rooms.filter((room) => room.type === "elite" || room.isFinalQuestRoom).map((room) => room.id)]);
    const roomProgress: Record<string, DungeonRoomProgress> = Object.fromEntries(map.rooms.map((room) => [room.id, { roomId: room.id, eventCompleted: !ahead.has(room.id) }]));
    return { state, floorRun: { floorId, seed: run.seed, currentRoomId: findCartRoomId(map), roomProgress, minimapVisible: true } };
  }

  // 후반: quest accepted, every story before the final room seen, player one room before the (untouched) final room.
  state = markDungeonStoriesBeforeFinal(UNIT3_DEBUG_FLOORS[index].accept(state), floorId);
  const run = createDungeonRun(floorId, `debug-late-${floorId}`);
  const map = getUnit3StoryFloor(floorId)!.prepareMap(run.map, run.seed);
  const finalRoom = map.rooms.find((room) => room.isFinalQuestRoom)!;
  const connection = map.connections.find((c) => c.fromRoomId === finalRoom.id || c.toRoomId === finalRoom.id)!;
  const beforeFinal = connection.fromRoomId === finalRoom.id ? connection.toRoomId : connection.fromRoomId;
  const roomProgress: Record<string, DungeonRoomProgress> = Object.fromEntries(map.rooms.map((room) => [room.id, { roomId: room.id, eventCompleted: room.id !== finalRoom.id }]));
  return { state, floorRun: { floorId, seed: run.seed, currentRoomId: beforeFinal, roomProgress, minimapVisible: true } };
}
