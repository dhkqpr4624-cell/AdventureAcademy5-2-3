import { FLOOR_QUESTION_POOLS } from "../../data/floorQuestionPools";
import { TEST_QUESTIONS } from "../../data/testQuestions";
import type { FloorId } from "../floor/floorTypes";
import type { Question } from "../../types/question";
import type { DungeonMapDefinition } from "./dungeonTypes";
import { createSeededRandom, deriveAttemptSeed } from "./generation/seededRandom";

export type DungeonRunQuestionAssignments = Readonly<
  Record<string, readonly Question[]>
>;

function shuffledQuestions(seed: string, questions: readonly Question[]): Question[] {
  const random = createSeededRandom(seed);
  const result = [...questions];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random.next() * (index + 1));
    [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
  }
  return result;
}

export function allocateDungeonRunQuestions(
  map: DungeonMapDefinition,
  seed: string,
  floorId = map.rooms.some((room) => room.id.startsWith("room-story-")) ? "floor-1" : "other",
): DungeonRunQuestionAssignments {
  const isUnit3 = floorId.startsWith("unit3-floor-");
  const questionRooms = map.rooms
    .filter((room) =>
      room.type === "combat" ||
      room.type === "elite" ||
      room.type === "treasure" ||
      room.type === "trap"
    )
    // Phase 11 hotfix 4 (Unit 3 only): the rooms every run must clear get their questions first, so they are always
    // different questions even on a floor whose side rooms ask more than its bank holds. Other floors keep id order.
    .sort((left, right) => (isUnit3 ? Number(right.isRequired === true) - Number(left.isRequired === true) : 0) || left.id.localeCompare(right.id));
  const questionCount = (room: (typeof questionRooms)[number]) =>
    room.type === "elite" ? 3 : room.type === "combat" ? 2 : 1;
  const requiredCount = questionRooms.reduce(
    (sum, room) => sum + questionCount(room),
    0,
  );
  const floorPool = FLOOR_QUESTION_POOLS[floorId as Exclude<FloorId, "floor-10">];
  // One unbiased seeded shuffle of the floor's own bank per attempt (the seed is saved with the run, so a reload or
  // "이어하기" rebuilds exactly the same questions); rooms take them in order → no question twice in one attempt.
  const pool = shuffledQuestions(
    deriveAttemptSeed(seed, 0, "combat-question-allocation"),
    floorPool ?? TEST_QUESTIONS,
  );
  if (requiredCount > pool.length && !isUnit3) {
    throw new Error(
      `[dungeonRunQuestionAllocator] Need ${requiredCount} unique questions, but pool contains ${pool.length}`,
    );
  }

  // Unit 3 only: when a layout asks more than the bank holds (Floor 6's story elites + optional side rooms), the
  // optional rooms at the end reuse questions from the start of the same order instead of breaking the floor
  // (never the same question twice inside one room). Reported in the hotfix 4 report.
  let offset = 0;
  return Object.fromEntries(
    questionRooms.map((room) => {
      const count = questionCount(room);
      const questions: Question[] = [];
      for (let index = 0; index < count && pool.length > 0; index += 1) {
        let candidate = pool[(offset + index) % pool.length];
        let guard = 0;
        while (questions.some((question) => question.id === candidate.id) && guard < pool.length) {
          offset += 1; guard += 1; candidate = pool[(offset + index) % pool.length];
        }
        questions.push(candidate);
      }
      offset += count;
      return [room.id, questions];
    }),
  );
}
