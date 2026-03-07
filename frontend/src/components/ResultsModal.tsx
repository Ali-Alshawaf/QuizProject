import { useEffect, useState } from 'react';
import { attemptApi } from '../services/api';
import { useLang } from '../context/LangContext';
import { useT } from '../i18n/translations';

interface ResultsModalProps {
  isOpen: boolean;
  onClose: () => void;
  quizId: number;
}

interface Attempt {
  id: number;
  score: number;
  timeTakenSeconds: number;
  completedAt: string;
  userName: string;
}

export default function ResultsModal({ isOpen, onClose, quizId }: ResultsModalProps) {
  const { lang } = useLang();
  const tr = useT(lang);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setLoading(true);
      setError('');
      attemptApi.getForQuiz(quizId)
        .then(setAttempts)
        .catch(() => setError('Failed to load results'))
        .finally(() => setLoading(false));
    }
  }, [isOpen, quizId]);

  if (!isOpen) return null;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h3>{lang === 'ar' ? 'نتائج الاختبار' : 'Quiz Results'}</h3>
          <button className="modal-close" onClick={onClose}>×</button>
        </div>
        <div className="modal-body">
          {loading && <div className="spinner" />}
          {error && <div className="alert alert-error">{error}</div>}
          {!loading && !error && attempts.length === 0 && (
            <p>{lang === 'ar' ? 'لا توجد محاولات بعد' : 'No attempts yet'}</p>
          )}
          {!loading && !error && attempts.length > 0 && (
            <div className="results-list">
              {attempts.map((attempt, i) => (
                <div key={attempt.id} className="result-item">
                  <div className="result-header">
                    <span className="attempt-number">{attempt.userName} #{i + 1}</span>
                    <span className="score">{attempt.score}%</span>
                  </div>
                  <div className="result-details">
                    <span>{lang === 'ar' ? 'الوقت المستغرق' : 'Time taken'}: {Math.floor(attempt.timeTakenSeconds / 60)}:{(attempt.timeTakenSeconds % 60).toString().padStart(2, '0')}</span>
                    <span>{new Date(attempt.completedAt).toLocaleString()}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      <style>{`
        .modal-overlay {
          position: fixed;
          top: 0; left: 0; right: 0; bottom: 0;
          background: rgba(0,0,0,0.5);
          display: flex; align-items: center; justify-content: center;
          z-index: 1000;
        }
        .modal-content {
          background: white;
          border-radius: 12px;
          max-width: 500px;
          width: 90%;
          max-height: 80vh;
          overflow-y: auto;
          box-shadow: 0 10px 30px rgba(0,0,0,0.3);
        }
        .modal-header {
          display: flex; justify-content: space-between; align-items: center;
          padding: 1rem 1.5rem;
          border-bottom: 1px solid #eee;
        }
        .modal-header h3 { margin: 0; font-size: 1.25rem; }
        .modal-close { background: none; border: none; font-size: 1.5rem; cursor: pointer; }
        .modal-body { padding: 1.5rem; }
        .results-list { display: flex; flex-direction: column; gap: 1rem; }
        .result-item {
          padding: 1rem;
          border: 1px solid #ddd;
          border-radius: 8px;
          background: #f9f9f9;
        }
        .result-header {
          display: flex; justify-content: space-between; align-items: center;
          margin-bottom: 0.5rem;
        }
        .attempt-number { font-weight: bold; }
        .score { font-weight: bold; color: #007bff; }
        .result-details {
          display: flex; justify-content: space-between;
          font-size: 0.9rem; color: #666;
        }
        .spinner { width: 40px; height: 40px; border: 4px solid #f3f3f3; border-top: 4px solid #007bff; border-radius: 50%; animation: spin 1s linear infinite; margin: 0 auto; }
        @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
        .alert-error { color: #d9534f; background: #f2dede; border: 1px solid #ebccd1; padding: 0.75rem; border-radius: 4px; margin-bottom: 1rem; }
      `}</style>
    </div>
  );
}