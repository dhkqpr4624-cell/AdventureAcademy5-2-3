import type { Question } from "../../types/question";
import { UNIT3_FLOOR9_QUESTION_BANK } from "./unit3QuestionBank.generated";

/**
 * Unit 3 Floor 9 (6·25 전쟁과 남겨진 사람들) question pool — **INTERIM / 임시 데이터 (Phase 10)**.
 *
 * No Dungeon9 question file was supplied and the project's question data has no 6·25 전쟁 questions. Nothing is
 * invented: like Floors 1–8 the fights temporarily use the same verified interim pool and format. Replace this ONE
 * constant with the real Floor 9 questions. Achievement / 소망 counts use only ids from this pool.
 */
/** Phase 11 hotfix 4: the supplied 3단원 9층 questions replaced the interim data above. */
export const UNIT3_FLOOR9_QUESTIONS_ARE_INTERIM = false;
export const UNIT3_FLOOR9_QUESTIONS: readonly Question[] = UNIT3_FLOOR9_QUESTION_BANK;
