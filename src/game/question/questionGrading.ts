import type {
  Question,
  ShortAnswerQuestion,
  SubmittedAnswer,
} from "../../types/question";

export type NormalizedShortAnswer = {
  collapsed: string;
  withoutSpaces: string;
};

export function normalizeShortAnswer(value: string): NormalizedShortAnswer {
  const collapsed = value
    .normalize("NFKC")
    .replace(/\p{White_Space}+/gu, " ")
    .trim()
    .toLocaleLowerCase("ko-KR");

  return {
    collapsed,
    // spacing, punctuation and symbols never decide an answer (「건국, 준비 위원회」 = 「건국 준비 위원회」, 3ㆍ1 = 3·1 = 31);
    // ㆍ (U+318D, NFKC → U+119E) is the middle dot many Korean keyboards type
    withoutSpaces: collapsed.replace(/[\p{White_Space}\p{Punctuation}\p{Symbol}\u318D\u119E]+/gu, ""),
  };
}

/**
 * Final release hotfix · equivalent forms of a short answer (exact matches only — no substring or fuzzy matching):
 * - a person and the title textbooks give them: 「윤봉길」 = 「윤봉길 의사」, 「김좌진」 = 「김좌진 장군」,
 *   「유관순」 = 「유관순 열사」 (plus 안중근 · 이봉창 의사, 홍범도 장군 — the same convention); only that title
 * - a year: 「1950년」 = 「1950」 (any 3–4 digit year written as the whole answer)
 */
export const ANSWER_PERSON_TITLES: Readonly<Record<string, readonly string[]>> = {
  윤봉길: ["의사"], 김좌진: ["장군"], 유관순: ["열사"], 안중근: ["의사"], 이봉창: ["의사"], 홍범도: ["장군"],
};

export function expandAcceptedAnswer(accepted: string): string[] {
  const value = accepted.normalize("NFKC").replace(/\p{White_Space}+/gu, " ").trim();
  const out = new Set([accepted]);
  const year = value.match(/^(\d{3,4})\s*년$/u);
  if (year) out.add(year[1]);
  if (/^\d{3,4}$/u.test(value)) out.add(`${value}년`);
  for (const [name, titles] of Object.entries(ANSWER_PERSON_TITLES)) {
    if (value === name) titles.forEach((title) => out.add(`${name} ${title}`));
    titles.forEach((title) => { if (value.replace(/\s+/gu, "") === `${name}${title}`) out.add(name); });
  }
  return [...out];
}

export function isAcceptedShortAnswer(
  question: ShortAnswerQuestion,
  submitted: string,
): boolean {
  if (question.unorderedAnswerTokens) {
    // Preserve token boundaries: do not accept a sentence containing the words.
    let tokens = submitted.normalize("NFKC").trim()
      .split(/[\p{White_Space}\p{Punctuation}]+/u).filter(Boolean)
      .map((token) => normalizeShortAnswer(token).collapsed).sort();
    const expected = question.unorderedAnswerTokens
      .map((token) => normalizeShortAnswer(token).collapsed).sort();
    // Keep the previously accepted delimiter-free form, but consume the entire
    // input as known tokens rather than searching for substrings in a sentence.
    if (tokens.length === 1 && expected.length > 1) {
      const joined = tokens[0];
      const pattern = [...new Set(expected)].sort((a, b) => b.length - a.length)
        .map((token) => token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
      const matched = joined.match(new RegExp(pattern, "gu")) ?? [];
      if (matched.join("") === joined) tokens = matched.sort();
    }
    return tokens.length === expected.length &&
      tokens.every((token, index) => token === expected[index]);
  }
  const normalizedSubmitted = normalizeShortAnswer(submitted);

  return question.acceptedAnswers.flatMap(expandAcceptedAnswer).some((accepted) => {
    const normalizedAccepted = normalizeShortAnswer(accepted);
    return (
      normalizedSubmitted.collapsed === normalizedAccepted.collapsed ||
      normalizedSubmitted.withoutSpaces === normalizedAccepted.withoutSpaces
    );
  });
}

function sameStringSet(left: readonly string[], right: readonly string[]) {
  if (left.length !== right.length) {
    return false;
  }

  const leftSet = new Set(left);
  return leftSet.size === right.length && right.every((value) => leftSet.has(value));
}

export function gradeQuestion(
  question: Question,
  submittedAnswer: SubmittedAnswer,
): boolean {
  switch (question.type) {
    case "multipleChoice":
      return (
        typeof submittedAnswer === "string" &&
        submittedAnswer === question.correctAnswer
      );
    case "trueFalse":
      return (
        typeof submittedAnswer === "boolean" &&
        submittedAnswer === question.correctAnswer
      );
    case "multipleSelect":
      return (
        Array.isArray(submittedAnswer) &&
        sameStringSet(submittedAnswer, question.correctAnswers)
      );
    case "shortAnswer":
      return (
        typeof submittedAnswer === "string" &&
        isAcceptedShortAnswer(question, submittedAnswer)
      );
  }
}
