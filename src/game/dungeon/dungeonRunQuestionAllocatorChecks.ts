import { createDungeonRun, createFloor1DungeonRun } from "./generation/floor1DungeonRuntime";
import { allocateDungeonRunQuestions } from "./dungeonRunQuestionAllocator";
import { DUNGEON1_UNIT2_QUESTIONS, DUNGEON2_UNIT2_QUESTIONS, DUNGEON3_UNIT2_QUESTIONS } from "../../data/unit2Questions";
import { FLOOR_QUESTION_POOLS } from "../../data/floorQuestionPools";
import type { FloorId } from "../floor/floorTypes";

function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`[dungeon run question allocator checks] ${message}`);
}

export function runDungeonRunQuestionAllocatorChecks() {
  const run = createFloor1DungeonRun("question-allocation-seed");
  const first = allocateDungeonRunQuestions(run.map, run.seed);
  const repeated = allocateDungeonRunQuestions(run.map, run.seed);
  check(JSON.stringify(first) === JSON.stringify(repeated), "same seed repeats");

  const assigned = Object.values(first).flat();
  check(DUNGEON1_UNIT2_QUESTIONS.length === 20, "floor 1 pool contains 20 questions");
  check(assigned.length === 10, "one floor 1 run assigns exactly 10 questions");
  check(
    assigned.every((question) => DUNGEON1_UNIT2_QUESTIONS.some((candidate) => candidate.id === question.id)),
    "floor 1 only assigns its own question pool",
  );
  check(
    new Set(assigned.map((question) => question.id)).size === assigned.length,
    "questions do not repeat in one dungeon",
  );
  for (const room of run.map.rooms) {
    if (room.type === "combat") check(first[room.id]?.length === 2, "normal combat gets 2");
    if (room.type === "elite") check(first[room.id]?.length === 3, "elite gets 3");
    if (room.type === "treasure") check(first[room.id]?.length === 1, "treasure gets 1");
    if (room.type === "trap") check(first[room.id]?.length === 1, "trap gets 1");
  }

  const different = allocateDungeonRunQuestions(run.map, "different-question-seed");
  check(JSON.stringify(first) !== JSON.stringify(different), "new dungeon reshuffles");

  const floor2Run = createDungeonRun("floor-2", "floor2-question-allocation-seed");
  const floor2RepeatedRun = createDungeonRun("floor-2", "floor2-question-allocation-seed");
  const floor2DifferentRun = createDungeonRun("floor-2", "floor2-different-map-seed");
  check(floor2Run.source === "generated", "floor 2 uses generated dungeon");
  check(
    JSON.stringify(floor2Run.map) === JSON.stringify(floor2RepeatedRun.map),
    "floor 2 same seed reproduces the same dungeon",
  );
  check(
    JSON.stringify(floor2Run.map) !== JSON.stringify(floor2DifferentRun.map),
    "floor 2 different seed changes the dungeon",
  );
  const floor2First = allocateDungeonRunQuestions(floor2Run.map, floor2Run.seed, "floor-2");
  const floor2Repeated = allocateDungeonRunQuestions(floor2Run.map, floor2Run.seed, "floor-2");
  const floor2Assigned = Object.values(floor2First).flat();
  check(DUNGEON2_UNIT2_QUESTIONS.length === 20, "floor 2 pool contains 20 questions");
  check(floor2Assigned.length === 10, "one floor 2 run assigns exactly 10 questions");
  check(
    floor2Assigned.every((question) => DUNGEON2_UNIT2_QUESTIONS.some((candidate) => candidate.id === question.id)),
    "floor 2 only assigns its own question pool",
  );
  check(
    new Set(floor2Assigned.map((question) => question.id)).size === 10,
    "floor 2 questions do not repeat in one dungeon",
  );
  check(JSON.stringify(floor2First) === JSON.stringify(floor2Repeated), "floor 2 same seed repeats");
  const floor2Different = allocateDungeonRunQuestions(floor2Run.map, "floor2-different-question-seed", "floor-2");
  check(JSON.stringify(floor2First) !== JSON.stringify(floor2Different), "floor 2 new seed reshuffles");

  const floor3Run = createDungeonRun("floor-3", "floor3-question-allocation-seed");
  const floor3RepeatedRun = createDungeonRun("floor-3", "floor3-question-allocation-seed");
  const floor3DifferentRun = createDungeonRun("floor-3", "floor3-different-map-seed");
  check(floor3Run.source === "generated", "floor 3 uses generated dungeon");
  check(
    JSON.stringify(floor3Run.map) === JSON.stringify(floor3RepeatedRun.map),
    "floor 3 same seed reproduces the same dungeon",
  );
  check(
    JSON.stringify(floor3Run.map) !== JSON.stringify(floor3DifferentRun.map),
    "floor 3 different seed changes the dungeon",
  );
  const floor3First = allocateDungeonRunQuestions(floor3Run.map, floor3Run.seed, "floor-3");
  const floor3Repeated = allocateDungeonRunQuestions(floor3Run.map, floor3Run.seed, "floor-3");
  const floor3Assigned = Object.values(floor3First).flat();
  check(DUNGEON3_UNIT2_QUESTIONS.length === 20, "floor 3 pool contains 20 questions");
  check(floor3Assigned.length === 10, "one floor 3 run assigns exactly 10 questions");
  check(
    floor3Assigned.every((question) => DUNGEON3_UNIT2_QUESTIONS.some((candidate) => candidate.id === question.id)),
    "floor 3 only assigns its registered question pool",
  );
  check(
    new Set(floor3Assigned.map((question) => question.id)).size === 10,
    "floor 3 questions do not repeat in one dungeon",
  );
  check(JSON.stringify(floor3First) === JSON.stringify(floor3Repeated), "floor 3 same seed repeats");
  const floor3Different = allocateDungeonRunQuestions(floor3Run.map, "floor3-different-question-seed", "floor-3");
  check(JSON.stringify(floor3First) !== JSON.stringify(floor3Different), "floor 3 new seed reshuffles");

  const expectedPoolCounts: Record<Exclude<FloorId, "floor-10">, number> = {
    "floor-1": 20,
    "floor-2": 20,
    "floor-3": 20,
    "floor-4": 20,
    "floor-5": 20,
    "floor-6": 20,
    "floor-7": 20,
    "floor-8": 20,
    "floor-9": 20,
    "unit3-floor-1": 20,
    "unit3-floor-2": 20, // interim: same verified pool as Unit 3 Floor 1
    "unit3-floor-3": 20, // Phase 4 interim: same verified pool (separate module floor3Questions.ts)
    "unit3-floor-4": 20, // Phase 5 interim: same verified pool (separate module floor4Questions.ts)
    "unit3-floor-5": 20, // Phase 6 interim: same verified pool (separate module floor5Questions.ts)
    "unit3-floor-6": 20, // Phase 7 interim: same verified pool (separate module floor6Questions.ts)
    "unit3-floor-7": 20, // Phase 8 interim: same verified pool (separate module floor7Questions.ts)
    "unit3-floor-8": 20, // Phase 9 interim: same verified pool (separate module floor8Questions.ts)
    "unit3-floor-9": 20, // Phase 10 interim: same verified pool (separate module floor9Questions.ts)
    "unit3-floor-10": 20, // Phase 11 interim: same verified pool (separate module floor10Questions.ts)
  };
  for (const [floorId, expectedPoolCount] of Object.entries(expectedPoolCounts) as Array<[Exclude<FloorId, "floor-10">, number]>) {
    const pool = FLOOR_QUESTION_POOLS[floorId];
    check(pool.length === expectedPoolCount, `${floorId} pool contains ${expectedPoolCount} questions`);
    check(new Set(pool.map((item) => item.id)).size === pool.length, `${floorId} pool ids are unique`);
    check(!pool.some((item) => item.prompt.includes("짝수를 모두 고르시오")), `${floorId} excludes the debug even-number question`);
    if (floorId === "unit3-floor-4") continue; // Phase 5: no dungeon run — 12 questions drawn by the defense screen
    if (floorId === "unit3-floor-7") continue; // Phase 8: no dungeon run — 10 questions drawn by the escort screen
    if (floorId === "unit3-floor-10") continue; // Phase 11: no dungeon run — 25 questions drawn by the final battle screen
    const floorRun = createDungeonRun(floorId, `${floorId}-ten-question-check`);
    const assignments = allocateDungeonRunQuestions(floorRun.map, floorRun.seed, floorId);
    const floorAssigned = Object.values(assignments).flat();
    check(floorAssigned.length === 10, `${floorId} assigns exactly 10 questions`);
    check(new Set(floorAssigned.map((item) => item.id)).size === 10, `${floorId} assigns no duplicate question ids`);
    check(floorAssigned.every((item) => pool.some((candidate) => candidate.id === item.id)), `${floorId} only uses its registered pool`);
  }
  console.info("dungeon run question allocator checks: PASS");
}
