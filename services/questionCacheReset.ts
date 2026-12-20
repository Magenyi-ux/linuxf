/**
 * One-time cache migration for the UnifiedQuestions v2 cutover.
 * This intentionally removes local question-pack caches and the cached manifest,
 * so updated clients must download the current catalogue and packs again.
 */
const RESET_KEY = "examply-question-cache-reset-v2-2026-12-20";
const QUESTION_DB = "examply-unified-question-bank-v2";
const RETIRED_CACHE_NAMES = [
  "examply-question-bank-v1",
  "examply-unified-question-manifest-v2",
];

const deleteDatabase = (name: string): Promise<void> =>
  new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      resolve();
      return;
    }
    const request = indexedDB.deleteDatabase(name);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error ?? new Error(`Could not delete IndexedDB database ${name}`));
    request.onblocked = () => reject(new Error(`Question cache reset is waiting for another open tab: ${name}`));
  });

export const ensureQuestionCacheReset = async (): Promise<void> => {
  if (typeof window === "undefined") return;
  try {
    if (window.localStorage.getItem(RESET_KEY) === "done") return;

    if (typeof caches !== "undefined") {
      const existing = await caches.keys();
      await Promise.all(existing
        .filter((name) => RETIRED_CACHE_NAMES.includes(name) || name.startsWith("examply-question-bank-"))
        .map((name) => caches.delete(name)));
    }

    await deleteDatabase(QUESTION_DB);
    window.localStorage.setItem(RESET_KEY, "done");
  } catch (error) {
    // Do not mark the reset complete on failure; retry on the next question load.
    console.warn("UnifiedQuestions cache migration did not finish; it will retry.", error);
  }
};
