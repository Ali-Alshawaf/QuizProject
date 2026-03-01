import { useState, useCallback, useEffect, useRef } from 'react';
import { useCountdown } from '../hooks/useCountdown';
import { TimerBar } from './TimerBar';
import { ReviewPage } from './ReviewPage';
import ShareQuizModal from './ShareQuizModal';
import { attemptApi } from '../services/api';
import { useLang } from '../context/LangContext';
import { useT } from '../i18n/translations';
import type { QuizDetail, Answers, AttemptResult } from '../types';

export function QuizRunner({ quiz }: { quiz: QuizDetail }) {
  const { questions, timeLimitSeconds, title, id, allowPrevious } = quiz;
  const canGoBack = allowPrevious ?? true;
  const { lang, isRtl } = useLang();
  const tr = useT(lang);

  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers]       = useState<Answers>({});
  const [phase, setPhase]           = useState<'intro' | 'quiz' | 'submitting' | 'review'>('intro');
  const [startTime, setStartTime]   = useState(0);
  const [result, setResult]         = useState<AttemptResult | null>(null);
  const [error, setError]           = useState('');
  const [showShareModal, setShowShareModal] = useState(false);
  const containerRef                = useRef<HTMLDivElement>(null);

  const enterFS = () => (containerRef.current ?? document.documentElement).requestFullscreen?.();
  const exitFS  = () => document.fullscreenElement && document.exitFullscreen();

  useEffect(() => {
    if (phase !== 'quiz') return;
    const onFsChange = () => {
      if (!document.fullscreenElement) {
        const stay = window.confirm(
          lang === 'ar'
            ? 'خرجت من وضع ملء الشاشة. هل تريد الاستمرار؟'
            : 'You exited fullscreen. Continue the quiz?'
        );
        stay ? enterFS() : (() => { setPhase('intro'); exitFS(); })();
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, [phase, lang]);

  useEffect(() => {
    if (phase !== 'quiz') return;
    const block = (e: Event) => e.preventDefault();
    const blockKeys = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && ['c','a','p','x','s'].includes(e.key.toLowerCase())) e.preventDefault();
      if (e.key === 'PrintScreen') e.preventDefault();
    };
    document.addEventListener('contextmenu', block);
    document.addEventListener('copy', block);
    document.addEventListener('keydown', blockKeys);
    document.addEventListener('selectstart', block);
    return () => {
      document.removeEventListener('contextmenu', block);
      document.removeEventListener('copy', block);
      document.removeEventListener('keydown', blockKeys);
      document.removeEventListener('selectstart', block);
    };
  }, [phase]);

  useEffect(() => {
    if (phase !== 'quiz') return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [phase]);

  const handleFinish = useCallback(async (forced = false) => {
    if (!forced) {
      const unanswered = questions.length - Object.keys(answers).length;
      if (unanswered > 0) {
        const ok = window.confirm(`${unanswered} ${tr.submitConfirm}`);
        if (!ok) return;
      }
    }
    setPhase('submitting'); exitFS();
    try {
      const res = await attemptApi.submit({
        quizId: quiz.id,
        timeTakenSeconds: Math.floor((Date.now() - startTime) / 1000),
        answers: questions.map(q => ({ questionId: q.id, selectedAnswer: answers[q.id] ?? null })),
      });
      setResult(res); setPhase('review');
    } catch {
      setError(tr.errGeneral); setPhase('quiz'); enterFS();
    }
  }, [answers, quiz.id, questions, startTime, tr]);

  const { remaining } = useCountdown(
    phase === 'quiz' ? timeLimitSeconds : null,
    () => handleFinish(true)
  );

  const handleStart = () => { setStartTime(Date.now()); setPhase('quiz'); enterFS(); };
  const q = questions[currentIdx];

  // ── Intro ──
  if (phase === 'intro') return (
    <div className="page-center" dir={isRtl ? 'rtl' : 'ltr'}>
      <div className="card" style={{ maxWidth: 460, width: '100%', textAlign: 'center', padding: '2.5rem',
        animation: 'fadeUp .35s ease both', boxShadow: 'var(--shadow-lg)' }}>
        <div style={{ width: 64, height: 64, borderRadius: '50%', background: 'var(--green-100)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.75rem',
          margin: '0 auto 1.25rem' }}>🎯</div>
        <h2 style={{ fontWeight: 800, fontSize: '1.4rem', marginBottom: '.6rem', letterSpacing: '-.02em' }}>{title}</h2>
        <div style={{ display: 'flex', justifyContent: 'center', gap: '.6rem', flexWrap: 'wrap', marginBottom: '1.5rem' }}>
          <span className="badge badge-green">{questions.length} {tr.questions}</span>
          {timeLimitSeconds && (
            <span className="badge badge-warn">⏱ {Math.floor(timeLimitSeconds / 60)}{lang === 'ar' ? ' دق' : ' min'}</span>
          )}
        </div>
        <div style={{ background: 'var(--surface2)', borderRadius: 12, padding: '1rem 1.25rem',
          textAlign: isRtl ? 'right' : 'left', marginBottom: '1.5rem', fontSize: '.85rem' }}>
          <p style={{ fontWeight: 700, marginBottom: '.5rem' }}>📋 {tr.rules}</p>
          {[tr.rule1, tr.rule2, tr.rule3, ...(timeLimitSeconds ? [tr.rule4] : [])].map((r, i) => (
            <p key={i} style={{ color: 'var(--muted)', marginTop: '.25rem' }}>• {r}</p>
          ))}
        </div>
        <button className="btn btn-primary" style={{ width: '100%', padding: '.85rem', fontSize: '1rem' }}
          onClick={handleStart}>{tr.startQuiz} →</button>
        <button className="btn btn-soft" style={{ width: '100%', padding: '.85rem', fontSize: '1rem', marginTop: '.75rem' }}
          onClick={() => setShowShareModal(true)}>🔗 {lang === 'ar' ? 'مشاركة' : 'Share'}</button>
      </div>
      {/* Share modal available even in intro */}
      <ShareQuizModal
        isOpen={showShareModal}
        onClose={() => setShowShareModal(false)}
        quizId={id}
        quizTitle={title}
      />
    </div>
  );

  // ── Submitting ──
  if (phase === 'submitting') return (
    <div className="page-center">
      <div style={{ textAlign: 'center' }}>
        <div className="gen-dots" style={{ justifyContent: 'center', marginBottom: '1rem' }}>
          <span /><span /><span />
        </div>
        <p style={{ color: 'var(--muted)' }}>{tr.submitting}</p>
      </div>
    </div>
  );

  // ── Review ──
  if (phase === 'review' && result) return <ReviewPage result={result} quizTitle={title} />;

  // ── Quiz ──
  return (
    <div ref={containerRef} className="quiz-fs" dir={isRtl ? 'rtl' : 'ltr'}>
      <div style={{ maxWidth: 700, margin: '0 auto', padding: '1.75rem 1.5rem' }}>
        {/* Top bar */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
          <h2 style={{ fontWeight: 700, fontSize: '1.05rem', color: 'var(--green-700)' }}>{title}</h2>
          <button className="btn btn-ghost"
            style={{ fontSize: '.78rem', padding: '.35rem .75rem', color: 'var(--danger)', borderColor: 'var(--danger)' }}
            onClick={() => { if (window.confirm(tr.exitConfirm)) { setPhase('intro'); exitFS(); } }}>
            ✕ {tr.exitQuiz}
          </button>
        </div>

        {remaining !== null && timeLimitSeconds && (
          <TimerBar remaining={remaining} total={timeLimitSeconds} />
        )}
        {error && <div className="alert alert-error">{error}</div>}

        {/* Progress dots */}
        <div style={{ display: 'flex', gap: 4, marginBottom: 6 }}>
          {questions.map((qItem, i) => (
            <div key={qItem.id} onClick={() => {
              if (!canGoBack && i < currentIdx) return;
              setCurrentIdx(i);
            }} style={{
              flex: 1, height: 5, borderRadius: 999, cursor: 'pointer', transition: 'background .18s',
              background: i === currentIdx ? 'var(--green-500)'
                : answers[qItem.id] !== undefined ? 'var(--green-400)' : 'var(--border)',
            }} />
          ))}
        </div>
        <p style={{ fontSize: '.75rem', color: 'var(--muted)', marginBottom: '1.5rem', fontWeight: 500 }}>
          {lang === 'ar' ? `سؤال ${currentIdx + 1} من ${questions.length}` : `Question ${currentIdx + 1} of ${questions.length}`}
          {' · '}<span style={{ color: 'var(--green-600)' }}>{Object.keys(answers).length} {tr.answered}</span>
          {' · '}<span>{questions.length - Object.keys(answers).length} {tr.remaining}</span>
        </p>

        {/* Question */}
        {q && (
          <div className="card" style={{ padding: '1.5rem', marginBottom: '1.25rem' }}>
            <p style={{ fontWeight: 700, fontSize: '1.05rem', lineHeight: 1.65,
              marginBottom: '1.5rem', pointerEvents: 'none' }}>{q.questionText}</p>
            {q.options.map(opt => {
              const chosen = answers[q.id] === opt;
              return (
                <button key={opt}
                  onClick={() => setAnswers(prev => ({ ...prev, [q.id]: opt }))}
                  style={{
                    display: 'block', width: '100%', textAlign: isRtl ? 'right' : 'left',
                    padding: '.75rem 1.1rem', marginBottom: '.5rem',
                    borderRadius: 'var(--radius)', cursor: 'pointer', fontSize: '.9rem',
                    fontFamily: 'var(--font)', transition: 'all .15s',
                    border: `1.5px solid ${chosen ? 'var(--green-500)' : 'var(--border2)'}`,
                    background: chosen ? 'var(--green-50)' : 'var(--surface2)',
                    color: chosen ? 'var(--green-700)' : 'var(--text)',
                    fontWeight: chosen ? 600 : 400,
                    boxShadow: chosen ? '0 0 0 3px var(--accentGlow)' : 'none',
                    userSelect: 'none',
                  }}>{opt}</button>
              );
            })}
          </div>
        )}

        {/* Navigation */}
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '.75rem' }}>
          <button className="btn btn-ghost" disabled={currentIdx === 0 || !canGoBack}
            onClick={() => setCurrentIdx(i => i - 1)}>{isRtl ? `${tr.prev} →` : `← ${tr.prev}`}</button>
          {currentIdx < questions.length - 1
            ? <button className="btn btn-primary" onClick={() => setCurrentIdx(i => i + 1)}>
                {isRtl ? `← ${tr.next}` : `${tr.next} →`}
              </button>
            : <button className="btn btn-primary"
                style={{ background: 'linear-gradient(135deg, var(--green-600), var(--green-700))' }}
                onClick={() => handleFinish(false)}>✓ {tr.submitQuiz}</button>
          }
        </div>
      </div>

    </div>
  );
}
