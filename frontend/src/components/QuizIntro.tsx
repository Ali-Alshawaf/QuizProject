import { useState, useEffect } from 'react';
import { attemptApi } from '../services/api';
import { useLang } from '../context/LangContext';
import { useT } from '../i18n/translations';
import type { QuizDetail } from '../types';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faBullseye, faClock, faShieldHalved, faCircleQuestion, faArrowRight, faArrowLeft } from '@fortawesome/free-solid-svg-icons';

interface QuizIntroProps {
  quiz: QuizDetail;
  onStart: () => void;
}

export function QuizIntro({ quiz, onStart }: QuizIntroProps) {
  const { questions, timeLimitSeconds, title, id } = quiz;
  const { lang, isRtl } = useLang();
  const tr = useT(lang);
  const ar = lang === 'ar';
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

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="modal-panel"
      style={{
        width: '100%',
        maxWidth: 520,
        margin: 'auto',
        flexShrink: 0,
        animation: 'fadeUp .35s cubic-bezier(.22,.68,0,1.2) both',
      }}
    >
      {/* Header band */}
      <div style={{
        background: 'linear-gradient(135deg, var(--primary-hover) 0%, var(--violet-600) 100%)',
        padding: '2rem 2rem 1.75rem',
        textAlign: 'center',
        position: 'relative',
      }}>
        {/* Icon */}
        <div style={{
          width: 64, height: 64, borderRadius: '50%',
          background: 'rgba(255,255,255,.18)',
          border: '2px solid rgba(255,255,255,.35)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: '1.6rem', margin: '0 auto 1rem',
          color: 'white',
        }}>
          <FontAwesomeIcon icon={faBullseye} />
        </div>

        {/* Title */}
        <h2 style={{
          fontWeight: 800,
          fontSize: 'clamp(1.15rem, 4vw, 1.4rem)',
          color: 'white',
          margin: '0 0 1rem',
          lineHeight: 1.4,
          letterSpacing: isRtl ? '.01em' : '-.02em',
        }}>
          {title}
        </h2>

        {/* Stat badges */}
        <div style={{ display: 'flex', justifyContent: 'center', gap: '.5rem', flexWrap: 'wrap' }}>
          <span style={{
            display: 'inline-flex', alignItems: 'center', gap: '.35rem',
            background: 'rgba(255,255,255,.2)',
            color: 'white',
            padding: '.3rem .85rem', borderRadius: 99,
            fontSize: '.78rem', fontWeight: 700,
            border: '1px solid rgba(255,255,255,.25)',
          }}>
            <FontAwesomeIcon icon={faCircleQuestion} />
            {questions.length} {tr.questions}
          </span>

          {timeLimitSeconds && (
            <span style={{
              display: 'inline-flex', alignItems: 'center', gap: '.35rem',
              background: 'rgba(255,255,255,.2)',
              color: 'white',
              padding: '.3rem .85rem', borderRadius: 99,
              fontSize: '.78rem', fontWeight: 700,
              border: '1px solid rgba(255,255,255,.25)',
            }}>
              <FontAwesomeIcon icon={faClock} />
              {Math.floor(timeLimitSeconds / 60)}{ar ? ' دقيقة' : ' min'}
            </span>
          )}
        </div>
      </div>

      {/* Body */}
      <div style={{ padding: '1.5rem 1.75rem 1.75rem' }}>

        {/* Rules */}
        <div style={{
          background: 'var(--primary-subtle)',
          borderRadius: 14,
          padding: '1rem 1.25rem',
          marginBottom: '1.5rem',
          border: '1px solid var(--quiz-border)',
        }}>
          <p style={{
            fontWeight: 700,
            fontSize: '.82rem',
            color: 'var(--primary-hover)',
            marginBottom: '.6rem',
            display: 'flex', alignItems: 'center', gap: '.45rem',
            textAlign: isRtl ? 'right' : 'left',
          }}>
            <FontAwesomeIcon icon={faShieldHalved} />
            {tr.rules}
          </p>
          {[tr.rule1, tr.rule2, tr.rule3, ...(timeLimitSeconds ? [tr.rule4] : [])].map((r, i) => (
            <p key={i} style={{
              color: 'var(--quiz-sub-color)',
              fontSize: '.82rem',
              lineHeight: 1.65,
              marginTop: '.3rem',
              display: 'flex', gap: '.5rem', alignItems: 'flex-start',
              textAlign: isRtl ? 'right' : 'left',
            }}>
              <span style={{ color: 'var(--primary-hover)', flexShrink: 0, fontSize: '.7rem', marginTop: '.25rem' }}>●</span>
              <span>{r}</span>
            </p>
          ))}
        </div>

        {/* Loading state */}
        {canStart === null && (
          <button
            className="btn btn-primary"
            disabled
            style={{
              width: '100%', padding: '1rem',
              fontSize: '.95rem', fontWeight: 700,
              borderRadius: 14, border: 'none',
              opacity: 0.6, cursor: 'not-allowed',
            }}
          >
            {ar ? 'جاري التحقق...' : 'Checking...'}
          </button>
        )}

        {/* Cannot start */}
        {canStart === false && (
          <div className="alert alert-error" style={{
            width: '100%', padding: '1rem',
            fontSize: '.9rem', fontWeight: 700,
            borderRadius: 14, textAlign: 'center',
          }}>
            {startInfo
              ? (ar ? `لقد وصلت إلى الحد الأقصى (${startInfo.currentAttempts}/${startInfo.maxAttempts})` : `Max attempts reached (${startInfo.currentAttempts}/${startInfo.maxAttempts})`)
              : (ar ? 'لا يمكنك البدء بهذا الاختبار' : 'Cannot start this quiz')}
          </div>
        )}

        {/* Start button */}
        {canStart === true && (
          <button
            className="btn btn-primary"
            onClick={onStart}
            style={{
              width: '100%', padding: '1rem',
              fontSize: '.95rem', fontWeight: 700,
              borderRadius: 14, border: 'none',
              background: 'linear-gradient(135deg, var(--primary-hover), var(--violet-600))',
              boxShadow: '0 6px 20px rgba(79,93,192,.35)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '.6rem',
              cursor: 'pointer',
              transition: 'transform .15s, box-shadow .15s',
            }}
          >
            <span>{tr.startQuiz}</span>
            <FontAwesomeIcon icon={isRtl ? faArrowLeft : faArrowRight} />
          </button>
        )}
      </div>
    </div>
  );
}
