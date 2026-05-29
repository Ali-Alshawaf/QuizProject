export interface AuthResponse {
  userId: number; token: string; email: string; displayName: string; role: string;
}
export interface LoginRequest    { email: string; password: string; }
export interface RegisterRequest { email: string; password: string; displayName: string; }

export interface QuizSummary {
  id: number; title: string; description: string | null;
  questionCount: number; timeLimitSeconds: number | null;
  isPublic: boolean; createdAt: string;
  allowPrevious?: boolean;
  ownerId: number;
  examMode?: string | null;
  // Community metadata
  tags?: string;
  difficulty?: string | null;
  domain?: string | null;
  attemptCount?: number;
  averageRating?: number;
  ratingCount?: number;
}

export interface QuizDetail {
  id: number; title: string; description: string | null;
  timeLimitSeconds: number | null; isPublic: boolean; questions: Question[];
  allowPrevious?: boolean; ownerId: number; maxAttempts?: number | null;
  showAnswers?: boolean; allowDownload?: boolean; showPreview?: boolean;
  examMode?: string | null;
  // Community metadata
  tags?: string;
  difficulty?: string | null;
  domain?: string | null;
}

export interface Question {
  id: number; questionText: string; options: string[];
  correctAnswer: string; explanation: string; orderIndex: number;
  imageUrl?: string | null;
  stepCategory?: string | null;
  passageText?: string | null;
  passageGroupId?: string | null;
  topicDomain?: string | null;
}

export interface SubmitAttemptRequest {
  quizId: number; timeTakenSeconds: number; answers: AnswerSubmission[];
}
export interface AnswerSubmission { questionId: number; selectedAnswer: string | null; }

export interface AttemptResult {
  attemptId: number; score: number; correct: number; total: number; review: AnswerReview[];
}
export interface AnswerReview {
  questionId: number; questionText: string; options: string[];
  selectedAnswer: string | null; correctAnswer: string; isCorrect: boolean;
  explanation: string; imageUrl?: string | null;
  topic?: string; sectionReference?: string;
  certificationName?: string; sourceName?: string;
  stepCategory?: string | null;
}

export interface WeakTopic {
  topic: string;
  sectionReference: string;
  certificationName: string;
  sourceName: string;
  mistakeCount: number;
  questionIds: number[];
  references: string[];
}

export interface PerformanceAnalysis {
  attemptId: number;
  quizTitle: string;
  score: number;
  correct: number;
  wrong: number;
  skipped: number;
  total: number;
  weakTopics: WeakTopic[];
}

export type Answers = Record<number, string | null>;

export interface GenerateFromTextRequest {
  subject: string;
  title: string;
  description?: string;
  questionCount: number;
  difficulty: 'easy' | 'medium' | 'hard';
  timeLimitSeconds?: number;
  isPublic: boolean;
}

// ── STEP Mode ─────────────────────────────────────────────────────────────────

export type StepCategory = 'reading' | 'grammar' | 'vocabulary' | 'listening';

export interface StepSectionConfig {
  category: StepCategory;
  label: string;
  enabled: boolean;
  comingSoon: boolean;
  defaultCount: number;
}

export interface StepExamConfig {
  sections: StepSectionConfig[];
  defaultQuestionCount: number;
  minQuestions: number;
  maxQuestions: number;
  defaultTimeLimitMinutes: number;
}

export interface StepSectionRequest {
  category: StepCategory;
  questionCount: number;
}

export interface StartStepExamRequest {
  sections: StepSectionRequest[];
  timed: boolean;
  timeLimitSeconds?: number;
  difficulty: string;
}

// ── Quiz Groups ────────────────────────────────────────────────────────────────
export interface QuizGroup {
  id: number;
  name: string;
  createdAt: string;
  quizIds: number[];
}

// ── Community ─────────────────────────────────────────────────────────────────
export interface CommunityQuiz {
  id: number;
  title: string;
  description: string | null;
  questionCount: number;
  timeLimitSeconds: number | null;
  createdAt: string;
  ownerId: number;
  creatorName: string;
  examMode: string | null;
  tags: string;
  difficulty: string | null;
  domain: string | null;
  attemptCount: number;
  averageRating: number;
  ratingCount: number;
  likeCount: number;
  userHasLiked: boolean;
  userRating: number | null;
}

export interface CommunityFeedResponse {
  total: number;
  page: number;
  limit: number;
  items: CommunityQuiz[];
}
