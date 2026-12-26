export const ELITE_COMBAT_QUESTION_COUNT = 3 as const;
export const ELITE_ENEMY_ATTACK_DAMAGE = 8 as const;

export type EliteCombatResult =
  | "perfectVictory"
  | "normalVictory"
  | "hardVictory"
  | "enemyEscaped";

export type EliteCombatResolutionInput = {
  answers: readonly { isCorrect: boolean }[];
};

export type EliteCombatResolution = {
  result: EliteCombatResult;
  correctAnswerCount: number;
  scheduledQuestionCount: number;
  plannedEnemyAttackCount: number;
  suppressFinalEnemyTurn: boolean;
};

/** `questionCount`: 3 everywhere except Unit 3, whose elites ask 1–4 (final release hotfix: 10 questions per attempt). */
export function resolveEliteCombat({
  answers,
}: EliteCombatResolutionInput, questionCount: number = ELITE_COMBAT_QUESTION_COUNT): EliteCombatResolution {
  if (answers.length !== questionCount) {
    throw new Error(
      `[EliteCombatResolver] exactly ${questionCount} answers are required`,
    );
  }

  const correctAnswerCount = answers.filter((answer) => answer.isCorrect).length;
  const suppressFinalEnemyTurn =
    correctAnswerCount === questionCount;
  const result: EliteCombatResult =
    correctAnswerCount === questionCount
      ? "perfectVictory"
      : "enemyEscaped";

  return {
    result,
    correctAnswerCount,
    scheduledQuestionCount: questionCount,
    plannedEnemyAttackCount: questionCount - 1 + (suppressFinalEnemyTurn ? 0 : 1),
    suppressFinalEnemyTurn,
  };
}
