import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLang } from '../context/LangContext';
import { useT } from '../i18n/translations';
import { quizApi } from '../services/api';
import type { QuizSummary } from '../types';

export default function QuizzesPage() {
  const { lang, isRtl } = useLang();
  const tr              = useT(lang);
  const navigate        = useNavigate();
  const [quizzes, setQuizzes] = useState<QuizSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState('');

  useEffect(() => {
    quizApi.getAll()
      .then(setQuizzes)
      .catch(() => setError(tr.errGeneral))
      .finally(() => setLoading(false));
  }, []);

  const handleDelete = async (id: number) => {
    const msg = lang === 'ar' ? 'هل تريد حذف هذا الاختبار؟' : 'Delete this quiz?';
    if (!confirm(msg)) return;
    try {
      await quizApi.delete(id);
      setQuizzes(prev => prev.filter(q => q.id !== id));
    } catch (error) {
      console.error('Delete failed:', error);
      alert(lang === 'ar' ? 'فشل في حذف الاختبار. يرجى المحاولة مرة أخرى.' : 'Failed to delete quiz. Please try again.');
    }
  };

  const fmt = (iso: string) =>
    new Date(iso).toLocaleDateString(lang === 'ar' ? 'ar-SA' : 'en-US',
      { month: 'short', day: 'numeric', year: 'numeric' });

  return (
    <div className="page" dir={isRtl ? 'rtl' : 'ltr'}>
      <div className="container-wide">
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          marginBottom: '2rem', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <h1 style={{ fontWeight: 800, fontSize: '1.75rem', letterSpacing: '-.02em' }}>
              📚 {tr.myQuizzesTitle}
            </h1>
            <p style={{ color: 'var(--muted)', marginTop: '.3rem', fontSize: '.9rem' }}>
              {quizzes.length} {lang === 'ar' ? 'اختبار' : 'quizzes total'}
            </p>
          </div>
          <Link to="/chat" className="btn btn-primary">
            <span>✦</span> {tr.createQuiz}
          </Link>
        </div>

        {loading && <div className="spinner" />}
        {error   && <div className="alert alert-error">{error}</div>}

        {!loading && quizzes.length === 0 && (
          <div style={{ textAlign: 'center', padding: '4rem 2rem' }}>
            <div style={{ fontSize: '3.5rem', marginBottom: '1rem' }}>📭</div>
            <h3 style={{ fontWeight: 700, marginBottom: '.5rem', fontSize: '1.2rem' }}>{tr.noQuizzes}</h3>
            <p style={{ color: 'var(--muted)', marginBottom: '1.5rem' }}>{tr.noQuizzesHint}</p>
            <Link to="/chat" className="btn btn-primary">{tr.goToChat}</Link>
          </div>
        )}

        <div className="quiz-grid">
          {quizzes.map(quiz => (
            <div key={quiz.id} className="quiz-card">
              {/* Title row */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '.5rem' }}>
                <h3 style={{ fontWeight: 700, fontSize: '1rem', lineHeight: 1.35, flex: 1 }}>
                  {quiz.title}
                </h3>
                {quiz.isPublic && <span className="badge badge-green" style={{ flexShrink: 0 }}>
                  {lang === 'ar' ? 'عام' : 'Public'}
                </span>}
              </div>

              {/* Description */}
              {quiz.description && (
                <p style={{ color: 'var(--muted)', fontSize: '.83rem', lineHeight: 1.5 }}>
                  {quiz.description}
                </p>
              )}

              {/* Badges */}
              <div style={{ display: 'flex', gap: '.4rem', flexWrap: 'wrap' }}>
                <span className="badge badge-green">
                  {quiz.questionCount} {tr.questions}
                </span>
                {quiz.timeLimitSeconds && (
                  <span className="badge badge-warn">
                    ⏱ {Math.floor(quiz.timeLimitSeconds / 60)}{lang === 'ar' ? ' دقيقة' : ' min'}
                  </span>
                )}
              </div>

              {/* Date */}
              <p style={{ color: 'var(--muted2)', fontSize: '.75rem', marginTop: 'auto' }}>
                {tr.created}: {fmt(quiz.createdAt)}
              </p>

              {/* Actions */}
              <div style={{ display: 'flex', gap: '.5rem', marginTop: '.25rem' }}>
                <button className="btn btn-primary" style={{ flex: 1, fontSize: '.85rem', padding: '.55rem' }}
                  onClick={() => navigate(`/quiz/details/${quiz.id}`)}>
                  {tr.takeQuiz}
                </button>
                <button className="btn btn-ghost" style={{ fontSize: '.82rem', padding: '.55rem .75rem' }}
                  onClick={() => navigate(`/quiz/edit/${quiz.id}`)}>
                  ✏️
                </button>
                <button className="btn btn-ghost" style={{ fontSize: '.82rem', padding: '.55rem .75rem',
                  color: 'var(--danger)', borderColor: 'var(--danger)' }}
                  onClick={() => handleDelete(quiz.id)}>
                  🗑
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
