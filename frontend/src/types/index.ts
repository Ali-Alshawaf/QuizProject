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
}

export interface QuizDetail {
  id: number; title: string; description: string | null;
  timeLimitSeconds: number | null; isPublic: boolean; questions: Question[];
  allowPrevious?: boolean; ownerId: number; maxAttempts?: number | null;
}

export interface Question {
  id: number; questionText: string; options: string[];
  correctAnswer: string; explanation: string; orderIndex: number;
  imageUrl?: string | null;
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
  selectedAnswer: string | null; correctAnswer: string; isCorrect: boolean; explanation: string;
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
