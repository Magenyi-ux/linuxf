import { ExamType, Question, Subject } from "../types";

const API_BASE = "https://spherelearn.name.ng/api/question-bank";
const MANIFEST_URL = `${API_BASE}/manifest-unified-v2.json`;
const MANIFEST_CACHE = "examply-unified-question-manifest-v2";
const FILE_CACHE = "examply-unified-question-files-v2";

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
  const body = await fetchText(url, FILE_CACHE);
  if (!body) return null;

  try {
    if ((await sha256Hex(body)) !== entry.sha256) {
      console.warn(`UnifiedQuestions integrity check failed for ${entry.path}; refusing this pack.`);
      return null;
    }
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
export const getQuestionsFromIcnApi = async (
  examType: ExamType,
  subject: Subject,
  year: string,
  count = 10
): Promise<{ questions: Question[]; sources: string[] } | null> => {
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
