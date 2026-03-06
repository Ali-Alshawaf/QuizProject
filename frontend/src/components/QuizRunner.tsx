import { useState, useCallback, useEffect, useRef } from 'react';
import { useCountdown } from '../hooks/useCountdown';
import { TimerBar } from './TimerBar';
import { ReviewPage } from './ReviewPage';
import ShareQuizModal from './ShareQuizModal';
import { attemptApi } from '../services/api';
import { useLang } from '../context/LangContext';
import { useT } from '../i18n/translations';
import type { QuizDetail, Answers, AttemptResult } from '../types';

/* ─── Option letter badge colors ────────────────────────────── */
const OPTION_COLORS = [
  { bg: '#fdfdff', border: '#2e9fe0', active: '#2e9fe0', text: '#2e9fe0' }, // A indigo
  { bg: '#fdfdff', border: '#2e9fe0', active: '#2e9fe0', text: '#2e9fe0' }, // B purple
  { bg: '#fdfdff', border: '#2e9fe0', active: '#2e9fe0', text: '#2e9fe0' }, // C green
  { bg: '#fdfdff', border: '#2e9fe0', active: '#2e9fe0', text: '#2e9fe0' }, // D orange
];

export function QuizRunner({ quiz }: { quiz: QuizDetail }) {
  const { questions, timeLimitSeconds, title, id, allowPrevious } = quiz;
  const canGoBack = allowPrevious ?? true;
  const { lang, isRtl } = useLang();
  const tr = useT(lang);
  const ar = lang === 'ar';

  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers]       = useState<Answers>({});
  const [phase, setPhase]           = useState<'intro' | 'quiz' | 'submitting' | 'review'>('intro');
  const [startTime, setStartTime]   = useState(0);
  const [result, setResult]         = useState<AttemptResult | null>(null);
  const [error, setError]           = useState('');
  const [showShareModal, setShowShareModal] = useState(false);
  const [animKey, setAnimKey]       = useState(0); // triggers re-animation on question change
  const containerRef                = useRef<HTMLDivElement>(null);

  const enterFS = () => (containerRef.current ?? document.documentElement).requestFullscreen?.();
  const exitFS  = () => document.fullscreenElement && document.exitFullscreen();

  useEffect(() => {
    if (phase !== 'quiz') return;
    const onFsChange = () => {
      if (!document.fullscreenElement) {
        const stay = window.confirm(
          ar ? 'خرجت من وضع ملء الشاشة. هل تريد الاستمرار؟'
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

  const goToQuestion = (idx: number) => {
    setCurrentIdx(idx);
    setAnimKey(k => k + 1);
  };

  const handleStart = () => { setStartTime(Date.now()); setPhase('quiz'); enterFS(); };
  const q = questions[currentIdx];
  const answeredCount = Object.keys(answers).length;
  const progress = (answeredCount / questions.length) * 100;

  /* ══ INTRO ══════════════════════════════════════════════════════ */
  if (phase === 'intro') return (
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
      <div className="page-center" dir={isRtl ? 'rtl' : 'ltr'}
        style={{ background: 'linear-gradient(145deg, #eef0fb 0%, #f5f0ff 50%, #fff0f8 100%)', minHeight: '100vh' }}>
        <div style={{
          maxWidth: 480, width: '100%', textAlign: 'center', padding: '2.5rem 2rem',
          background: 'rgba(255,255,255,.85)', backdropFilter: 'blur(16px)',
          borderRadius: 24, border: '1px solid rgba(79,93,192,.12)',
          boxShadow: '0 8px 48px rgba(79,93,192,.14)',
          animation: 'fadeUp .4s ease both',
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
            onClick={handleStart}
          >
            {tr.startQuiz} {isRtl ? '←' : '→'}
          </button>

          <button className="btn btn-soft"
            style={{ width: '100%', padding: '.9rem', fontSize: '.9rem', marginTop: '.75rem', borderRadius: 12 }}
            onClick={() => setShowShareModal(true)}>
            🔗 {ar ? 'مشاركة الاختبار' : 'Share Quiz'}
          </button>
        </div>
        <ShareQuizModal isOpen={showShareModal} onClose={() => setShowShareModal(false)} quizId={id} quizTitle={title} isPublic={quiz.isPublic} />
      </div>
    </>
  );

  /* ══ SUBMITTING ═════════════════════════════════════════════════ */
  if (phase === 'submitting') return (
    <div className="page-center" style={{ background: 'linear-gradient(145deg,#eef0fb,#f5f0ff,#fff0f8)', minHeight:'100vh' }}>
      <div style={{ textAlign: 'center' }}>
        <div style={{
          width: 64, height: 64, borderRadius: '50%',
          background: 'linear-gradient(135deg,#4f5dc0,#7c3aed)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          margin: '0 auto 1.25rem',
          boxShadow: '0 8px 24px rgba(79,93,192,.3)',
          animation: 'pulse-soft 1.2s ease-in-out infinite',
          fontSize: '1.5rem',
        }}>⏳</div>
        <p style={{ color: '#5a6a9a', fontWeight: 600 }}>{tr.submitting}</p>
      </div>
    </div>
  );

  /* ══ REVIEW ═════════════════════════════════════════════════════ */
  if (phase === 'review' && result) return <ReviewPage result={result} quizTitle={title} />;

  /* ══ QUIZ ════════════════════════════════════════════════════════ */
  return (
    <>
      <style>{`
        @keyframes slideIn {
          from { opacity: 0; transform: translateX(${isRtl ? '-' : ''}20px); }
          to   { opacity: 1; transform: translateX(0); }
        }
        @keyframes optionPop {
          from { opacity: 0; transform: translateY(10px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        .quiz-option {
          transition: transform .15s, box-shadow .15s, border-color .15s, background .15s;
        }
        .quiz-option:hover:not([disabled]) {
          transform: translateY(-2px);
          box-shadow: 0 4px 16px rgba(79,93,192,.12);
        }
        .quiz-option:active:not([disabled]) {
          transform: scale(.98);
        }
      `}</style>

      <div
        ref={containerRef}
        className="quiz-fs"
        dir={isRtl ? 'rtl' : 'ltr'}
        style={{
          minHeight: '100vh',
          background: 'linear-gradient(160deg, #eef0fb 0%, #f5f0ff 50%, #fff0f8 100%)',
          display: 'flex', flexDirection: 'column',
        }}
      >

        {/* ── Top header bar ── */}
        <div style={{
          position: 'sticky', top: 0, zIndex: 50,
          background: 'rgba(255,255,255,.85)', backdropFilter: 'blur(12px)',
          borderBottom: '1px solid rgba(79,93,192,.1)',
          padding: '.75rem clamp(1rem, 4vw, 2.5rem)',
        }}>
          {/* Timer bar */}
          {remaining !== null && timeLimitSeconds && (
            <div style={{ marginBottom: '.6rem' }}>
              <TimerBar remaining={remaining} total={timeLimitSeconds} />
            </div>
          )}

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem' }}>
            {/* Left: title + counter */}
            <div style={{ minWidth: 0 }}>
              <p style={{ fontWeight: 800, fontSize: '.88rem', color: '#1e2a5e',
                overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {title}
              </p>
              <p style={{ fontSize: '.75rem', color: '#5a6a9a', margin: 0 }}>
                {ar
                  ? `سؤال ${currentIdx + 1} من ${questions.length}`
                  : `Question ${currentIdx + 1} of ${questions.length}`}
                {' · '}
                <span style={{ color: '#16a34a', fontWeight: 600 }}>
                  {answeredCount} {tr.answered}
                </span>
              </p>
            </div>

            {/* Right: progress pill + exit */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '.75rem', flexShrink: 0 }}>
              {/* Circular progress */}
              <div style={{ position: 'relative', width: 44, height: 44, flexShrink: 0 }}>
                <svg width="44" height="44" style={{ transform: 'rotate(-90deg)' }}>
                  <circle cx="22" cy="22" r="18" fill="none" stroke="rgba(79,93,192,.12)" strokeWidth="3.5" />
                  <circle cx="22" cy="22" r="18" fill="none"
                    stroke="url(#prog)" strokeWidth="3.5"
                    strokeLinecap="round"
                    strokeDasharray={`${2 * Math.PI * 18}`}
                    strokeDashoffset={`${2 * Math.PI * 18 * (1 - progress / 100)}`}
                    style={{ transition: 'stroke-dashoffset .4s ease' }}
                  />
                  <defs>
                    <linearGradient id="prog" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#4f5dc0" />
                      <stop offset="100%" stopColor="#7c3aed" />
                    </linearGradient>
                  </defs>
                </svg>
                <span style={{
                  position: 'absolute', inset: 0, display: 'flex', alignItems: 'center',
                  justifyContent: 'center', fontSize: '.65rem', fontWeight: 800, color: '#4f5dc0',
                }}>
                  {Math.round(progress)}%
                </span>
              </div>

              {!quiz.isPublic && (
                <button
                  style={{
                    background: 'rgba(239,68,68,.07)', border: '1px solid rgba(239,68,68,.2)',
                    color: '#ef4444', borderRadius: 8, padding: '.35rem .8rem',
                    fontSize: '.75rem', fontWeight: 700, cursor: 'pointer',
                    fontFamily: 'var(--font)',
                  }}
                  onClick={() => { if (window.confirm(tr.exitConfirm)) { setPhase('intro'); exitFS(); } }}
                >
                  ✕ {ar ? 'خروج' : 'Exit'}
                </button>
              )}

            </div>
          </div>
        </div>

        {/* ── Progress dots ── */}
        <div style={{
          display: 'flex', gap: 3,
          padding: '0 clamp(1rem, 4vw, 2.5rem)',
          marginTop: '.75rem',
        }}>
          {questions.map((qItem, i) => (
            <div
              key={qItem.id}
              title={`${ar ? 'سؤال' : 'Q'} ${i + 1}`}
              onClick={() => { if (canGoBack || i >= currentIdx) goToQuestion(i); }}
              style={{
                flex: 1, height: 5, borderRadius: 999,
                cursor: (canGoBack || i >= currentIdx) ? 'pointer' : 'default',
                transition: 'background .2s, transform .1s',
                background: i === currentIdx
                  ? '#ededf1'
                  : answers[qItem.id] !== undefined
                  ? '#f5f5f7'
                  : 'rgba(79,93,192,.15)',
                transform: i === currentIdx ? 'scaleY(1.4)' : 'scaleY(1)',
              }}
            />
          ))}
        </div>

        {error && (
          <div className="alert alert-error" style={{ margin: '1rem clamp(1rem,4vw,2.5rem) 0' }}>{error}</div>
        )}

        {/* ── Main question area ── */}
        {q && (
          <div
            key={animKey}
            style={{
              flex: 1,
              maxWidth: 900, width: '100%', margin: '0 auto',
              padding: 'clamp(1.5rem, 4vw, 2.5rem) clamp(1rem, 4vw, 2.5rem) 6rem',
              animation: 'slideIn .3s ease both',
            }}
          >
            {/* Question number chip */}
            <div style={{ marginBottom: '1.25rem' }}>
              <span style={{
                display: 'inline-flex', alignItems: 'center', gap: '.4rem',
                background: 'linear-gradient(135deg, #4f5dc0, #7c3aed)',
                color: 'white', borderRadius: 99,
                padding: '.3rem .9rem', fontSize: '.78rem', fontWeight: 700,
                boxShadow: '0 2px 8px rgba(79,93,192,.3)',
              }}>
                {ar ? `السؤال ${currentIdx + 1}` : `Question ${currentIdx + 1}`}
                {answers[q.id] && <span style={{ opacity: .8 }}>· ✓</span>}
              </span>
            </div>

            {/* Question card */}
            <div style={{
              background: 'rgba(255,255,255,.9)', backdropFilter: 'blur(12px)',
              borderRadius: 20, border: '1px solid rgba(79,93,192,.1)',
              boxShadow: '0 4px 32px rgba(79,93,192,.08)',
              overflow: 'hidden', marginBottom: '1.25rem',
            }}>
              {/* Question text */}
              <div style={{ padding: 'clamp(1.25rem, 3vw, 2rem)' }}>
                <p style={{
                  fontWeight: 700, fontSize: 'clamp(1rem, 2.5vw, 1.2rem)',
                  lineHeight: 1.75, color: '#1e2a5e',
                  pointerEvents: 'none', userSelect: 'none',
                  whiteSpace: 'pre-wrap', margin: 0,
                  textAlign: isRtl ? 'right' : 'left',
                }}>
                  {q.questionText}
                </p>
              </div>

              {/* Question image */}
              {q.imageUrl && (
                <div style={{
                  borderTop: '1px solid rgba(79,93,192,.08)',
                  background: 'rgba(79,93,192,.02)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  padding: '1rem',
                  maxHeight: 360, overflow: 'hidden',
                }}>
                  <img
                    src={q.imageUrl}
                    alt={ar ? 'صورة السؤال' : 'Question image'}
                    style={{ maxWidth: '100%', maxHeight: 340, objectFit: 'contain', borderRadius: 10 }}
                  />
                </div>
              )}
            </div>

            {/* ── Options ── */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: q.options.length === 2
                ? '1fr 1fr'
                : 'repeat(auto-fill, minmax(min(360px, 100%), 1fr))',
              gap: '.75rem',
            }}>
              {q.options.map((opt, i) => {
                const chosen = answers[q.id] === opt;
                const color = OPTION_COLORS[i % OPTION_COLORS.length];
                const letter = String.fromCharCode(65 + i); // A, B, C, D

                return (
                  <button
                    key={opt}
                    className="quiz-option"
                    onClick={() => setAnswers(prev => ({ ...prev, [q.id]: opt }))}
                    style={{
                      width: '100%',
                      display: 'flex', alignItems: 'center',
                      gap: '.85rem',
                      padding: '.9rem 1.1rem',
                      borderRadius: 14, cursor: 'pointer',
                      border: `2px solid ${chosen ? color.active : 'rgba(79,93,192,.12)'}`,
                      background: chosen
                        ? `${color.bg}`
                        : 'rgba(255,255,255,.85)',
                      fontFamily: 'var(--font)',
                      textAlign: isRtl ? 'right' : 'left',
                      userSelect: 'none',
                      boxShadow: chosen ? `0 4px 16px ${color.active}28` : '0 1px 4px rgba(0,0,0,.04)',
                      animation: `optionPop .3s ${i * 60}ms ease both`,
                      flexDirection: isRtl ? 'row-reverse' : 'row',
                    }}
                  >
                    {/* Letter badge */}
                    <div style={{
                      width: 34, height: 34, borderRadius: 10, flexShrink: 0,
                      background: chosen ? color.active : color.bg,
                      border: `1.5px solid ${chosen ? color.active : color.border}`,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: '.8rem', fontWeight: 800,
                      color: chosen ? 'white' : color.text,
                      transition: 'all .15s',
                    }}>
                      {chosen ? '✓' : letter}
                    </div>

                    {/* Option text */}
                    <span style={{
                      flex: 1, fontSize: '.9rem', fontWeight: chosen ? 700 : 500,
                      color: chosen ? color.text : '#2d3a6e',
                      lineHeight: 1.5, whiteSpace: 'pre-wrap',
                      textAlign: isRtl ? 'right' : 'left',
                    }}>
                      {opt}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* ── Navigation bar ── */}
        <div style={{
          position: 'fixed', bottom: 0, left: 0, right: 0, zIndex: 50,
          background: 'rgba(255,255,255,.9)', backdropFilter: 'blur(12px)',
          borderTop: '1px solid rgba(79,93,192,.1)',
          padding: '.9rem clamp(1rem, 4vw, 2.5rem)',
        }}>
          <div style={{
            maxWidth: 900, margin: '0 auto',
            display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '.75rem',
          }}>
            {/* Prev */}
            <button
              className="btn btn-ghost"
              disabled={currentIdx === 0 || !canGoBack}
              onClick={() => goToQuestion(currentIdx - 1)}
              style={{
                borderRadius: 12, padding: '.65rem 1.4rem',
                border: '1.5px solid rgba(79,93,192,.2)',
                color: '#4f5dc0', fontWeight: 600,
                opacity: (currentIdx === 0 || !canGoBack) ? 0.35 : 1,
              }}
            >
              {isRtl ? `${tr.prev} →` : `← ${tr.prev}`}
            </button>

            {/* Center: answered count */}
            <span style={{ fontSize: '.78rem', color: '#5a6a9a', fontWeight: 600 }}>
              {answeredCount}/{questions.length} {ar ? 'مُجاب' : 'answered'}
            </span>

            {/* Next / Submit */}
            {currentIdx < questions.length - 1 ? (
              <button
                className="btn btn-primary"
                onClick={() => goToQuestion(currentIdx + 1)}
                style={{
                  borderRadius: 12, padding: '.65rem 1.4rem', fontWeight: 700,
                  background: 'linear-gradient(135deg, #4f5dc0, #7c3aed)',
                  border: 'none', boxShadow: '0 4px 12px rgba(79,93,192,.3)',
                }}
              >
                {isRtl ? `← ${tr.next}` : `${tr.next} →`}
              </button>
            ) : (
              <button
                className="btn btn-primary"
                onClick={() => handleFinish(false)}
                style={{
                  borderRadius: 12, padding: '.65rem 1.4rem', fontWeight: 700,
                  background: 'linear-gradient(135deg, #16a34a, #15803d)',
                  border: 'none', boxShadow: '0 4px 12px rgba(22,163,74,.3)',
                }}
              >
                ✓ {tr.submitQuiz}
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  );
}