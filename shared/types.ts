export type SubjectCode =
  | "GA"
  | "EM"
  | "DMS"
  | "DLD"
  | "COA"
  | "DSA"
  | "TOC"
  | "CD"
  | "OS"
  | "DBMS"
  | "CN";

export type QuestionType = "MCQ" | "MSQ" | "NAT";

export type QuestionSection = "General Aptitude" | "Technical & Engineering Mathematics";

export type PaletteStatus =
  | "not_visited"
  | "not_answered"
  | "answered"
  | "marked_review"
  | "answered_marked";

export type QuestionOriginBadge = "PYQ" | "NPTEL" | "NEW" | "AI" | "WORKED";

export interface QuestionTemplate {
  id: string;
  familyId: string;
  revision?: number;
  subject: SubjectCode;
  subtopic?: string;
  coverageTag?: string; // e.g. "C Programming", "Data Structures", "Algorithms" inside DSA
  topic: string;
  type: "MCQ" | "MSQ" | "NAT";
  marks: 1 | 2;
  difficulty: "Easy" | "Medium" | "Hard";
  prompt: string;
  codeSnippet?: string;
  diagramSvg?: string;
  options?: { key: "A" | "B" | "C" | "D"; text: string }[];
  correctAnswer: string | string[];
  natTolerance?: number;
  explanation: string;
  detailedSolution?: string;
  reasoningSteps?: string[];
  misconception?: string;
  originBadge?: QuestionOriginBadge;
  pyqRef?: string;
  gateOverflowUrl?: string;
  isWorkedExample?: boolean;
}

export interface Question {
  id: string;
  qNo: number;
  familyId?: string;
  revision?: number;
  section: QuestionSection;
  subject: SubjectCode;
  subtopic?: string;
  coverageTag?: string;
  topic: string;
  type: QuestionType;
  marks: 1 | 2;
  negativeMarks: number;
  difficulty: "Easy" | "Medium" | "Hard";
  prompt: string;
  codeSnippet?: string;
  diagramSvg?: string;
  options?: { key: "A" | "B" | "C" | "D"; text: string }[];
  correctAnswer: string | string[];
  natTolerance?: number;
  explanation: string;
  detailedSolution?: string;
  reasoningSteps?: string[];
  misconception?: string;
  source?: "curated" | "parametric" | "llm" | "nptel";
  originBadge?: QuestionOriginBadge;
  pyqRef?: string;
  gateOverflowUrl?: string;
  isWorkedExample?: boolean;
}

export interface UserQuestionResponse {
  answer: string | string[] | null;
  status: PaletteStatus;
  timeSpentSec: number;
}

export interface SubjectBreakdown {
  subject: SubjectCode;
  subjectName: string;
  totalQuestions: number;
  attempted: number;
  correct: number;
  wrong: number;
  unattempted: number;
  maxMarks: number;
  obtainedMarks: number;
  accuracy: number;
}

export interface QuestionEvaluation {
  questionId: string;
  qNo: number;
  subject: SubjectCode;
  type: QuestionType;
  maxMarks: number;
  userAnswer: string | string[] | null;
  correctAnswer: string | string[];
  outcome: "correct" | "wrong" | "unattempted";
  marksAwarded: number;
}

export interface AttemptSummary {
  totalQuestions: number;
  attempted: number;
  correct: number;
  wrong: number;
  unattempted: number;
  totalMarks: number;
  obtainedMarks: number;
  accuracy: number;
  aptitudeMarks: number;
  aptitudeMaxMarks: number;
  technicalMarks: number;
  technicalMaxMarks: number;
  subjectBreakdown: SubjectBreakdown[];
  questionResults: QuestionEvaluation[];
}

export type TestCategory = "full" | "subject" | "repeated" | "nptel" | "mistake";

export interface MockTest {
  id: string;
  title: string;
  subtitle: string;
  kind: "full" | "subject";
  category?: TestCategory;
  subject: SubjectCode | "ALL";
  source: "imported" | "parametric" | "llm";
  sourceLabel?: string;
  ownerUserId?: string | null;
  durationMinutes: number;
  totalMarks: number;
  questions: Question[];
  createdAt: string;
}

export interface TestAttempt {
  id: string;
  userId?: string;
  username?: string;
  testId: string;
  testTitle: string;
  kind: "full" | "subject";
  category?: TestCategory;
  subject: SubjectCode | "ALL";
  origin: "imported" | "user";
  sourceLabel?: string;
  startedAt: string;
  submittedAt: string;
  timeSpentSeconds: number;
  responses: Record<string, UserQuestionResponse>;
  summary: AttemptSummary;
  rank?: number;
  totalAttemptedUsers?: number;
}

export interface AuthUser {
  id: string;
  username: string;
  displayName: string;
  role: "user" | "admin";
  recoveryEmail?: string;
  aiDailyLimit: number; // -1 = unlimited
  aiUsedToday: number;
  mustChangePassword?: boolean;
  createdAt: string;
}

export interface FeedbackEntry {
  id: string;
  category: "feedback" | "brand_collab" | "bug";
  name: string;
  email: string;
  message: string;
  createdAt: string;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  displayName: string;
  score: number;
  totalMarks: number;
  accuracy: number;
  timeSpentSeconds: number;
  submittedAt: string;
}

export interface MistakeItem {
  questionKey: string; // canonical hash/id
  questionId: string;
  testId: string;
  testTitle: string;
  subject: SubjectCode;
  topic: string;
  marks: 1 | 2;
  status: "active" | "rectified";
  wrongCount: number;
  lastWrongAt: string;
  rectifiedAt?: string;
  question: Question;
}

export interface AdminAnalytics {
  totalUsers: number;
  totalUniqueVisitors: number;
  dau: number;
  wau: number;
  mau: number;
  avgSessionMinutes: number;
  totalStudyHours: number;
  totalAttempts: number;
  fullAttempts: number;
  subjectAttempts: number;
  mistakeAttempts: number;
  popularTests: { testId: string; title: string; attempts: number; avgScore: number }[];
  popularSubjects: { subject: string; attempts: number }[];
  dailyTraffic: { date: string; visitors: number; attempts: number; avgMinutes: number }[];
  recentUsers: {
    username: string;
    displayName: string;
    role: string;
    attemptsCount: number;
    lastActiveAt: string;
  }[];
  feedbacks: FeedbackEntry[];
}

export interface LlmSettings {
  provider: "gemini" | "openai" | "groq" | "openrouter" | "ollama";
  apiKey: string;
  model: string;
  baseUrl?: string;
}

export interface PortalDatabase {
  user: AuthUser | null;
  tests: MockTest[];
  attempts: TestAttempt[];
  mistakes: MistakeItem[];
  ranksByTestId: Record<string, { rank: number; totalUsers: number; bestScore: number }>;
}
