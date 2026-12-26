export type NormalCombatOutcome =
  | "perfectVictory"
  | "hardVictory"
  | "enemyEscaped";

export type NormalCombatResolution = {
  outcome: NormalCombatOutcome;
  enemyAttackCount: number;
  enemyDefeated: boolean;
  correctAnswerCount: number;
};

/** Final release hotfix: any number of questions (Unit 3 fights ask 1–4); two answers behave exactly as before. */
export function resolveNormalCombat(
  answers: readonly boolean[],
): NormalCombatResolution {
  const correctAnswerCount = answers.filter(Boolean).length;
  const questionCount = Math.max(1, answers.length);

  if (correctAnswerCount === questionCount) {
    return {
      outcome: "perfectVictory",
      enemyAttackCount: questionCount - 1,
      enemyDefeated: true,
      correctAnswerCount,
    };
  }

  return {
    outcome: "enemyEscaped",
    enemyAttackCount: questionCount,
    enemyDefeated: false,
    correctAnswerCount,
  };
}
