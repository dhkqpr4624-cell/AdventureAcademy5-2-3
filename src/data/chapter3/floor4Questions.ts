import type { Question } from "../../types/question";
import { uniqueQuestions } from "../../game/question/questionIdentity";
import { UNIT3_FLOOR4_QUESTION_BANK } from "./unit3QuestionBank.generated";

/**
 * Unit 3 Floor 4 (3·1 운동과 대한민국 임시정부) question pool — **INTERIM / 임시 데이터 (Phase 5)**.
 *
 * No Floor 4 question file was supplied and history questions must not be invented, so the shield defense
 * temporarily uses the same already verified pool and format as the Floor 1–3 interim data (2단원 9층 문항,
 * 20 questions — enough for 12 different questions per attempt). Replace this ONE constant with the real
 * Floor 4 questions; Floors 1–3 are untouched and achievement progress counts only ids present in this pool.
 */
/** Phase 11 hotfix 4: the supplied 3단원 4층 questions replaced the interim data above. */
export const UNIT3_FLOOR4_QUESTIONS_ARE_INTERIM = false;
export const UNIT3_FLOOR4_QUESTIONS: readonly Question[] = UNIT3_FLOOR4_QUESTION_BANK;

/** 10 different questions for one attempt (final release hotfix: was 12), freshly shuffled each time (each retry draws again). */
export function drawUnit3Floor4Questions(count = 10, random: () => number = Math.random): Question[] {
  const pool = [...UNIT3_FLOOR4_QUESTIONS];
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return uniqueQuestions(pool).slice(0, count); // final release hotfix: never the same question twice in one attempt
}
