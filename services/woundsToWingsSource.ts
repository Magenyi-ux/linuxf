import type { WoundsToWingsRecord } from "./woundsToWingsPractice";

type WoundsToWingsApiResponse = {
  questions?: WoundsToWingsRecord[];
  error?: string;
};

/**
 * Fetches the private, server-approved Wounds to Wings question bank.
 * The browser never receives the private GitHub token. Practice sessions are
 * saved by the existing Study Return mechanism, so an opened session can resume
 * offline without changing the UnifiedQuestions cache or manifest.
 */
export const fetchWoundsToWingsRecords = async (): Promise<WoundsToWingsRecord[]> => {
  const response = await fetch("/api/wounds-to-wings", {
    method: "GET",
    headers: { Accept: "application/json" },
    cache: "no-store",
  });
  const payload = await response.json().catch(() => ({})) as WoundsToWingsApiResponse;
  if (!response.ok) {
    throw new Error(payload.error || "Wounds to Wings content is not enabled yet.");
  }
  if (!Array.isArray(payload.questions) || payload.questions.length === 0) {
    throw new Error("The Wounds to Wings question source returned no questions.");
  }
  return payload.questions;
};
