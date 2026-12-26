export type StudyReturnActivityType = 'ai_tutor' | 'notes' | 'flashcards';

export type StudyReturnActivity = {
  version: 1;
  activityType: StudyReturnActivityType;
  title: string;
  summary: string;
  payload: Record<string, unknown>;
  updatedAt: number;
};

const PREFIX = 'examply_study_return_activity_v1_';
const DISMISSED_KEY = 'examply_study_return_dismissed_v1';
export const STUDY_RETURN_ACTIVITY_EVENT = 'examply:study-return-activity-updated';

const readDismissed = (): StudyReturnActivityType[] => {
  try {
    const value = JSON.parse(localStorage.getItem(DISMISSED_KEY) || '[]');
    return Array.isArray(value) ? value.filter((item): item is StudyReturnActivityType => ['ai_tutor', 'notes', 'flashcards'].includes(item)) : [];
  } catch { return []; }
};

export const getStudyReturnActivity = (type: StudyReturnActivityType): StudyReturnActivity | null => {
  try {
    const raw = localStorage.getItem(PREFIX + type);
    if (!raw) return null;
    const value = JSON.parse(raw) as StudyReturnActivity;
    if (value?.version !== 1 || value.activityType !== type || typeof value.title !== 'string' || !value.payload || typeof value.payload !== 'object') return null;
    return value;
  } catch { return null; }
};

export const getStudyReturnActivities = (): StudyReturnActivity[] =>
  (['ai_tutor', 'notes', 'flashcards'] as StudyReturnActivityType[])
    .map(getStudyReturnActivity)
    .filter((value): value is StudyReturnActivity => Boolean(value) && !readDismissed().includes(value!.activityType));

export const saveStudyReturnActivity = (
  activity: Pick<StudyReturnActivity, 'activityType' | 'title' | 'summary' | 'payload'>
): void => {
  const next: StudyReturnActivity = { ...activity, version: 1, updatedAt: Date.now() };
  try {
    // Keep the local snapshot bounded and exclude large accidental payloads.
    const encoded = JSON.stringify(next);
    if (encoded.length > 350_000) {
      console.warn('Study Return snapshot was too large to store locally.');
      return;
    }
    localStorage.setItem(PREFIX + activity.activityType, encoded);
    const dismissed = readDismissed().filter(item => item !== activity.activityType);
    localStorage.setItem(DISMISSED_KEY, JSON.stringify(dismissed));
    window.dispatchEvent(new CustomEvent(STUDY_RETURN_ACTIVITY_EVENT));
  } catch (error) {
    console.warn('Could not save Study Return activity locally:', error);
  }
};

export const dismissStudyReturnActivity = (type: StudyReturnActivityType): void => {
  try {
    const dismissed = readDismissed();
    if (!dismissed.includes(type)) localStorage.setItem(DISMISSED_KEY, JSON.stringify([...dismissed, type]));
  } catch (error) { console.warn('Could not dismiss Study Return card:', error); }
  window.dispatchEvent(new CustomEvent(STUDY_RETURN_ACTIVITY_EVENT));
};

export const clearStudyReturnActivity = (type: StudyReturnActivityType): void => {
  try {
    localStorage.removeItem(PREFIX + type);
    localStorage.setItem(DISMISSED_KEY, JSON.stringify(readDismissed().filter(item => item !== type)));
  } catch (error) { console.warn('Could not clear Study Return activity:', error); }
  window.dispatchEvent(new CustomEvent(STUDY_RETURN_ACTIVITY_EVENT));
};
