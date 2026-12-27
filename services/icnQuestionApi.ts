import { ExamType, Question, Subject } from "../types";

const API_BASE = "https://spherelearn.name.ng/api/question-bank";
const MANIFEST_URL = `${API_BASE}/manifest-unified-v2.json`;
const MANIFEST_CACHE = "examply-unified-question-manifest-v2";
const QUESTION_DB = "examply-unified-question-bank-v2";
const QUESTION_DB_VERSION = 1;
const QUESTION_KEY_STORE = "keys";
const QUESTION_PACK_STORE = "encrypted-packs";

type ManifestEntry = {
  subject: string;
  examType: string;
  examYear: number;
  path: string;
  count: number;
  sha256: string;
};

type Manifest = {
  schemaVersion: number;
  bankVersion: string;
  sourceLabel?: string;
  recordsRead?: number;
  recordsImported?: number;
  recordsRejected?: number;
  files: ManifestEntry[];
};

type UnifiedQuestion = {
  sourceId?: string | number;
  subject?: string;
  topic?: string;
  subtopic?: string;
  questionText?: string;
  optionA?: string;
  optionB?: string;
  optionC?: string;
  optionD?: string;
  correctAnswer?: string;
  explanation?: string;
  commonTrap?: string;
  imageAsset?: string | null;
  examYear?: string | number;
};

const text = (value: unknown) =>
  typeof value === "string" ? value.trim() : value == null ? "" : String(value).trim();

const normalizeSubject = (value: string) =>
  text(value).toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, " ").trim();

const subjectForManifest = (subject: Subject): string => {
  if (subject === Subject.CRS) return "Christian Religious Studies";
  if (subject === Subject.IRS) return "Islamic Studies";
  return String(subject);
};

const parseAnswerIndex = (value: unknown): number | null => {
  const answer = text(value).toUpperCase();
  if (/^[A-D]$/.test(answer)) return answer.charCodeAt(0) - 65;
  const numeric = Number(answer);
  return Number.isInteger(numeric) && numeric >= 0 && numeric <= 3 ? numeric : null;
};

const sha256Hex = async (value: string): Promise<string> => {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
};

const fetchText = async (url: string, cacheName: string): Promise<string | null> => {
  const cache = typeof caches !== "undefined" ? await caches.open(cacheName) : null;
  try {
    const response = await fetch(url, {
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
    if (!response.ok) throw new Error(`UnifiedQuestions API returned ${response.status}`);
    const body = await response.text();
    if (cache) {
      await cache.put(url, new Response(body, {
        headers: { "Content-Type": "application/json; charset=utf-8" },
      }));
    }
    return body;
  } catch (error) {
    console.warn(`UnifiedQuestions source unavailable for ${url}; trying its cache.`, error);
    if (!cache) return null;
    try {
      const cached = await cache.match(url);
      return cached ? await cached.text() : null;
    } catch (cacheError) {
      console.warn("Cached UnifiedQuestions data could not be read.", cacheError);
      return null;
    }
  }
};


type EncryptedPack = { iv: string; ciphertext: string };

const openQuestionDb = (): Promise<IDBDatabase> => {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("Encrypted offline question storage is unavailable."));
  }
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(QUESTION_DB, QUESTION_DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(QUESTION_KEY_STORE)) db.createObjectStore(QUESTION_KEY_STORE);
      if (!db.objectStoreNames.contains(QUESTION_PACK_STORE)) db.createObjectStore(QUESTION_PACK_STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open encrypted question storage."));
  });
};

const readDbValue = async <T>(storeName: string, key: string): Promise<T | undefined> => {
  const db = await openQuestionDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readonly");
    const request = tx.objectStore(storeName).get(key);
    request.onsuccess = () => resolve(request.result as T | undefined);
    request.onerror = () => reject(request.error ?? new Error("Could not read encrypted question storage."));
    tx.oncomplete = () => db.close();
    tx.onerror = () => reject(tx.error ?? new Error("Encrypted question storage read failed."));
  });
};

const writeDbValue = async (storeName: string, key: string, value: unknown): Promise<void> => {
  const db = await openQuestionDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    tx.objectStore(storeName).put(value, key);
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error ?? new Error("Encrypted question storage write failed.")); };
    tx.onabort = () => { db.close(); reject(tx.error ?? new Error("Encrypted question storage write was cancelled.")); };
  });
};

const getQuestionEncryptionKey = async (): Promise<CryptoKey> => {
  const existing = await readDbValue<CryptoKey>(QUESTION_KEY_STORE, "aes-gcm-key");
  if (existing) return existing;
  const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  await writeDbValue(QUESTION_KEY_STORE, "aes-gcm-key", key);
  return key;
};

const toBase64 = (bytes: Uint8Array): string => {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
};

const fromBase64 = (value: string): Uint8Array => {
  const binary = atob(value);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
};

const saveEncryptedQuestionPack = async (path: string, body: string): Promise<void> => {
  const key = await getQuestionEncryptionKey();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    new TextEncoder().encode(body),
  );
  await writeDbValue(QUESTION_PACK_STORE, path, {
    iv: toBase64(iv),
    ciphertext: toBase64(new Uint8Array(ciphertext)),
  } satisfies EncryptedPack);
};

const readEncryptedQuestionPack = async (path: string): Promise<string | null> => {
  try {
    const encrypted = await readDbValue<EncryptedPack>(QUESTION_PACK_STORE, path);
    if (!encrypted) return null;
    const key = await getQuestionEncryptionKey();
    const plaintext = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: fromBase64(encrypted.iv) },
      key,
      fromBase64(encrypted.ciphertext),
    );
    return new TextDecoder().decode(plaintext);
  } catch (error) {
    console.warn("Could not decrypt the saved question pack; it will be downloaded again.", error);
    return null;
  }
};

const fetchEncryptedPackText = async (
  url: string,
  path: string,
  expectedSha256: string
): Promise<string | null> => {
  try {
    const response = await fetch(url, {
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
    if (!response.ok) throw new Error(`UnifiedQuestions pack request returned ${response.status}`);
    const body = await response.text();
    if ((await sha256Hex(body)) !== expectedSha256) {
      throw new Error("Downloaded question pack failed its SHA-256 integrity check.");
    }
    try {
      await saveEncryptedQuestionPack(path, body);
    } catch (storageError) {
      console.warn("Question pack is usable online, but could not be saved for offline use.", storageError);
    }
    return body;
  } catch (error) {
    console.warn(`Could not download ${path}; checking encrypted offline storage.`, error);
    const cached = await readEncryptedQuestionPack(path);
    if (cached && (await sha256Hex(cached)) === expectedSha256) return cached;
    return null;
  }
};

const getManifest = async (): Promise<Manifest | null> => {
  const body = await fetchText(MANIFEST_URL, MANIFEST_CACHE);
  if (!body) return null;
  try {
    const manifest = JSON.parse(body) as Manifest;
    if (manifest.bankVersion !== "unifiedquestions-v2" || !Array.isArray(manifest.files)) {
      console.error("The UnifiedQuestions v2 catalogue has an unsupported format.");
      return null;
    }
    return manifest;
  } catch (error) {
    console.error("The UnifiedQuestions v2 catalogue could not be parsed.", error);
    return null;
  }
};

const getCandidateEntries = (
  manifest: Manifest,
  subject: Subject,
  year: string
): ManifestEntry[] => {
  const wantedSubject = normalizeSubject(subjectForManifest(subject));
  const entries = manifest.files.filter(
    (entry) =>
      normalizeSubject(entry.subject) === wantedSubject &&
      entry.examType.toUpperCase() === "PRACTICE"
  );
  if (year === "Random") return entries;
  return entries.filter((entry) => entry.examYear === Number(year));
};

const readQuestionSet = async (entry: ManifestEntry): Promise<UnifiedQuestion[] | null> => {
  if (!/^unified-v2\/[a-z0-9-]+\/practice\/20\d{2}\.json$/.test(entry.path)) return null;
  const url = `${API_BASE}/${entry.path}`;
  const body = await fetchEncryptedPackText(url, entry.path, entry.sha256);
  if (!body) return null;

  try {
    const parsed: unknown = JSON.parse(body);
    if (!Array.isArray(parsed) || parsed.length !== entry.count) {
      console.warn(`UnifiedQuestions metadata mismatch for ${entry.path}; refusing this pack.`);
      return null;
    }
    return parsed as UnifiedQuestion[];
  } catch (error) {
    console.warn(`UnifiedQuestions pack could not be validated: ${entry.path}`, error);
    return null;
  }
};

const transformQuestions = (data: UnifiedQuestion[], subject: Subject): Question[] =>
  data.flatMap((item, index) => {
    const options = [text(item.optionA), text(item.optionB), text(item.optionC), text(item.optionD)];
    const correctOptionIndex = parseAnswerIndex(item.correctAnswer);
    const questionText = text(item.questionText);
    const explanationParts = [text(item.explanation), text(item.commonTrap) ? `Common trap: ${text(item.commonTrap)}` : ""].filter(Boolean);
    const explanation = explanationParts.join("\n\n");

    if (!questionText || options.some((option) => !option) || correctOptionIndex === null) return [];

    return [{
      id: item.sourceId ?? `unified-v2-${normalizeSubject(String(subject)).replace(/\s+/g, "-")}-${index}`,
      text: questionText,
      imageUrl: text(item.imageAsset) || undefined,
      imageAlt: "Question illustration",
      options,
      correctOptionIndex,
      explanation: explanation || "Review the topic and compare each option carefully.",
    }];
  });

/**
 * Main Examply practice loader. All exam selections now draw from the
 * licensed UnifiedQuestions v2 subject/year packs. The source data is
 * labelled practice material and is not represented as verified official papers.
 */
const retireLegacyQuestionCache = async (): Promise<void> => {
  if (typeof caches === "undefined") return;
  try {
    // This cache belonged to services/localQuestions.ts and must never be read again.
    await caches.delete("examply-question-bank-v1");
  } catch (error) {
    console.warn("Could not clear the retired legacy question cache.", error);
  }
};

export const getQuestionsFromIcnApi = async (
  _examType: ExamType,
  subject: Subject,
  year: string,
  count = 10
): Promise<{ questions: Question[]; sources: string[] } | null> => {
  await retireLegacyQuestionCache();
  const manifest = await getManifest();
  if (!manifest) return null;

  const entries = getCandidateEntries(manifest, subject, year);
  if (entries.length === 0) return null;

  const selectedEntries = year === "Random"
    ? [entries[Math.floor(Math.random() * entries.length)]]
    : entries;
  const sets = await Promise.all(selectedEntries.map(readQuestionSet));
  const allQuestions = sets.flatMap((set) => set ?? []);
  const normalized = transformQuestions(allQuestions, subject);
  if (normalized.length === 0) return null;

  const questions = normalized
    .sort(() => Math.random() - 0.5)
    .slice(0, Math.max(1, count));

  return {
    questions,
    sources: [
      "SphereLearn UnifiedQuestions v2",
      `Licensed practice bank: ${manifest.bankVersion}`,
      `Subject/year pack: ${subjectForManifest(subject)} · ${year === "Random" ? selectedEntries[0].examYear : year}`,
      "Practice material; not verified official past papers",
    ],
  };
};


/**
 * Loads Wounds to Wings through the shared UnifiedQuestions v2 manifest and
 * encrypted offline pack cache used by ordinary Examply practice questions.
 */
export const getWoundsToWingsRecordsFromQuestionBank = async (): Promise<Array<{
  id: string;
  question: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct_answer: string;
  explanation: string;
  tags: string[];
}> | null> => {
  const manifest = await getManifest();
  if (!manifest) return null;
  const entry = manifest.files.find(
    (file) =>
      normalizeSubject(file.subject) === normalizeSubject("Wounds to Wings") &&
      file.examType.toUpperCase() === "PRACTICE" &&
      file.path === "unified-v2/wounds-to-wings/practice/2026.json"
  );
  if (!entry) return null;
  const body = await fetchEncryptedPackText(`${API_BASE}/${entry.path}`, entry.path, entry.sha256);
  if (!body) return null;
  try {
    const records: Array<Record<string, unknown>> = JSON.parse(body);
    if (!Array.isArray(records) || records.length !== entry.count || records.length !== 330) return null;
    return records.map((record) => ({
      id: text(record.sourceId),
      question: text(record.questionText),
      option_a: text(record.optionA),
      option_b: text(record.optionB),
      option_c: text(record.optionC),
      option_d: text(record.optionD),
      correct_answer: text(record.correctAnswer),
      explanation: text(record.explanation),
      tags: Array.isArray(record.tags) ? record.tags.map(text) : [],
    }));
  } catch (error) {
    console.warn("Wounds to Wings question pack could not be parsed.", error);
    return null;
  }
};
