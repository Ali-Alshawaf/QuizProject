import axios from 'axios';
import type { AuthResponse, LoginRequest, RegisterRequest, QuizSummary, QuizDetail, SubmitAttemptRequest, AttemptResult } from '../types';

const api = axios.create({ baseURL: '/api' });

api.interceptors.request.use(cfg => {
  const s = localStorage.getItem('auth');
  if (s) cfg.headers.Authorization = `Bearer ${(JSON.parse(s) as AuthResponse).token}`;
  return cfg;
});

export const authApi = {
  register: (d: RegisterRequest) => api.post<AuthResponse>('/auth/register', d).then(r => r.data),
  login:    (d: LoginRequest)    => api.post<AuthResponse>('/auth/login',    d).then(r => r.data),
};

export const quizApi = {
  getAll:  ()           => api.get<QuizSummary[]>('/quizzes').then(r => r.data),
  getById: (id: number) => api.get<QuizDetail>(`/quizzes/${id}`).then(r => r.data),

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

export const attemptApi = {
  submit:  (d: SubmitAttemptRequest) => api.post<AttemptResult>('/attempts', d).then(r => r.data),
  getMine: () => api.get<{ id: number; quizId: number; quizTitle: string; score: number; completedAt: string }[]>('/attempts/my').then(r => r.data),
  getForQuiz: (quizId: number) => api.get<{ id: number; score: number; timeTakenSeconds: number; completedAt: string; userName: string }[]>(`/attempts/quiz/${quizId}`).then(r => r.data),
  canStart: (quizId: number) => api.get<{ canStart: boolean; currentAttempts?: number; maxAttempts?: number; reason?: string }>(`/attempts/can-start/${quizId}`).then(r => r.data),
};
