import { useEffect, useState } from 'react';
import { attemptApi } from '../services/api';
import { useLang } from '../context/LangContext';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faXmark, faTrophy, faClock, faCalendarDay, faUser } from '@fortawesome/free-solid-svg-icons';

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

function fmt(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function scoreColor(score: number) {
  if (score >= 80) return { bg: 'var(--emerald-50, #f0fdf4)', border: 'var(--emerald-200, #bbf7d0)', text: 'var(--emerald-700, #15803d)' };
  if (score >= 50) return { bg: 'var(--amber-50)',            border: 'var(--amber-200)',            text: 'var(--amber-700)'            };
  return           { bg: 'var(--rose-50)',                    border: 'var(--rose-200)',              text: 'var(--rose-700)'             };
}

export default function ResultsModal({ isOpen, onClose, quizId }: ResultsModalProps) {
  const { lang, isRtl } = useLang();
  const ar = lang === 'ar';
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setLoading(true);
    setError('');
    attemptApi.getForQuiz(quizId)
      .then(setAttempts)
      .catch(() => setError(ar ? 'فشل تحميل النتائج' : 'Failed to load results'))
      .finally(() => setLoading(false));
  }, [isOpen, quizId]);

  if (!isOpen) return null;

  return (
    <div className="modal-overlay" onClick={onClose} style={{ animation: 'overlayFadeIn .18s ease both' }}>
      <div
        dir={isRtl ? 'rtl' : 'ltr'}
        className="modal-panel"
        onClick={e => e.stopPropagation()}
        style={{
          width: '100%', maxWidth: 500,
          margin: 'auto', flexShrink: 0,
          animation: 'fadeUp .3s cubic-bezier(.22,.68,0,1.2) both',
        }}
      >
        {/* Header */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '1.25rem 1.5rem 1rem',
          borderBottom: '1px solid var(--border)',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '.6rem' }}>
            <div style={{
              width: 36, height: 36, borderRadius: 10, flexShrink: 0,
              background: 'linear-gradient(135deg, var(--amber-500), var(--amber-600))',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: 'white', fontSize: '.9rem',
            }}>
              <FontAwesomeIcon icon={faTrophy} />
            </div>
            <div>
              <p style={{ fontWeight: 700, fontSize: '.95rem', color: 'var(--text)', margin: 0 }}>
                {ar ? 'نتائج الاختبار' : 'Quiz Results'}
              </p>
              {attempts.length > 0 && (
                <p style={{ fontSize: '.75rem', color: 'var(--muted)', margin: 0 }}>
                  {attempts.length} {ar ? 'محاولة' : attempts.length === 1 ? 'attempt' : 'attempts'}
                </p>
              )}
            </div>
          </div>
          <button className="modal-close-btn" onClick={onClose}>
            <FontAwesomeIcon icon={faXmark} />
          </button>
        </div>

        {/* Body */}
        <div style={{ padding: '1.25rem 1.5rem 1.5rem', display: 'flex', flexDirection: 'column', gap: '.75rem' }}>

          {loading && (
            <div style={{ display: 'flex', justifyContent: 'center', padding: '2rem 0' }}>
              <span className="spinner-sm" style={{ width: 28, height: 28, borderWidth: 3 }} />
            </div>
          )}

          {error && (
            <div className="alert alert-error" style={{ borderRadius: 12, padding: '.85rem 1rem' }}>
              {error}
            </div>
          )}

          {!loading && !error && attempts.length === 0 && (
            <div style={{
              textAlign: 'center', padding: '2.5rem 1rem',
              color: 'var(--muted)', fontSize: '.9rem',
            }}>
              {ar ? 'لا توجد محاولات بعد' : 'No attempts yet'}
            </div>
          )}

          {!loading && !error && attempts.map((a, i) => {
            const sc = scoreColor(a.score);
            return (
              <div
                key={a.id}
                style={{
                  background: 'var(--surface2)',
                  border: '1.5px solid var(--border)',
                  borderRadius: 14, padding: '.9rem 1rem',
                  display: 'flex', alignItems: 'center', gap: '.85rem',
                }}
              >
                {/* Rank badge */}
                <div style={{
                  width: 28, height: 28, borderRadius: 8, flexShrink: 0,
                  background: i === 0
                    ? 'linear-gradient(135deg, var(--amber-500), var(--amber-600))'
                    : i === 1
                      ? 'linear-gradient(135deg, var(--slate-400), var(--slate-500))'
                      : 'var(--border)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  color: i < 2 ? 'white' : 'var(--muted)',
                  fontSize: '.72rem', fontWeight: 700,
                }}>
                  {i + 1}
                </div>

                {/* Info */}
                <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '.2rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '.35rem' }}>
                    <FontAwesomeIcon icon={faUser} style={{ fontSize: '.7rem', color: 'var(--muted)' }} />
                    <span style={{ fontSize: '.82rem', fontWeight: 600, color: 'var(--text)' }}>
                      {a.userName}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '.75rem', flexWrap: 'wrap' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '.3rem', fontSize: '.74rem', color: 'var(--muted)' }}>
                      <FontAwesomeIcon icon={faClock} />
                      {fmt(a.timeTakenSeconds)}
                    </span>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '.3rem', fontSize: '.74rem', color: 'var(--muted)' }}>
                      <FontAwesomeIcon icon={faCalendarDay} />
                      {new Date(a.completedAt).toLocaleDateString(ar ? 'ar-SA' : 'en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                    </span>
                  </div>
                </div>

                {/* Score pill */}
                <div style={{
                  flexShrink: 0,
                  background: sc.bg,
                  border: `1.5px solid ${sc.border}`,
                  color: sc.text,
                  borderRadius: 10, padding: '.3rem .75rem',
                  fontWeight: 700, fontSize: '.9rem',
                  minWidth: 52, textAlign: 'center',
                }}>
                  {a.score}%
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
