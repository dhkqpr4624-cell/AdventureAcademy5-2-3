import type { Question } from "../../types/question";
import { UNIT3_FLOOR8_QUESTION_BANK } from "./unit3QuestionBank.generated";

/**
 * Unit 3 Floor 8 (대한민국 정부 수립 과정) question pool — **INTERIM / 임시 데이터 (Phase 9)**.
 *
 * No Dungeon8_Questions.json was supplied, and the question data in this project has NO question on the Floor 8
 * topics (신탁 통치 · 미소 공동 위원회 · 5·10 총선거 · 제헌 헌법 · 정부 수립: 0 found). Nothing is invented: like
 * Floors 1–7 the fights temporarily use the same verified interim pool and format. Replace this ONE constant with
 * the real Floor 8 questions. Achievement / 소망 counts use only ids from this pool.
 */
/** Phase 11 hotfix 4: the supplied 3단원 8층 questions replaced the interim data above. */
export const UNIT3_FLOOR8_QUESTIONS_ARE_INTERIM = false;
export const UNIT3_FLOOR8_QUESTIONS: readonly Question[] = UNIT3_FLOOR8_QUESTION_BANK;
