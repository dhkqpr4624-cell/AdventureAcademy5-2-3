import type { Question } from "../../types/question";
import { UNIT3_FLOOR5_QUESTION_BANK } from "./unit3QuestionBank.generated";

/**
 * Unit 3 Floor 5 (달라진 통치, 이어지는 독립운동) question pool — **INTERIM / 임시 데이터 (Phase 6)**.
 *
 * No Floor 5 question file was supplied, and the verified question data in this project has NO question on the
 * Floor 5 topics (문화 통치 · 물산장려 운동 · 봉오동 전투 · 청산리 대첩: 0 questions found). Unrelated history
 * questions are not mixed in and none are invented: like Floors 1–4, Floor 5 combats temporarily use the same
 * verified interim pool and format (2단원 9층 문항) so the floor can be played and tested. Replace this ONE
 * constant with the real Floor 5 questions. Achievement / 소망 counts use only ids from this pool (per floor).
 */
/** Phase 11 hotfix 4: the supplied 3단원 5층 questions replaced the interim data above. */
export const UNIT3_FLOOR5_QUESTIONS_ARE_INTERIM = false;
export const UNIT3_FLOOR5_QUESTIONS: readonly Question[] = UNIT3_FLOOR5_QUESTION_BANK;
