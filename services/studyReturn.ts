import { ExamType, Question, Subject } from '../types';

export type StudyReturnSession = {
  version: 1;
  activityType: 'past_questions';
  examType: ExamType;
  subject: Subject;
  mode: 'STUDY' | 'TEST';
  questions: Question[];
  sources: string[];
  currentIndex: number;
  answers: Record<string | number, number>;
  metadata?: { woundsToWingsChapters?: number[] };
  updatedAt: number;
};

const STORAGE_KEY = 'examply_study_return_v1';
const DISMISSED_KEY = 'examply_study_return_dismissed_v1';
export const STUDY_RETURN_EVENT = 'examply:study-return-updated';

export const getStudyReturnSession = (): StudyReturnSession | null => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StudyReturnSession;
    if (
      parsed?.version !== 1 ||
      parsed.activityType !== 'past_questions' ||
      !Array.isArray(parsed.questions) ||
      parsed.questions.length === 0 ||
      !Number.isInteger(parsed.currentIndex) ||
      parsed.currentIndex < 0 ||
      parsed.currentIndex >= parsed.questions.length
    ) return null;
    return parsed;
  } catch {
    return null;
  }
};

export const saveStudyReturnSession = (
  session: Omit<StudyReturnSession, 'version' | 'activityType' | 'updatedAt'>
): void => {
  const next: StudyReturnSession = {
    ...session,
    version: 1,
    activityType: 'past_questions',
    updatedAt: Date.now(),
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    localStorage.removeItem(DISMISSED_KEY);
    window.dispatchEvent(new CustomEvent<StudyReturnSession | null>(STUDY_RETURN_EVENT, { detail: next }));
  } catch (error) {
    console.warn('Could not save study return state locally:', error);
  }
};

export const clearStudyReturnSession = (): void => {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch (error) {
    console.warn('Could not clear study return state:', error);
  }
  window.dispatchEvent(new CustomEvent<StudyReturnSession | null>(STUDY_RETURN_EVENT, { detail: null }));
};

export const getStudyReturnSessionForDashboard = (): StudyReturnSession | null => {
  try {
    if (localStorage.getItem(DISMISSED_KEY) === 'true') return null;
  } catch { /* Treat inaccessible storage as not dismissed. */ }
  return getStudyReturnSession();
};

export const dismissStudyReturnSession = (): void => {
  try { localStorage.setItem(DISMISSED_KEY, 'true'); } catch (error) {
    console.warn('Could not hide Study Return card:', error);
  }
  window.dispatchEvent(new CustomEvent<StudyReturnSession | null>(STUDY_RETURN_EVENT, { detail: null }));
};
