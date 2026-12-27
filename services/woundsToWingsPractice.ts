import type { Question } from "../types";

/**
 * Internal adapter for the Wounds to Wings practice set.
 *
 * This accepts records loaded from an approved source; it deliberately does not
 * import or bundle the unverified dataset into the public PWA.
 */
export type WoundsToWingsRecord = {
  id: string;
  question: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct_answer: string;
  explanation: string;
  tags: string[];
};

export type WoundsToWingsFocus = "mixed";
export type WoundsToWingsMode = "STUDY" | "TEST";

const answerIndex = (answer: string): number | null => {
  const normalized = answer.trim().toUpperCase();
  return /^[A-D]$/.test(normalized) ? normalized.charCodeAt(0) - 65 : null;
};

export const getWoundsToWingsChapter = (record: WoundsToWingsRecord): number | null => {
  const matches = record.tags
    .map((tag) => /^chapter-(\d{1,2})$/i.exec(tag.trim()))
    .filter((match): match is RegExpExecArray => Boolean(match))
    .map((match) => Number(match[1]))
    .filter((chapter) => Number.isInteger(chapter) && chapter >= 1 && chapter <= 11);

  return matches.length === 1 ? matches[0] : null;
};

/** Filters by explicit chapter tags; it never guesses chapter from question order. */
export const selectWoundsToWingsQuestions = (
  records: WoundsToWingsRecord[],
  selectedChapters: number[],
): Question[] => {
  const chapters = new Set(
    selectedChapters.filter((chapter) => Number.isInteger(chapter) && chapter >= 1 && chapter <= 11),
  );
  if (chapters.size === 0) return [];

  return records.flatMap((record) => {
    const chapter = getWoundsToWingsChapter(record);
    const correctOptionIndex = answerIndex(record.correct_answer);
    const options = [record.option_a, record.option_b, record.option_c, record.option_d]
      .map((option) => option.trim());

    if (
      !chapters.has(chapter ?? 0) ||
      !/^WTW-\d{4}$/.test(record.id) ||
      !record.question.trim() ||
      options.some((option) => !option) ||
      correctOptionIndex === null ||
      !record.explanation.trim()
    ) return [];

    return [{
      id: record.id,
      text: record.question.trim(),
      options,
      correctOptionIndex,
      explanation: record.explanation.trim(),
    }];
  });
};
