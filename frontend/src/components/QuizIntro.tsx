import { useState, useEffect } from 'react';
// import ShareQuizModal from './ShareQuizModal';
import { attemptApi } from '../services/api';
import { useLang } from '../context/LangContext';
import { useT } from '../i18n/translations';
import type { QuizDetail } from '../types';

interface QuizIntroProps {
  quiz: QuizDetail;
  onStart: () => void;
}

export function QuizIntro({ quiz, onStart }: QuizIntroProps) {
  const { questions, timeLimitSeconds, title, id, isPublic, maxAttempts } = quiz;
  const { lang, isRtl } = useLang();
  const tr = useT(lang);
  const ar = lang === 'ar';
  const [showShareModal, setShowShareModal] = useState(false);
  const [canStart, setCanStart] = useState<boolean | null>(null);
  const [startInfo, setStartInfo] = useState<{ currentAttempts?: number; maxAttempts?: number } | null>(null);

  useEffect(() => {
    attemptApi.canStart(id).then(res => {
      setCanStart(res.canStart);
      if (!res.canStart && res.currentAttempts !== undefined) {
        setStartInfo({ currentAttempts: res.currentAttempts, maxAttempts: res.maxAttempts });
      }
    }).catch(() => setCanStart(false));
  }, [id]);

  const renderStartButton = () => {
    if (canStart === null) {
      return (
        <button className="btn btn-primary" disabled style={{ width: '100%', padding: '.9rem', fontSize: '1rem', fontWeight: 700, borderRadius: 12 }}>
          {ar ? 'جاري التحقق...' : 'Checking...'}
        </button>
      );
    }

    if (!canStart) {
      return (
        <div style={{ width: '100%', padding: '.9rem', fontSize: '1rem', fontWeight: 700, borderRadius: 12, background: '#fee2e2', color: '#dc2626', border: '1px solid #fecaca', textAlign: 'center' }}>
          {startInfo ? (
            ar ? `لقد وصلت إلى الحد الأقصى (${startInfo.currentAttempts}/${startInfo.maxAttempts})` : `Max attempts reached (${startInfo.currentAttempts}/${startInfo.maxAttempts})`
          ) : (
            ar ? 'لا يمكنك البدء بهذا الاختبار' : 'Cannot start this quiz'
          )}
        </div>
      );
    }

    return (
      <button
        className="btn btn-primary"
        style={{
          width: '100%', padding: '.9rem', fontSize: '1rem', fontWeight: 700,
          borderRadius: 12, background: 'linear-gradient(135deg, #4f5dc0, #7c3aed)',
          border: 'none', boxShadow: '0 4px 16px rgba(79,93,192,.35)',
          transition: 'transform .15s, box-shadow .15s',
        }}
        onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.transform = 'translateY(-2px)'; }}
        onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.transform = 'translateY(0)'; }}
        onClick={onStart}
      >
        {tr.startQuiz} {isRtl ? '←' : '→'}
      </button>
    );
  };

  return (
    <>
      <style>{`
        @keyframes fadeUp {
          from { opacity: 0; transform: translateY(20px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes pulse-soft {
          0%, 100% { transform: scale(1); }
          50%       { transform: scale(1.05); }
        }
      `}</style>
      <div dir={isRtl ? 'rtl' : 'ltr'}
        style={{
          width: 600, height: 600, textAlign: 'center', padding: '2.5rem 2rem',
          background: 'rgba(255,255,255,.95)', backdropFilter: 'blur(16px)',
          borderRadius: 24, border: '1px solid rgba(79,93,192,.12)',
          boxShadow: '0 8px 48px rgba(79,93,192,.14)',
          animation: 'fadeUp .4s ease both',
          overflow: 'auto',
        }}>
          {/* Icon */}
          <div style={{
            width: 72, height: 72, borderRadius: '50%',
            background: 'linear-gradient(135deg, #4f5dc0, #7c3aed)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: '2rem', margin: '0 auto 1.25rem',
            boxShadow: '0 8px 24px rgba(79,93,192,.3)',
            animation: 'pulse-soft 3s ease-in-out infinite',
          }}>🎯</div>

          <h2 style={{ fontWeight: 800, fontSize: '1.5rem', marginBottom: '.5rem',
            color: '#1e2a5e', letterSpacing: '-.02em' }}>{title}</h2>

          {/* Stats row */}
          <div style={{ display: 'flex', justifyContent: 'center', gap: '.6rem', flexWrap: 'wrap', marginBottom: '1.75rem' }}>
            <span style={{
              background: 'rgba(79,93,192,.1)', color: '#4f5dc0',
              padding: '.3rem .85rem', borderRadius: 99, fontSize: '.8rem', fontWeight: 700,
              border: '1px solid rgba(79,93,192,.2)',
            }}>📝 {questions.length} {tr.questions}</span>
            {timeLimitSeconds && (
              <span style={{
                background: 'rgba(234,179,8,.1)', color: '#b45309',
                padding: '.3rem .85rem', borderRadius: 99, fontSize: '.8rem', fontWeight: 700,
                border: '1px solid rgba(234,179,8,.25)',
              }}>⏱ {Math.floor(timeLimitSeconds / 60)}{ar ? ' دقيقة' : ' min'}</span>
            )}
          </div>

          {/* Rules */}
          <div style={{
            background: 'rgba(79,93,192,.04)', borderRadius: 14,
            padding: '1rem 1.25rem', textAlign: isRtl ? 'right' : 'left',
            marginBottom: '1.75rem', border: '1px solid rgba(79,93,192,.1)',
          }}>
            <p style={{ fontWeight: 700, marginBottom: '.6rem', color: '#1e2a5e', fontSize: '.88rem' }}>
              📋 {tr.rules}
            </p>
            {[tr.rule1, tr.rule2, tr.rule3, ...(timeLimitSeconds ? [tr.rule4] : [])].map((r, i) => (
              <p key={i} style={{ color: '#5a6a9a', marginTop: '.3rem', fontSize: '.83rem', lineHeight: 1.6 }}>
                {'•'} {r}
              </p>
            ))}
          </div>

          {renderStartButton()}

          {/* <button className="btn btn-soft"
            style={{ width: '100%', padding: '.9rem', fontSize: '.9rem', marginTop: '.75rem', borderRadius: 12 }}
            onClick={() => setShowShareModal(true)}>
            🔗 {ar ? 'مشاركة الاختبار' : 'Share Quiz'}
          </button> */}
        </div>
        {/* <ShareQuizModal isOpen={showShareModal} onClose={() => setShowShareModal(false)} quizId={id} quizTitle={title} isPublic={isPublic} /> */}
      </>
    );
  }