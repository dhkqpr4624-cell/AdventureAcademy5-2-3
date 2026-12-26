import { FLOOR_QUESTION_POOLS } from "../../data/floorQuestionPools";
import { TEST_QUESTIONS } from "../../data/testQuestions";
import type { FloorId } from "../floor/floorTypes";
import type { Question } from "../../types/question";
import type { DungeonMapDefinition } from "./dungeonTypes";
import { createSeededRandom, deriveAttemptSeed } from "./generation/seededRandom";
import { uniqueQuestions } from "../question/questionIdentity";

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

/** Final release hotfix: every Unit 3 dungeon attempt (Floors 1–3, 5, 6, 8, 9) asks exactly this many scored questions. */
export const UNIT3_SCORED_QUESTIONS_PER_ATTEMPT = 10;

type QuestionRoom = DungeonMapDefinition["rooms"][number];
const baseQuestionCount = (room: QuestionRoom) => (room.type === "elite" ? 3 : room.type === "combat" ? 2 : 1);

/**
 * Final release hotfix (Unit 3): how many questions each room of THIS attempt asks, so that the rooms the student
 * still has to clear ask exactly `target` questions together. Treasure / trap rooms keep their single question;
 * combats (normally 2) and elites (normally 3) give or take one question at a time — optional side rooms first
 * when there are too many, the rooms every run must clear first when there are too few — never below 1 per fight.
 * (Before: a layout asked 8–12 questions, Floor 6 17–20, and story rooms already resolved by flags on a later
 * attempt took their questions with them, so some attempts could not reach 10.)
 */
export function planUnit3RoomQuestionCounts(rooms: readonly QuestionRoom[], target = UNIT3_SCORED_QUESTIONS_PER_ATTEMPT): Record<string, number> {
  const counts: Record<string, number> = Object.fromEntries(rooms.map((room) => [room.id, baseQuestionCount(room)]));
  const fights = rooms.filter((room) => room.type === "combat" || room.type === "elite").sort((a, b) => a.id.localeCompare(b.id));
  const total = () => Object.values(counts).reduce((sum, value) => sum + value, 0);
  const rank = (room: QuestionRoom, shrinking: boolean) =>
    (shrinking ? Number(room.isRequired === true) : Number(room.isRequired !== true)) * 2 + Number(room.type === "elite");
  if (total() > target) {
    const order = [...fights].sort((a, b) => rank(a, true) - rank(b, true));
    for (let floor = 2; floor >= 1 && total() > target; floor -= 1) {
      let changed = true;
      while (total() > target && changed) {
        changed = false;
        for (const room of order) {
          if (total() <= target) break;
          const minimum = room.type === "elite" ? floor : 1;
          if (counts[room.id] > minimum) { counts[room.id] -= 1; changed = true; }
        }
      }
    }
  } else if (total() < target && fights.length > 0) {
    const order = [...fights].sort((a, b) => rank(a, false) - rank(b, false));
    while (total() < target) for (const room of order) { if (total() >= target) break; counts[room.id] += 1; }
  }
  return counts;
}

export function allocateDungeonRunQuestions(
  map: DungeonMapDefinition,
  seed: string,
  floorId = map.rooms.some((room) => room.id.startsWith("room-story-")) ? "floor-1" : "other",
  /** Unit 3: rooms already resolved when the attempt starts (story rooms finished on an earlier attempt) ask nothing */
  resolvedRoomIds: ReadonlySet<string> = new Set(),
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
  const unit3Counts = isUnit3 ? planUnit3RoomQuestionCounts(questionRooms.filter((room) => !resolvedRoomIds.has(room.id))) : null;
  const questionCount = (room: (typeof questionRooms)[number]) =>
    unit3Counts ? unit3Counts[room.id] ?? 0 : baseQuestionCount(room);
  const requiredCount = questionRooms.reduce(
    (sum, room) => sum + questionCount(room),
    0,
  );
  const floorPool = FLOOR_QUESTION_POOLS[floorId as Exclude<FloorId, "floor-10">];
  // One unbiased seeded shuffle of the floor's own bank per attempt (the seed is saved with the run, so a reload or
  // "이어하기" rebuilds exactly the same questions); rooms take them in order → no question twice in one attempt.
  const shuffled = shuffledQuestions(
    deriveAttemptSeed(seed, 0, "combat-question-allocation"),
    floorPool ?? TEST_QUESTIONS,
  );
  // final release hotfix: a question listed twice in a bank (same text, another id) is drawn at most once
  const pool = isUnit3 ? uniqueQuestions(shuffled) : shuffled;
  if (requiredCount > pool.length && !isUnit3) {
    throw new Error(
      `[dungeonRunQuestionAllocator] Need ${requiredCount} unique questions, but pool contains ${pool.length}`,
    );
  }

  // Unit 3: exactly 10 questions per attempt, drawn without replacement from the shuffled bank (every Unit 3 bank
  // holds at least 15 distinct questions — the release checks assert it). The wrap-around below is only a guard.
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
