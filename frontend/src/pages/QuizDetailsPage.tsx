import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { quizApi } from '../services/api';
import { useLang } from '../context/LangContext';
import { useT } from '../i18n/translations';
import type { QuizDetail } from '../types';

export default function QuizDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { lang } = useLang();
  const tr = useT(lang);

  const [quiz, setQuiz] = useState<QuizDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id) return;
    quizApi.getById(Number(id))
      .then(q => setQuiz(q))
      .catch(() => setError(tr.errGeneral))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <div className="page-center"><div className="spinner" /></div>;
  if (error || !quiz) return (
    <div className="page page-center">
      <div style={{ textAlign: 'center' }}>
        <div className="alert alert-error">{error || tr.errGeneral}</div>
        <button className="btn btn-ghost" style={{ marginTop: '1rem' }} onClick={() => navigate('/quizzes')}>← {tr.backDashboard}</button>
      </div>
    </div>
  );

  return (
    <div className="page" style={{ maxWidth: 800, margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
        <h1 style={{ fontSize: '1.4rem', fontWeight: 800 }}>{quiz.title}</h1>
        <div style={{ display: 'flex', gap: '.6rem' }}>
          <button className="btn btn-ghost" onClick={() => navigate(`/quiz/edit/${quiz.id}`)}>{tr.edit}</button>
          <button className="btn btn-primary" onClick={() => navigate(`/quiz/${quiz.id}`)}>{tr.startQuiz}</button>
        </div>
      </div>

      {quiz.description && <div className="card" style={{ padding: '1rem', marginBottom: '1rem' }}>{quiz.description}</div>}

      <div style={{ display: 'flex', gap: '1rem', marginBottom: '1rem' }}>
        <div className="badge badge-green">{quiz.questions.length} {tr.questions}</div>
        {quiz.timeLimitSeconds && <div className="badge badge-warn">⏱ {Math.floor(quiz.timeLimitSeconds / 60)}{lang === 'ar' ? ' دق' : ' min'}</div>}
        <div className="badge">{quiz.allowPrevious ? (lang === 'ar' ? 'يسمح بالرجوع' : 'Allow previous') : (lang === 'ar' ? 'لا يسمح بالرجوع' : 'No previous')}</div>
      </div>

      <div>
        {quiz.questions.map((q, i) => (
          <div key={q.id} className="card" style={{ padding: '1rem', marginBottom: '.75rem' }}>
            <div style={{ fontWeight: 700, marginBottom: '.5rem' }}>Q{i + 1}. {q.questionText}</div>
            <div style={{ display: 'flex', gap: '.5rem', flexWrap: 'wrap' }}>
              {q.options.map((opt, oi) => (
                <span key={oi} className={opt === q.correctAnswer ? 'badge badge-green' : 'badge badge-muted'}>{opt}</span>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

