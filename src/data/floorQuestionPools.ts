import type { FloorId } from "../game/floor/floorTypes";
import type { Question } from "../types/question";
import { UNIT3_FLOOR3_QUESTIONS } from "./chapter3/floor3Questions";
import { UNIT3_FLOOR4_QUESTIONS } from "./chapter3/floor4Questions";
import { UNIT3_FLOOR5_QUESTIONS } from "./chapter3/floor5Questions";
import { UNIT3_FLOOR6_QUESTIONS } from "./chapter3/floor6Questions";
import { UNIT3_FLOOR7_QUESTIONS } from "./chapter3/floor7Questions";
import { UNIT3_FLOOR8_QUESTIONS } from "./chapter3/floor8Questions";
import { UNIT3_FLOOR10_QUESTIONS } from "./chapter3/floor10Questions";
import { UNIT3_FLOOR9_QUESTIONS } from "./chapter3/floor9Questions";
import { UNIT3_FLOOR1_QUESTION_BANK, UNIT3_FLOOR2_QUESTION_BANK } from "./chapter3/unit3QuestionBank.generated";
import {
  DUNGEON1_UNIT2_QUESTIONS,
  DUNGEON2_UNIT2_QUESTIONS,
  DUNGEON3_UNIT2_QUESTIONS,
  DUNGEON4_UNIT2_QUESTIONS,
  DUNGEON5_UNIT2_QUESTIONS,
  DUNGEON6_UNIT2_QUESTIONS,
  DUNGEON7_UNIT2_QUESTIONS,
  DUNGEON8_UNIT2_QUESTIONS,
  DUNGEON9_UNIT2_QUESTIONS,
} from "./unit2Questions";

// 활성 문제 pool은 2단원 문제만 사용한다. 이전 1단원 문항(testQuestions.ts, historyQuestions.ts)은 연결하지 않는다.
/**
 * Unit 3 Floor 1 question pool — INTERIM.
 * No Unit 3 question set was supplied with Phase 2 and new questions must not be invented, so the combat
 * rooms of Unit 3 Floor 1 temporarily draw from the existing, already verified Unit 2 Floor 9 pool
 * (개항 이후 ~ 대한 제국, the period right before 을사늑약). Replace this single constant when the Unit 3
 * questions are delivered.
 */
export const UNIT3_FLOOR1_INTERIM_QUESTIONS: readonly Question[] = DUNGEON9_UNIT2_QUESTIONS;
/** Phase 11 hotfix 4: the supplied 3단원 1층 / 2층 questions (the interim constants above stay only for old saves). */
export const UNIT3_FLOOR1_QUESTIONS: readonly Question[] = UNIT3_FLOOR1_QUESTION_BANK;
export const UNIT3_FLOOR2_QUESTIONS: readonly Question[] = UNIT3_FLOOR2_QUESTION_BANK;
/**
 * Question ids every Unit 3 floor used before hotfix 4 (the interim pool). Correct-answer records a player already
 * earned with them keep counting for that floor's achievement (unit3Achievements) — never re-asked, never invented.
 */
export const UNIT3_LEGACY_INTERIM_QUESTION_IDS: ReadonlySet<string> = new Set(DUNGEON9_UNIT2_QUESTIONS.map((question) => question.id));

/**
 * Unit 3 Floor 2 question pool — INTERIM (Phase 3). No Floor 2 questions were supplied and none may be
 * invented, so Floor 2 combats reuse the same verified interim pool as Floor 1 so the floor can be played and
 * tested. Replace this single constant with the Floor 2 questions when they are delivered.
 */
export const UNIT3_FLOOR2_INTERIM_QUESTIONS: readonly Question[] = UNIT3_FLOOR1_INTERIM_QUESTIONS;

export const FLOOR_QUESTION_POOLS: Readonly<Record<Exclude<FloorId, "floor-10">, readonly Question[]>> = {
  "floor-1": DUNGEON1_UNIT2_QUESTIONS,
  "floor-2": DUNGEON2_UNIT2_QUESTIONS,
  "floor-3": DUNGEON3_UNIT2_QUESTIONS,
  "floor-4": DUNGEON4_UNIT2_QUESTIONS,
  "floor-5": DUNGEON5_UNIT2_QUESTIONS,
  "floor-6": DUNGEON6_UNIT2_QUESTIONS,
  "floor-7": DUNGEON7_UNIT2_QUESTIONS,
  "floor-8": DUNGEON8_UNIT2_QUESTIONS,
  "floor-9": DUNGEON9_UNIT2_QUESTIONS,
  "unit3-floor-1": UNIT3_FLOOR1_QUESTIONS, // Phase 11 hotfix 4: supplied questions
  "unit3-floor-2": UNIT3_FLOOR2_QUESTIONS, // Phase 11 hotfix 4: supplied questions
  "unit3-floor-3": UNIT3_FLOOR3_QUESTIONS, // supplied questions (hotfix 4; see chapter3/floor3Questions.ts)
  "unit3-floor-4": UNIT3_FLOOR4_QUESTIONS, // supplied questions (hotfix 4; see chapter3/floor4Questions.ts)
  "unit3-floor-5": UNIT3_FLOOR5_QUESTIONS, // supplied questions (hotfix 4; see chapter3/floor5Questions.ts)
  "unit3-floor-6": UNIT3_FLOOR6_QUESTIONS, // supplied questions (hotfix 4; see chapter3/floor6Questions.ts)
  "unit3-floor-7": UNIT3_FLOOR7_QUESTIONS, // supplied questions (hotfix 4; see chapter3/floor7Questions.ts)
  "unit3-floor-8": UNIT3_FLOOR8_QUESTIONS, // supplied questions (hotfix 4; see chapter3/floor8Questions.ts)
  "unit3-floor-9": UNIT3_FLOOR9_QUESTIONS, // supplied questions (hotfix 4; see chapter3/floor9Questions.ts)
  "unit3-floor-10": UNIT3_FLOOR10_QUESTIONS, // hotfix 4: Floors 1–9 banks combined (see chapter3/floor10Questions.ts)
};

export const DUNGEON_1_TO_9_QUESTION_POOL: readonly Question[] = [
  DUNGEON1_UNIT2_QUESTIONS, DUNGEON2_UNIT2_QUESTIONS, DUNGEON3_UNIT2_QUESTIONS,
  DUNGEON4_UNIT2_QUESTIONS, DUNGEON5_UNIT2_QUESTIONS, DUNGEON6_UNIT2_QUESTIONS,
  DUNGEON7_UNIT2_QUESTIONS, DUNGEON8_UNIT2_QUESTIONS, DUNGEON9_UNIT2_QUESTIONS,
].flat();
