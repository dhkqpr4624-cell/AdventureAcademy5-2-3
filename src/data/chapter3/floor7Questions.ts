import type { Question } from "../../types/question";
import { uniqueQuestions } from "../../game/question/questionIdentity";
import { UNIT3_FLOOR7_QUESTION_BANK } from "./unit3QuestionBank.generated";

/**
 * Unit 3 Floor 7 (8·15 광복과 달라진 생활) question pool — **INTERIM / 임시 데이터 (Phase 8)**.
 *
 * No Floor 7 question file was supplied, and the question data in this project has NO question on the Floor 7
 * topics (8·15 광복 · 귀환 동포 · 광복 이후 생활 · 우리말 교육: 0 found). Nothing is invented: like Floors 1–6 the
 * escort temporarily uses the same verified interim pool and format. Replace this ONE constant with the real
 * Floor 7 questions. Achievement / 소망 counts use only ids from this pool.
 */
/** Phase 11 hotfix 4: the supplied 3단원 7층 questions replaced the interim data above. */
export const UNIT3_FLOOR7_QUESTIONS_ARE_INTERIM = false;
export const UNIT3_FLOOR7_QUESTIONS: readonly Question[] = UNIT3_FLOOR7_QUESTION_BANK;

/** 10 different questions for one attempt, freshly shuffled each time (every new attempt draws again). */
export function drawUnit3Floor7Questions(count = 10, random: () => number = Math.random): Question[] {
  const pool = [...UNIT3_FLOOR7_QUESTIONS];
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return uniqueQuestions(pool).slice(0, count); // final release hotfix: never the same question twice in one attempt
}
