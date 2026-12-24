/**
 * One-time local migration plus server-controlled global cache invalidation.
 * The admin-only API increments its epoch; every client clears its downloaded
 * question packs the next time it tries to load questions.
 */
const RESET_KEY = "examply-question-cache-reset-v2-2026-12-20";
const QUESTION_DB = "examply-unified-question-bank-v2";
const CACHE_CONTROL_URL = "/api/question-bank/cache-control";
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

const getRemoteEpoch = async (): Promise<string | null> => {
  try {
    const response = await fetch(CACHE_CONTROL_URL, {
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
    if (!response.ok) return null;
    const payload = await response.json() as { epoch?: unknown };
    return typeof payload.epoch === "number" && Number.isSafeInteger(payload.epoch) && payload.epoch > 0
      ? `epoch:${Number(payload.epoch)}`
      : null;
  } catch {
    return null;
  }
};

export const ensureQuestionCacheReset = async (): Promise<void> => {
  if (typeof window === "undefined") return;
  try {
    const remoteEpoch = await getRemoteEpoch();
    const targetMarker = remoteEpoch ?? RESET_KEY;
    if (window.localStorage.getItem(RESET_KEY) === targetMarker) return;

    if (typeof caches !== "undefined") {
      const existing = await caches.keys();
      await Promise.all(existing
        .filter((name) => RETIRED_CACHE_NAMES.includes(name) || name.startsWith("examply-question-bank-"))
        .map((name) => caches.delete(name)));
    }

    await deleteDatabase(QUESTION_DB);
    window.localStorage.setItem(RESET_KEY, targetMarker);
  } catch (error) {
    // Do not mark the reset complete on failure; retry on the next question load.
    console.warn("UnifiedQuestions cache migration did not finish; it will retry.", error);
  }
};
