import axios from 'axios';
import type { AuthResponse, LoginRequest, RegisterRequest, QuizSummary, QuizDetail, SubmitAttemptRequest, AttemptResult, PerformanceAnalysis, StepExamConfig, StartStepExamRequest, QuizGroup, CommunityFeedResponse, CommunityQuiz } from '../types';

/**
 * Extracts a human-readable error message from any thrown value.
 * Covers: axios errors (with/without response), Error instances, and unknowns.
 */
export function apiError(err: unknown, lang = 'en'): string {
  const ar = lang === 'ar';
  if (axios.isAxiosError(err)) {
    if (!err.response) {
      return ar
        ? 'لا يمكن الوصول إلى الخادم. تحقق من اتصالك بالإنترنت.'
        : 'Cannot reach the server. Check your internet connection.';
    }
    const msg = err.response.data?.message;
    if (msg && typeof msg === 'string') return msg;
    return ar ? `خطأ ${err.response.status}` : `Error ${err.response.status}`;
  }
  if (err instanceof Error) return err.message;
  return ar ? 'حدث خطأ غير متوقع.' : 'An unexpected error occurred.';
}

/**
 * Extracts a field-keyed error map from a 422 response.
 * Shape: { errors: { fieldName: string[] } }
 * Returns {} if the error is not a 422 or has no fields.
 */
export function api422Fields(err: unknown): Record<string, string> {
  if (!axios.isAxiosError(err)) return {};
  if (err.response?.status !== 422) return {};
  const raw = err.response.data?.errors as Record<string, string[]> | undefined;
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, string> = {};
  for (const [key, msgs] of Object.entries(raw)) {
    if (Array.isArray(msgs) && msgs.length > 0) out[key] = msgs[0];
  }
  return out;
}

const api = axios.create({
  baseURL: '/api',
  headers: {
    'Cache-Control': 'no-cache, no-store, must-revalidate',
    'Pragma': 'no-cache',
    'Expires': '0',
  },
});

api.interceptors.request.use(cfg => {
  const s = localStorage.getItem('auth');
  if (s) cfg.headers.Authorization = `Bearer ${(JSON.parse(s) as AuthResponse).token}`;
  cfg.params = { ...cfg.params, _t: Date.now() };
  return cfg;
});

// When the server returns 401 (token expired / invalid), broadcast a global
// event so AuthContext can clear state and redirect to /login.
api.interceptors.response.use(
  res => res,
  err => {
    if (axios.isAxiosError(err) && err.response?.status === 401) {
      window.dispatchEvent(new CustomEvent('auth:session-expired'));
    }
    return Promise.reject(err);
  }
);

export const authApi = {
  register: (d: RegisterRequest) => api.post<AuthResponse>('/auth/register', d).then(r => r.data),
  login:    (d: LoginRequest)    => api.post<AuthResponse>('/auth/login',    d).then(r => r.data),
  updateProfile: (d: { displayName?: string; email?: string }) =>
    api.put<AuthResponse>('/auth/profile', d).then(r => r.data),
  changePassword: (d: { currentPassword: string; newPassword: string }) =>
    api.put<{ message: string }>('/auth/change-password', d).then(r => r.data),
};

export const quizApi = {
  getAll:    ()           => api.get<QuizSummary[]>('/quizzes').then(r => r.data),
  getPublic: ()           => api.get<QuizSummary[]>('/quizzes/public').then(r => r.data),
  getById:   (id: number, params?: { taking?: boolean }) =>
    api.get<QuizDetail>(`/quizzes/${id}`, { params }).then(r => r.data),

  publish: (id: number, isPublic: boolean) =>
    api.patch<{ id: number; isPublic: boolean }>(`/quizzes/${id}/publish`, { isPublic }).then(r => r.data),

  createEmpty: (body: { title: string; description?: string; maxAttempts?: number }) =>
    api.post<{ id: number }>(
      '/quizzes/create-empty', body
    ).then(r => r.data),

  generateFromFile: (fd: FormData) =>
    api.post<{ id: number; questionCount: number }>(
      '/quizzes/generate', fd,
      { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 600_000 }
    ).then(r => r.data),

  generateFromText: (body: {
    subject: string; title: string; description?: string;
    questionCount: number; difficulty: string;
    timeLimitSeconds?: number; isPublic: boolean;
  }) => api.post<{ id: number; questionCount: number }>(
      '/quizzes/generate-text', body, { timeout: 600_000 }
    ).then(r => r.data),

  extractQuestion: (body: { content: string }) =>
    api.post<{
      question: string;
      options: string[];
      correctAnswer: string;
      explanation: string;
    }>('/quizzes/extract-question', body, { timeout: 60_000 }).then(r => r.data),

  extractQuestions: (body: { content: string }) =>
    api.post<{
      questions: Array<{
        questionText: string;
        options: string[];
        correctAnswer: string;
        explanation: string;
      }>;
    }>('/quizzes/extract-questions', body, { timeout: 60_000 }).then(r => r.data),
  extractFromFile: (fd: FormData) =>
    api.post<{
      extractedText?: string;
      questions: Array<{
        questionText: string;
        options: string[];
        correctAnswer: string;
        explanation: string;
      }>;
    }>(
      '/quizzes/extract-file', fd,
      { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 600_000 }
    ).then(r => r.data),

  uploadQuestionImage: (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return api.post<{ url: string }>(
      '/quizzes/upload-image',
      fd,
      { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 60_000 }
    ).then(r => r.data);
  },
  delete: (id: number) => api.delete(`/quizzes/${id}`),
};

export const stepApi = {
  getConfig: () =>
    api.get<StepExamConfig>('/step/config').then(r => r.data),

  startExam: (body: StartStepExamRequest) =>
    api.post<{ id: number; questionCount: number; message: string }>(
      '/step/start', body, { timeout: 180_000 }
    ).then(r => r.data),
};

export const groupApi = {
  getAll:     ()                              => api.get<QuizGroup[]>('/quiz-groups').then(r => r.data),
  create:     (name: string)                  => api.post<QuizGroup>('/quiz-groups', { name }).then(r => r.data),
  rename:     (id: number, name: string)      => api.put<QuizGroup>(`/quiz-groups/${id}`, { name }).then(r => r.data),
  delete:     (id: number)                    => api.delete(`/quiz-groups/${id}`),
  addQuiz:    (groupId: number, quizId: number) => api.post(`/quiz-groups/${groupId}/quizzes/${quizId}`),
  removeQuiz: (groupId: number, quizId: number) => api.delete(`/quiz-groups/${groupId}/quizzes/${quizId}`),
};

export const communityApi = {
  getFeed: (params: {
    search?: string; type?: string; difficulty?: string;
    domain?: string; tag?: string; sort?: string; page?: number; limit?: number;
  }) => api.get<CommunityFeedResponse>('/community', { params }).then(r => r.data),

  getOne: (id: number) => api.get<CommunityQuiz>(`/community/${id}`).then(r => r.data),

  incrementAttempt: (id: number) =>
    api.post<{ attemptCount: number }>(`/community/${id}/attempt`).then(r => r.data),

  toggleLike: (id: number) =>
    api.post<{ liked: boolean; likeCount: number }>(`/community/${id}/like`).then(r => r.data),

  rate: (id: number, rating: number) =>
    api.post<{ averageRating: number; ratingCount: number; userRating: number }>(
      `/community/${id}/rate`, { rating }
    ).then(r => r.data),
};

export const attemptApi = {
  submit:  (d: SubmitAttemptRequest) => api.post<AttemptResult>('/attempts', d).then(r => r.data),
  getMine: () => api.get<{ id: number; quizId: number; quizTitle: string; score: number; completedAt: string }[]>('/attempts/my').then(r => r.data),
  getForQuiz: (quizId: number) => api.get<{ id: number; score: number; timeTakenSeconds: number; completedAt: string; userName: string }[]>(`/attempts/quiz/${quizId}`).then(r => r.data),
  canStart: (quizId: number) => api.get<{ canStart: boolean; currentAttempts?: number; maxAttempts?: number; reason?: string }>(`/attempts/can-start/${quizId}`).then(r => r.data),
  getWrongAnswers: (attemptId: number) => api.get<{ attemptId: number; wrongAnswers: import('../types').AnswerReview[] }>(`/attempts/${attemptId}/wrong-answers`).then(r => r.data),
  getPerformanceAnalysis: (attemptId: number) =>
    api.get<PerformanceAnalysis>(`/attempts/${attemptId}/performance-analysis`).then(r => r.data),
  generateWeakTopicsQuiz: (attemptId: number, maxQuestions = 10) =>
    api.post<{ quizId: number; title: string; questionCount: number }>(
      `/attempts/${attemptId}/generate-weak-topics-quiz`,
      { maxQuestions },
      { timeout: 120_000 }
    ).then(r => r.data),
};
