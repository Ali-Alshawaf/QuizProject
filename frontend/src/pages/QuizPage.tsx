import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { quizApi } from '../services/api';
import { QuizRunner } from '../components/QuizRunner';
import { useLang } from '../context/LangContext';
import { useT } from '../i18n/translations';
import type { QuizDetail } from '../types';

export default function QuizPage() {
  const { id }    = useParams<{ id: string }>();
  const navigate  = useNavigate();
  const { lang }  = useLang();
  const tr        = useT(lang);
  const ar        = lang === 'ar';
  const [quiz, setQuiz]       = useState<QuizDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState('');
  const [isPrivate, setIsPrivate] = useState(false);

  useEffect(() => {
    if (!id) return;
    quizApi.getById(Number(id), { taking: true })
      .then(q => {
        // Redirect STEP quizzes to the dedicated STEP exam page
        if (q.examMode === 'step') {
          navigate(`/step/exam/${id}`, { replace: true });
          return;
        }
        setQuiz(q);
      })
      .catch(err => {
        if (axios.isAxiosError(err) && err.response?.status === 403) {
          setIsPrivate(true);
        } else {
          setError(tr.errGeneral);
        }
      })
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <div className="page-center"><div className="spinner" /></div>;

  if (isPrivate) return (
    <div className="page-center">
      <div style={{ textAlign: 'center', maxWidth: 400, padding: '2rem 1.5rem' }}>
        <div style={{
          width: 72, height: 72, borderRadius: '50%', margin: '0 auto 1.5rem',
          background: 'linear-gradient(135deg, var(--violet-100), var(--violet-200))',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: '2rem',
        }}>🔒</div>
        <h2 style={{ fontWeight: 800, fontSize: '1.35rem', color: 'var(--text)', marginBottom: '.5rem' }}>
          {ar ? 'هذا الاختبار خاص' : 'This quiz is private'}
        </h2>
        <p style={{ color: 'var(--muted)', fontSize: '.9rem', marginBottom: '1.5rem', lineHeight: 1.6 }}>
          {ar
            ? 'لا يمكنك الوصول إلى هذا الاختبار لأن المالك جعله خاصًا.'
            : 'The owner has made this quiz private. You need to be the owner to access it.'}
        </p>
        <button className="btn btn-primary" onClick={() => navigate('/')}>
          {ar ? 'العودة للرئيسية' : 'Go to Home'}
        </button>
      </div>
    </div>
  );

  if (error || !quiz) return (
    <div className="page page-center">
      <div style={{ textAlign: 'center' }}>
        <div className="alert alert-error">{error || tr.errGeneral}</div>
        <button className="btn btn-ghost" style={{ marginTop: '1rem' }}
          onClick={() => navigate('/quizzes')}>← {tr.backDashboard}</button>
      </div>
    </div>
  );

  return <QuizRunner quiz={quiz} />;
}
