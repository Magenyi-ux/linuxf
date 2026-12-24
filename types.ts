
export enum ExamType {
  JAMB = 'JAMB',
  WAEC = 'WAEC',
  NECO = 'NECO',
  STUDY_RAND = 'Study Rand'
}

export enum Subject {
  // Compulsory
  MATHEMATICS = 'Mathematics',
  ENGLISH = 'English Language',
  
  // Science
  PHYSICS = 'Physics',
  CHEMISTRY = 'Chemistry',
  BIOLOGY = 'Biology',
  FURTHER_MATHS = 'Further Mathematics',
  AGRIC_SCIENCE = 'Agricultural Science',
  GEOGRAPHY = 'Geography',

  // Commercial
  ECONOMICS = 'Economics',
  COMMERCE = 'Commerce',

  // Arts
  GOVERNMENT = 'Government',
  LITERATURE = 'Literature in English',
  HISTORY = 'History',
  CIVIC_EDUCATION = 'Civic Education',
  CRS = 'CRS',
  IRS = 'IRS',
  FRENCH = 'French',
  ARABIC = 'Arabic',
  COMPUTER_STUDIES = 'Computer Studies',
  DIGITAL_TECHNOLOGIES = 'Digital Technologies',
  FINANCIAL_ACCOUNTING = 'Financial Accounting',
  FOODS_NUTRITION = 'Foods and Nutrition',
  MARKETING = 'Marketing',
  TECHNICAL_DRAWING = 'Technical Drawing',
  VISUAL_ART = 'Visual Art'
}

export interface Question {
  id: string | number;
  text: string;
  /** Curriculum topic supplied by the UnifiedQuestions dataset. */
  topic?: string;
  /** More specific topic label supplied by the UnifiedQuestions dataset. */
  subtopic?: string;
  imageUrl?: string;
  imageAlt?: string;
  options: string[];
  correctOptionIndex: number;
  explanation: string;
}

export interface Book {
  id: string; // e.g. "JAMB-Mathematics-2023"
  examType: ExamType;
  subject: Subject;
  year: string;
  questions: Question[];
  sources: string[];
  dateCreated: number;
  // Progress Tracking
  bestScore?: number;
  lastScore?: number;
  attempts?: number;
  usageCount?: number;
}

export interface UserProfile {
  id?: string;
  name?: string;
  email?: string;
  level: number;
  xp: number;
  streak: number;
  role: 'ADMIN' | 'USER';
  timeSpent: number; // in seconds
  isBanned: boolean;
  showChatBot?: boolean;
  chatBotPosition?: { x: number; y: number } | null;
}

export type ScreenState = 'HOME' | 'STREAM_SELECT' | 'EXAM_SELECT' | 'SUBJECT_SELECT' | 'YEAR_SELECT' | 'LOADING' | 'PRACTICE' | 'RESULTS' | 'PROFILE' | 'CHAT' | 'AUTH' | 'ADMIN' | 'STUDY_RAND_SUBJECTS' | 'STUDY_CHAT' | 'NOTE_GENERATOR' | 'FAILURE_ROOM';
