import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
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
  const [quiz, setQuiz]     = useState<QuizDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]   = useState('');

  useEffect(() => {
    if (!id) return;
    quizApi.getById(Number(id))
      .then(setQuiz)
      .catch(() => setError(tr.errGeneral))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <div className="page-center"><div className="spinner" /></div>;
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
