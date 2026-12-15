// ============================================================
// JEE CBT Simulator — Shared Types
// ============================================================

export type ExamType = 'JEE_MAIN' | 'JEE_ADVANCED';

export type QuestionType =
  | 'SINGLE_CORRECT'
  | 'MULTI_CORRECT'
  | 'NUMERICAL'
  | 'MATCHING_LIST';

export type PartialMarkingMode = 'JEE_ADV_PARTIAL' | 'NONE';

export type NumericalRule =
  | 'EXACT'
  | 'ROUND_OR_TRUNCATE_2_DECIMALS'
  | 'NEAREST_INTEGER';

export type QuestionStatus =
  | 'NOT_VISITED'
  | 'NOT_ANSWERED'
  | 'ANSWERED'
  | 'MARKED_FOR_REVIEW'
  | 'ANSWERED_AND_MARKED_FOR_REVIEW';

// ----- Section & Paper Metadata -----
export interface SectionRule {
  sectionName: string;
  questionType: QuestionType;
  /** 1-based inclusive range per subject block (e.g. Physics Q1-Q4) */
  questionRange: { start: number; end: number };
  fullMarks: number;
  negativeMarks: number;
  partialMarkingMode: PartialMarkingMode;
  maxAttempts?: number; // optional cap (JEE Main Numerical Section B)
  numericalRule?: NumericalRule;
}

export interface SubjectInfo {
  name: string; // 'PHYSICS' | 'CHEMISTRY' | 'MATHEMATICS'
  questionRange: { start: number; end: number }; // 1-based global
  sections: SectionRule[];
}

export type PaperLibraryStatus = 'READY' | 'UPCOMING';

export interface PaperMetadata {
  id: string; // uuid
  title: string;
  examType: ExamType;
  durationMinutes: number;
  totalMarks: number;
  totalQuestions: number;
  subjects: SubjectInfo[];
  constantsPageIndex?: number; // 0-based PDF page
  topicsCovered?: Record<string, string[]>; // subject -> topics
  questionChapters?: Record<number, string>; // qNum -> chapter name
  createdAt?: number; // Date.now() when added to database
  scheduledFor?: string; // Optional YYYY-MM-DD date for upcoming papers
  paperStatus?: PaperLibraryStatus; // 'READY' | 'UPCOMING'
  sourceTag?: string; // e.g., 'NTA', 'PW', 'Allen', 'Starter Pack', 'Custom'
  description?: string;
  isStarter?: boolean;
}

// ----- Question Image Data -----
export interface QuestionSlice {
  qNum: number; // 1-based
  imageBlob: Blob;
  aspectRatio: number; // width/height — used to flag anomalies
  sourcePages: number[]; // 0-based page indices
  isFlagged?: boolean; // unusual aspect ratio
  subject?: string;
  questionType?: QuestionType;
}

// ----- Exam State -----
export type UserResponse =
  | { type: 'single'; value: string } // 'A' | 'B' | 'C' | 'D'
  | { type: 'multi'; values: string[] } // ['A','C']
  | { type: 'numerical'; value: string }; // '-4.25'

export interface QuestionState {
  qNum: number;
  status: QuestionStatus;
  response?: UserResponse;
  timeSpentMs: number; // milliseconds spent viewing this question
  lastViewedAt?: number; // Date.now() when focus switched to this question
  answerChanges?: number; // count of distinct response edits
  revisitCount?: number; // count of visits to this question
}

export interface ExamVisitEvent {
  qNum: number;
  subjectName: string;
  enteredAt: number; // wall-clock Date.now()
  leftAt?: number; // wall-clock Date.now()
  elapsedExamMs: number; // active exam ms at entry (excluding pauses)
  durationMs: number;
  outcomeAction?: 'OPENED' | 'ANSWERED' | 'CLEARED' | 'MARKED_REVIEW' | 'SKIPPED';
  answerSnapshot?: string;
  wasMarkedForReview?: boolean;
}

export interface ExamSession {
  id: string;
  paperId: string;
  startedAt: number; // Date.now()
  pausedMs: number; // cumulative paused milliseconds
  isPaused: boolean;
  pauseStartedAt?: number; // Date.now() when paused (persisted in IndexedDB across reloads/exits)
  hasAcceptedInstructions?: boolean;
  submittedAt?: number;
  questions: QuestionState[]; // indexed by qNum-1
  activeQNum: number;
  activeSubjectName: string;
  visitLog?: ExamVisitEvent[];
}

export type MistakeTag =
  | 'CONCEPT_GAP'
  | 'SILLY_MISTAKE'
  | 'CALCULATION'
  | 'TIME_PRESSURE'
  | 'GUESSED'
  | 'IMPORTANT';

export interface QuestionNote {
  paperId: string;
  qNum: number;
  bookmarked: boolean;
  mistakeTag?: MistakeTag;
  note: string;
  updatedAt: number;
}

// ----- Answer Key -----
export type AnswerKeyValue =
  | string // 'A', 'B,C,D', '60', '1.72-1.75', '2 OR 4', 'BONUS'
  | { min: number; max: number }
  | { values: (number | { min: number; max: number })[] };

export interface AnswerKeyEntry {
  qNum: number;
  answer: AnswerKeyValue;
  isBonus?: boolean;
  bonusToAttemptedOnly?: boolean;
}

export interface AnswerKey {
  paperId: string;
  entries: AnswerKeyEntry[];
}

// ----- Evaluation Results -----
export interface QuestionResult {
  qNum: number;
  marksAwarded: number;
  status: 'CORRECT' | 'PARTIAL' | 'INCORRECT' | 'UNATTEMPTED' | 'BONUS';
  reason: string; // human-readable explanation
  userResponse?: UserResponse;
  officialAnswer: AnswerKeyValue;
  timeSpentMs: number;
}

export interface SubjectResult {
  subjectName: string;
  score: number;
  maxScore: number;
  correct: number;
  partial: number;
  incorrect: number;
  unattempted: number;
  accuracy: number;
  timeSpentMs: number;
  sections: SectionResult[];
}

export interface SectionResult {
  sectionName: string;
  score: number;
  maxScore: number;
  correct: number;
  partial: number;
  incorrect: number;
  unattempted: number;
}

export interface TestResult {
  id: string;
  paperId: string;
  sessionId: string;
  submittedAt: number;
  totalScore: number;
  maxScore: number;
  percentage: number;
  accuracy: number;
  attempted: number;
  correct: number;
  partial: number;
  incorrect: number;
  unattempted: number;
  totalTimeMs: number;
  subjects: SubjectResult[];
  questions: QuestionResult[];
  visitLog?: ExamVisitEvent[];
  answerChangesByQ?: Record<number, number>;
  revisitsByQ?: Record<number, number>;
}

// ----- UI/App State -----
export type AppView =
  | 'HOME'
  | 'TESTS'
  | 'UPLOAD'
  | 'PROCESSING'
  | 'PRE_TEST_REVIEW'
  | 'EXAM'
  | 'ANSWER_KEY_INPUT'
  | 'RESULTS';

export type Theme = 'DARK' | 'LIGHT';
export type CbtInterfaceMode = 'DEFAULT' | 'NTA';

export interface AppSettings {
  geminiApiKey: string;
  theme: Theme;
  invertQuestionImage: boolean;
  defaultModel: string;
  fallbackModel?: string; // Optional fallback model if primary fails after retries
  candidateName?: string;
  cbtInterface?: CbtInterfaceMode;
}
