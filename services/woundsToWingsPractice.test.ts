import { describe, expect, it } from "vitest";
import { selectWoundsToWingsQuestions, type WoundsToWingsRecord } from "./woundsToWingsPractice";

const makeRecord = (overrides: Partial<WoundsToWingsRecord> = {}): WoundsToWingsRecord => ({
  id: "WTW-0001",
  question: "Which option is correct?",
  option_a: "Option A",
  option_b: "Option B",
  option_c: "Option C",
  option_d: "Option D",
  correct_answer: "B",
  explanation: "The explanation.",
  tags: ["practice-set", "wounds-to-wings", "chapter-1"],
  ...overrides,
});

describe("selectWoundsToWingsQuestions", () => {
  it("selects only questions with explicit selected chapter tags", () => {
    const result = selectWoundsToWingsQuestions([
      makeRecord(),
      makeRecord({ id: "WTW-0002", tags: ["wounds-to-wings", "chapter-2"] }),
    ], [1]);
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe("WTW-0001");
  });

  it("maps answer letters to the existing practice engine answer index", () => {
    const result = selectWoundsToWingsQuestions([
      makeRecord({ correct_answer: "D" }),
    ], [1]);
    expect(result[0].correctOptionIndex).toBe(3);
  });

  it("rejects malformed records instead of guessing missing data", () => {
    const result = selectWoundsToWingsQuestions([
      makeRecord({ correct_answer: "E" }),
      makeRecord({ id: "not-a-wtw-id" }),
      makeRecord({ explanation: "" }),
    ], [1]);
    expect(result).toHaveLength(0);
  });

  it("returns no questions when no valid chapter is selected", () => {
    expect(selectWoundsToWingsQuestions([makeRecord()], [])).toEqual([]);
    expect(selectWoundsToWingsQuestions([makeRecord()], [12])).toEqual([]);
  });
});
