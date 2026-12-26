import type { Question } from "../../types/question";

/**
 * Final release hotfix: one key per distinct question — its stable id AND its normalised prompt + choices — so a
 * question that appears twice in a bank (same text under two ids) is still asked at most once per attempt. Two
 * questions sharing only a prompt but with different choices (u3f2-q16 / u3f6-q16) stay different questions.
 */
const normalise = (value: string) => value.normalize("NFKC").replace(/[\p{White_Space}\p{Punctuation}\p{Symbol}]+/gu, "").toLocaleLowerCase("ko-KR");

export function questionTextKey(question: Question): string {
  const options = "options" in question && Array.isArray(question.options) ? question.options.join("|") : "";
  return `${normalise(question.prompt)}#${normalise(options)}`;
}

/** Keeps the first of any questions sharing an id or a text key (order preserved). */
export function uniqueQuestions<T extends Question>(questions: readonly T[]): T[] {
  const ids = new Set<string>();
  const texts = new Set<string>();
  return questions.filter((question) => {
    const text = questionTextKey(question);
    if (ids.has(question.id) || texts.has(text)) return false;
    ids.add(question.id); texts.add(text);
    return true;
  });
}
