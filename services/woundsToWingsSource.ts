import type { WoundsToWingsRecord } from "./woundsToWingsPractice";
import { getWoundsToWingsRecordsFromQuestionBank } from "./icnQuestionApi";

/**
 * Wounds to Wings uses the same UnifiedQuestions v2 manifest, question-bank
 * API, SHA-256 validation, and encrypted offline pack cache as Examply practice.
 */
export const fetchWoundsToWingsRecords = async (): Promise<WoundsToWingsRecord[]> => {
  const records = await getWoundsToWingsRecordsFromQuestionBank();
  if (!records?.length) {
    throw new Error("Wounds to Wings is not available in the UnifiedQuestions question bank yet. Connect to the internet and try again.");
  }
  return records;
};
