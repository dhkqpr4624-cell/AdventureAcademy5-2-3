import type { Question } from "../../types/question";
import { DUNGEON9_UNIT2_QUESTIONS } from "../unit2Questions";

/**
 * Unit 3 Floor 10 (최종 결전) question pool — **INTERIM / 임시 데이터 (Phase 11)**.
 *
 * No Floor 10 question file was supplied. Like Floors 1–9 the battle uses the same verified interim pool and format
 * (nothing invented). The pool has 20 questions and the battle needs 25: the draw goes through the whole pool in a
 * random order first, then reshuffles for the remaining questions without repeating the question just asked.
 * Replace this ONE constant with the real Floor 10 questions. Floor 10 answers never add 소망.
 */
export const UNIT3_FLOOR10_QUESTIONS_ARE_INTERIM = true;
export const UNIT3_FLOOR10_QUESTIONS: readonly Question[] = DUNGEON9_UNIT2_QUESTIONS;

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
