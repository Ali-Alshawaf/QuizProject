import { useState, useCallback, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { normalizeImageUrl } from '../utils/answers';
import { useCountdown } from '../hooks/useCountdown';
import { TimerBar } from './TimerBar';
import { ReviewPage } from './ReviewPage';
import ShareQuizModal from './ShareQuizModal';
import { attemptApi } from '../services/api';
import { useLang } from '../context/LangContext';
import { useT } from '../i18n/translations';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faXmark, faCheck } from '@fortawesome/free-solid-svg-icons';
import type { QuizDetail, Answers, AttemptResult } from '../types';
import { swalConfirm } from '../utils/swal';

interface QuizRunnerProps {
  quiz: QuizDetail;
  onComplete?: (attemptId: number, result: AttemptResult) => void;
  exitPath?: string;
}

export function QuizRunner({ quiz, onComplete, exitPath }: QuizRunnerProps) {
  const { questions, timeLimitSeconds, title, id, allowPrevious } = quiz;
  const canGoBack = allowPrevious ?? true;
  const { lang, isRtl } = useLang();
  const tr = useT(lang);
  const ar = lang === 'ar';
  const navigate = useNavigate();

  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers]       = useState<Answers>({});
  const [phase, setPhase]           = useState<'quiz' | 'submitting' | 'review'>('quiz');
  const [startTime]                 = useState(() => Date.now());
  const [result, setResult]         = useState<AttemptResult | null>(null);
  const [error, setError]           = useState('');
  const [animKey, setAnimKey]       = useState(0);
  const containerRef                = useRef<HTMLDivElement>(null);

  const enterFS = () => (containerRef.current ?? document.documentElement).requestFullscreen?.();
  const exitFS  = () => document.fullscreenElement && document.exitFullscreen();

  useEffect(() => {
    enterFS();
  }, []);

  useEffect(() => {
    if (phase !== 'quiz') return;
    const onFsChange = async () => {
      if (!document.fullscreenElement) {
        const stay = await swalConfirm({
          title: ar ? 'خرجت من ملء الشاشة' : 'Exited Fullscreen',
          text:  ar ? 'هل تريد الاستمرار في الاختبار؟' : 'Do you want to continue the quiz?',
          confirmText: ar ? 'استمرار' : 'Continue',
          cancelText:  ar ? 'خروج' : 'Exit',
          target: containerRef.current,
        });
        if (stay) enterFS(); else navigate(`/quiz/details/${id}`);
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
        const ok = await swalConfirm({
          title: ar ? 'تسليم الاختبار؟' : 'Submit Quiz?',
          text:  `${unanswered} ${tr.submitConfirm}`,
          confirmText: ar ? 'تسليم' : 'Submit',
          cancelText:  ar ? 'إكمال' : 'Keep going',
          danger: false,
          target: containerRef.current,
        });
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
      setResult(res);
      if (onComplete) {
        onComplete(res.attemptId, res);
      } else {
        setPhase('review');
      }
    } catch {
      setError(tr.errGeneral); setPhase('quiz'); enterFS();
    }
  }, [answers, quiz.id, questions, startTime, tr, onComplete]);

  const { remaining } = useCountdown(
    phase === 'quiz' ? timeLimitSeconds : null,
    () => handleFinish(true)
  );

  const goToQuestion = (idx: number) => {
    setCurrentIdx(idx);
    setAnimKey(k => k + 1);
  };

  const handleExit = async () => {
    const ok = await swalConfirm({
      title: ar ? 'خروج من الاختبار؟' : 'Exit Quiz?',
      text:  ar ? 'سيُفقد تقدمك الحالي.' : 'Your progress will be lost.',
      confirmText: ar ? 'خروج' : 'Exit',
      cancelText:  ar ? 'إكمال' : 'Cancel',
      danger: true,
      target: containerRef.current,
    });
    if (ok) { exitFS(); navigate(exitPath ?? `/quiz/details/${id}`); }
  };

  const q = questions[currentIdx];
  const answeredCount = Object.keys(answers).length;
  const progress = (answeredCount / questions.length) * 100;

  /* ══ SUBMITTING ═════════════════════════════════════════════════ */
  if (phase === 'submitting') return (
    <div className="page-center" style={{ background: 'var(--quiz-submit-bg)', minHeight: '100vh' }}>
      <div style={{ textAlign: 'center' }}>
        <div style={{
          width: 64, height: 64, borderRadius: '50%',
          background: 'linear-gradient(135deg, var(--primary-hover), var(--violet-600))',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          margin: '0 auto 1.25rem',
          boxShadow: '0 8px 24px rgba(79,93,192,.3)',
          animation: 'pulse-soft 1.2s ease-in-out infinite',
          fontSize: '1.5rem',
        }}>⏳</div>
        <p style={{ color: 'var(--quiz-sub-color)', fontWeight: 600 }}>{tr.submitting}</p>
      </div>
    </div>
  );

  /* ══ REVIEW ═════════════════════════════════════════════════════ */
  const handleRetake = () => {
    navigate(`/quiz/details/${id}`);
  };

  if (phase === 'review' && result) return (
    <ReviewPage result={result} quizTitle={title} onRetake={handleRetake} showAnswers={quiz.showAnswers !== false} />
  );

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
          box-shadow: 0 4px 16px var(--quiz-track-color);
        }
        .quiz-option:active:not([disabled]) {
          transform: scale(.98);
        }
        @media (max-width: 480px) {
          .quiz-nav-center { display: none; }
          .quiz-exit-text  { display: none; }
          .quiz-nav-btn    { padding: .55rem .95rem !important; font-size: .82rem !important; }
          .quiz-header-count { display: none; }
        }
      `}</style>

      <div
        ref={containerRef}
        className="quiz-fs"
        dir={isRtl ? 'rtl' : 'ltr'}
        style={{
          minHeight: '100vh',
          background: 'var(--background)',
          display: 'flex', flexDirection: 'column',
        }}
      >

        {/* ── Top header bar ── */}
        <div style={{
          position: 'sticky', top: 0, zIndex: 50,
          background: 'var(--quiz-header-bg)', backdropFilter: 'blur(12px)',
          borderBottom: '1px solid var(--quiz-border)',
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
              <p style={{ fontWeight: 800, fontSize: '.88rem', color: 'var(--quiz-title-color)',
                overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {title}
              </p>
              <p style={{ fontSize: '.75rem', color: 'var(--quiz-sub-color)', margin: 0 }}>
                {ar
                  ? `سؤال ${currentIdx + 1} من ${questions.length}`
                  : `Question ${currentIdx + 1} of ${questions.length}`}
                {' · '}
                <span style={{ color: 'var(--success)', fontWeight: 600 }}>
                  {answeredCount} {tr.answered}
                </span>
              </p>
            </div>

            {/* Right: progress pill + exit */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '.6rem', flexShrink: 0 }}>
              {/* Circular progress */}
              <div style={{ position: 'relative', width: 44, height: 44, flexShrink: 0 }}>
                <svg width="44" height="44" style={{ transform: 'rotate(-90deg)' }}>
                  <circle cx="22" cy="22" r="18" fill="none" stroke="var(--quiz-track-color)" strokeWidth="3.5" />
                  <circle cx="22" cy="22" r="18" fill="none"
                    stroke="url(#prog)" strokeWidth="3.5"
                    strokeLinecap="round"
                    strokeDasharray={`${2 * Math.PI * 18}`}
                    strokeDashoffset={`${2 * Math.PI * 18 * (1 - progress / 100)}`}
                    style={{ transition: 'stroke-dashoffset .4s ease' }}
                  />
                  <defs>
                    <linearGradient id="prog" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="var(--quiz-prog-color)" />
                      <stop offset="100%" stopColor="var(--violet-600)" />
                    </linearGradient>
                  </defs>
                </svg>
                <span style={{
                  position: 'absolute', inset: 0, display: 'flex', alignItems: 'center',
                  justifyContent: 'center', fontSize: '.65rem', fontWeight: 800, color: 'var(--quiz-nav-btn)',
                }}>
                  {Math.round(progress)}%
                </span>
              </div>

              {!quiz.isPublic && (
                <button
                  style={{
                    background: 'var(--rose-50)', border: '1px solid var(--rose-200)',
                    color: 'var(--rose-500)', borderRadius: 8, padding: '.35rem .8rem',
                    fontSize: '.75rem', fontWeight: 700, cursor: 'pointer',
                    fontFamily: 'var(--font)',
                  }}
                  onClick={handleExit}
                >
                  <FontAwesomeIcon icon={faXmark} />
                  <span className="quiz-exit-text"> {ar ? 'خروج' : 'Exit'}</span>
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
                  ? 'var(--quiz-dot-active)'
                  : answers[qItem.id] !== undefined
                  ? 'var(--quiz-dot-answered)'
                  : 'var(--quiz-dot-empty)',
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
                background: 'linear-gradient(135deg, var(--primary-hover), var(--violet-600))',
                color: 'white', borderRadius: 99,
                padding: '.3rem .9rem', fontSize: '.78rem', fontWeight: 700,
                boxShadow: '0 2px 8px rgba(79,93,192,.3)',
              }}>
                {ar ? `السؤال ${currentIdx + 1}` : `Question ${currentIdx + 1}`}
                {answers[q.id] && <span style={{ opacity: .8 }}>· <FontAwesomeIcon icon={faCheck} /></span>}
              </span>
            </div>

            {/* Reading Passage block (STEP Reading only) */}
            {q.passageText && (
              <div style={{
                background: 'var(--quiz-card-bg)', backdropFilter: 'blur(12px)',
                borderRadius: 20, border: '1px solid var(--quiz-border)',
                borderLeft: '4px solid #6366f1',
                boxShadow: '0 4px 32px var(--quiz-track-color)',
                padding: 'clamp(1.1rem, 2.5vw, 1.6rem)',
                marginBottom: '1rem',
              }}>
                {q.topicDomain && (
                  <div style={{
                    display: 'inline-flex', alignItems: 'center', gap: '.4rem',
                    background: 'rgba(99,102,241,0.12)',
                    color: '#6366f1',
                    border: '1px solid rgba(99,102,241,0.25)',
                    borderRadius: 99,
                    padding: '.22rem .72rem',
                    fontSize: '.68rem', fontWeight: 700,
                    letterSpacing: '.07em', textTransform: 'uppercase',
                    marginBottom: '.85rem',
                  }}>
                    <span style={{ fontSize: '.8rem' }}>📖</span>
                    {q.topicDomain}
                  </div>
                )}
                <p style={{
                  fontSize: 'clamp(.82rem, 2vw, .94rem)', lineHeight: 1.85,
                  color: 'var(--quiz-title-color)', margin: 0,
                  whiteSpace: 'pre-wrap',
                  textAlign: isRtl ? 'right' : 'left',
                }}>
                  {q.passageText}
                </p>
              </div>
            )}

            {/* Question card */}
            <div style={{
              background: 'var(--quiz-card-bg)', backdropFilter: 'blur(12px)',
              borderRadius: 20, border: '1px solid var(--quiz-border)',
              boxShadow: '0 4px 32px var(--quiz-track-color)',
              overflow: 'hidden', marginBottom: '1.25rem',
            }}>
              {/* Question text */}
              <div style={{ padding: 'clamp(1.25rem, 3vw, 2rem)' }}>
                <p style={{
                  fontWeight: 700, fontSize: 'clamp(1rem, 2.5vw, 1.2rem)',
                  lineHeight: 1.75, color: 'var(--quiz-title-color)',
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
                  borderTop: '1px solid var(--quiz-border)',
                  background: 'var(--bg-primary)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  padding: '1rem',
                  maxHeight: 360, overflow: 'hidden',
                }}>
                  <img
                    src={normalizeImageUrl(q.imageUrl) ?? ''}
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
                const letter = String.fromCharCode(65 + i);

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
                      border: `2px solid ${chosen ? 'var(--quiz-opt-accent)' : 'var(--quiz-border)'}`,
                      background: chosen
                        ? 'color-mix(in srgb, var(--quiz-opt-accent) 10%, transparent)'
                        : 'var(--quiz-option-bg)',
                      fontFamily: 'var(--font)',
                      textAlign: isRtl ? 'right' : 'left',
                      userSelect: 'none',
                      boxShadow: chosen ? '0 4px 16px color-mix(in srgb, var(--quiz-opt-accent) 16%, transparent)' : 'none',
                      animation: `optionPop .3s ${i * 60}ms ease both`,
                      flexDirection: isRtl ? 'row-reverse' : 'row',
                    }}
                  >
                    {/* Letter badge */}
                    <div style={{
                      width: 34, height: 34, borderRadius: 10, flexShrink: 0,
                      background: chosen ? 'var(--quiz-opt-accent)' : 'var(--quiz-option-bg)',
                      border: '1.5px solid var(--quiz-opt-accent)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: '.8rem', fontWeight: 800,
                      color: chosen ? 'white' : 'var(--quiz-opt-accent)',
                      transition: 'all .15s',
                    }}>
                      {chosen ? <FontAwesomeIcon icon={faCheck} /> : letter}
                    </div>

                    {/* Option text */}
                    <span style={{
                      flex: 1, fontSize: '.9rem', fontWeight: chosen ? 700 : 500,
                      color: chosen ? 'var(--quiz-opt-accent)' : 'var(--quiz-opt-text)',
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
          background: 'var(--quiz-nav-bg)', backdropFilter: 'blur(12px)',
          borderTop: '1px solid var(--quiz-border)',
          padding: '.9rem clamp(1rem, 4vw, 2.5rem)',
        }}>
          <div style={{
            maxWidth: 900, margin: '0 auto',
            display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '.75rem',
          }}>
            {/* Prev */}
            <button
              className="btn btn-ghost quiz-nav-btn"
              disabled={currentIdx === 0 || !canGoBack}
              onClick={() => goToQuestion(currentIdx - 1)}
              style={{
                borderRadius: 12, padding: '.65rem 1.4rem',
                border: '1.5px solid var(--quiz-border)',
                color: 'var(--quiz-nav-btn)', fontWeight: 600,
                opacity: (currentIdx === 0 || !canGoBack) ? 0.35 : 1,
              }}
            >
              {isRtl ? `${tr.prev} →` : `← ${tr.prev}`}
            </button>

            {/* Center: answered count */}
            <span className="quiz-nav-center" style={{ fontSize: '.78rem', color: 'var(--quiz-sub-color)', fontWeight: 600 }}>
              {answeredCount}/{questions.length} {ar ? 'مُجاب' : 'answered'}
            </span>

            {/* Next / Submit */}
            {currentIdx < questions.length - 1 ? (
              <button
                className="btn btn-primary quiz-nav-btn"
                onClick={() => goToQuestion(currentIdx + 1)}
                style={{
                  borderRadius: 12, padding: '.65rem 1.4rem', fontWeight: 700,
                  background: 'linear-gradient(135deg, var(--primary-hover), var(--violet-600))',
                  border: 'none', boxShadow: '0 4px 12px rgba(79,93,192,.3)',
                }}
              >
                {isRtl ? `← ${tr.next}` : `${tr.next} →`}
              </button>
            ) : (
              <button
                className="btn btn-primary quiz-nav-btn"
                onClick={() => handleFinish(false)}
                style={{
                  borderRadius: 12, padding: '.65rem 1.4rem', fontWeight: 700,
                  background: 'linear-gradient(135deg, var(--success), var(--emerald-700, #047857))',
                  border: 'none', boxShadow: '0 4px 12px rgba(22,163,74,.3)',
                }}
              >
                <FontAwesomeIcon icon={faCheck} /> {tr.submitQuiz}
              </button>
            )}
          </div>
        </div>
      </div>

    </>
  );
}
