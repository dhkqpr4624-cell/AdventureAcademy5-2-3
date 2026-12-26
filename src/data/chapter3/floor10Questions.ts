import type { Question } from "../../types/question";
import { UNIT3_QUESTION_BANKS } from "./unit3QuestionBank.generated";
import { uniqueQuestions } from "../../game/question/questionIdentity";

/**
 * Unit 3 Floor 10 (최종 결전) question pool — **INTERIM / 임시 데이터 (Phase 11)**.
 *
 * No Floor 10 question file was supplied. Like Floors 1–9 the battle uses the same verified interim pool and format
 * (nothing invented). The pool has 20 questions and the battle needs 25: the draw goes through the whole pool in a
 * random order first, then reshuffles for the remaining questions without repeating the question just asked.
 * Replace this ONE constant with the real Floor 10 questions. Floor 10 answers never add 소망.
 */
export const UNIT3_FLOOR10_QUESTIONS_ARE_INTERIM = false;
/**
 * Phase 11 hotfix 4: Floor 10 draws from the COMPLETE banks of Floors 1–9 combined (each question keeps its own
 * floor in lessonId / tags). With 163 questions the 25 of one attempt are 25 different questions (one unbiased
 * shuffle of the whole pool, so file order and ids never bias the draw), drawn once per attempt — phase changes,
 * revivals, the white space and re-renders reuse the same list; only a retry (resetAttempt) draws again.
 */
// final release hotfix: deduplicated by id and by text + choices (no bank entry can come back in another phase)
export const UNIT3_FLOOR10_QUESTIONS: readonly Question[] = uniqueQuestions(Array.from({ length: 9 }, (_, index) => UNIT3_QUESTION_BANKS[`unit3-floor-${index + 1}`] ?? []).flat());

const shuffled = <T,>(list: readonly T[], random: () => number): T[] => {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

/** `count` questions for one attempt (25): every pool question once before any repeats; never the same twice in a row. */
export function drawUnit3Floor10Questions(count = 25, random: () => number = Math.random): Question[] {
  const out: Question[] = [];
  while (out.length < count && UNIT3_FLOOR10_QUESTIONS.length > 0) {
    let round = shuffled(UNIT3_FLOOR10_QUESTIONS, random);
    if (out.length && round[0].id === out[out.length - 1].id && round.length > 1) round = [...round.slice(1), round[0]];
    out.push(...round.slice(0, count - out.length));
  }
  return out;
}
