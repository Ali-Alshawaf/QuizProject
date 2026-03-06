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
  const { questions, timeLimitSeconds, title, id, allowPrevious, isPublic } = quiz;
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
  const containerRef = useRef<HTMLDivElement>(null);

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
    const block    = (e: Event) => e.preventDefault();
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
        answers: questions.map(q => ({ questionId: q.id!, selectedAnswer: answers[q.id!] ?? null })),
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
  const answeredCount = Object.keys(answers).length;

  /* ── INTRO ─────────────────────────────────────────────── */
  if (phase === 'intro') return (
    <div className="page-center" dir={isRtl ? 'rtl' : 'ltr'}>
      <div style={{
        maxWidth: 480, width: '100%',
        background: 'rgba(255,255,255,0.88)',
        border: '1.5px solid var(--border)',
        borderRadius: 'var(--radius-lg)',
        padding: '2.5rem 2rem',
        textAlign: 'center',
        backdropFilter: 'blur(20px)',
        boxShadow: 'var(--shadow-lg)',
        animation: 'fadeUp .35s ease both',
      }}>
        {/* Icon */}
        <div style={{
          width: 68, height: 68, borderRadius: '50%',
          background: 'linear-gradient(135deg, var(--sky-200), var(--violet-300))',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: '1.9rem', margin: '0 auto 1.25rem',
          boxShadow: '0 4px 16px var(--accentGlow)',
        }}>🎯</div>

        <h2 style={{ fontWeight: 800, fontSize: '1.4rem', marginBottom: '.4rem', letterSpacing: '-.02em' }}>
          {title}
        </h2>
        <p style={{ color: 'var(--muted2)', fontSize: '.85rem', marginBottom: '1.25rem' }}>
          {lang === 'ar' ? 'اقرأ التعليمات قبل البدء' : 'Read the instructions before starting'}
        </p>

        {/* Badges */}
        <div style={{ display: 'flex', justifyContent: 'center', gap: '.6rem', flexWrap: 'wrap', marginBottom: '1.5rem' }}>
          <span className="badge badge-violet">{questions.length} {tr.questions}</span>
          {timeLimitSeconds && (
            <span className="badge badge-warn">⏱ {Math.floor(timeLimitSeconds / 60)}{lang === 'ar' ? ' دق' : ' min'}</span>
          )}
          {!canGoBack && (
            <span className="badge badge-blush">{lang === 'ar' ? 'لا رجوع' : 'No back'}</span>
          )}
        </div>

        {/* Rules box */}
        <div style={{
          background: 'var(--surface3)',
          border: '1px solid var(--border)',
          borderRadius: 12, padding: '1rem 1.25rem',
          textAlign: isRtl ? 'right' : 'left',
          marginBottom: '1.5rem', fontSize: '.84rem',
        }}>
          <p style={{ fontWeight: 700, marginBottom: '.5rem', color: 'var(--text2)' }}>📋 {tr.rules}</p>
          {[tr.rule1, tr.rule2, tr.rule3, ...(timeLimitSeconds ? [tr.rule4] : [])].map((r, i) => (
            <p key={i} style={{ color: 'var(--muted)', marginTop: '.3rem', display: 'flex', gap: '.4rem' }}>
              <span style={{ color: 'var(--violet-400)', flexShrink: 0 }}>•</span> {r}
            </p>
          ))}
        </div>

        {/* CTA */}
        <button className="btn btn-primary" style={{ width: '100%', padding: '.85rem', fontSize: '1rem' }}
          onClick={handleStart}>
          {tr.startQuiz} →
        </button>
        <button className="btn btn-ghost" style={{ width: '100%', padding: '.75rem', fontSize: '.9rem', marginTop: '.6rem' }}
          onClick={() => setShowShareModal(true)}>
          🔗 {lang === 'ar' ? 'مشاركة الاختبار' : 'Share Quiz'}
        </button>
      </div>

      <ShareQuizModal
        isOpen={showShareModal}
        onClose={() => setShowShareModal(false)}
        quizId={id}
        quizTitle={title}
        isPublic={isPublic}
      />
    </div>
  );

  /* ── SUBMITTING ─────────────────────────────────────────── */
  if (phase === 'submitting') return (
    <div className="page-center">
      <div style={{ textAlign: 'center' }}>
        <div className="gen-dots" style={{ justifyContent: 'center', marginBottom: '1.25rem' }}>
          <span /><span /><span />
        </div>
        <p style={{ color: 'var(--muted)', fontWeight: 500 }}>{tr.submitting}</p>
      </div>
    </div>
  );

  /* ── REVIEW ─────────────────────────────────────────────── */
  if (phase === 'review' && result) return <ReviewPage result={result} quizTitle={title} />;

  /* ── QUIZ ───────────────────────────────────────────────── */
  return (
    <div ref={containerRef} className="quiz-fs" dir={isRtl ? 'rtl' : 'ltr'}>
      <div style={{ maxWidth: 1100, width: '100%', margin: '0 auto', padding: '1.75rem 2rem 6rem' }}>

        {/* Timer */}
        {remaining !== null && timeLimitSeconds && (
          <TimerBar remaining={remaining} total={timeLimitSeconds} />
        )}

        {error && <div className="alert alert-error" style={{ marginBottom: '1rem' }}>{error}</div>}

        {/* ── Progress bar + label ── */}
        <div style={{ marginBottom: '1.5rem' }}>
          {/* Segmented dots */}
          <div style={{ display: 'flex', gap: 3, marginBottom: '6px' }}>
            {questions.map((qItem, i) => {
              const isActive   = i === currentIdx;
              const isAnswered = answers[qItem.id!] !== undefined;
              return (
                <div
                  key={qItem.id}
                  onClick={() => { if (canGoBack || i >= currentIdx) setCurrentIdx(i); }}
                  title={`Q${i + 1}`}
                  style={{
                    flex: 1, height: 5, borderRadius: 999,
                    cursor: canGoBack || i >= currentIdx ? 'pointer' : 'default',
                    transition: 'background .2s',
                    background: isActive
                      ? 'var(--violet-500)'
                      : isAnswered
                      ? 'var(--sky-400)'
                      : 'var(--border)',
                  }}
                />
              );
            })}
          </div>

          {/* Stats row */}
          <div style={{ display: 'flex', gap: '1rem', fontSize: '.75rem', fontWeight: 500, color: 'var(--muted)' }}>
            <span>
              {lang === 'ar'
                ? `سؤال ${currentIdx + 1} من ${questions.length}`
                : `Q ${currentIdx + 1} / ${questions.length}`}
            </span>
            <span style={{ color: 'var(--sky-600)' }}>
              ✓ {answeredCount} {tr.answered}
            </span>
            <span>
              {questions.length - answeredCount} {tr.remaining}
            </span>
          </div>
        </div>

        {/* ── Question area ── */}
        {q && (
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 1.2fr) minmax(0, 1fr)',
            gap: '2rem',
            alignItems: 'flex-start',
          }}>

            {/* Left: question text + image */}
            <div style={{
              order: isRtl ? 2 : 1,
              borderInlineEnd: '1px solid var(--border)',
              paddingInlineEnd: '2rem',
            }}>
              {/* Q number pill */}
              <div style={{
                display: 'inline-flex', alignItems: 'center', gap: '.35rem',
                background: 'var(--violet-100)', color: 'var(--violet-700)',
                borderRadius: 99, padding: '.2rem .7rem',
                fontSize: '.72rem', fontWeight: 700, letterSpacing: '.04em',
                marginBottom: '.9rem',
              }}>
                ✦ {lang === 'ar' ? `السؤال ${currentIdx + 1}` : `Question ${currentIdx + 1}`}
              </div>

              <p style={{
                fontWeight: 700, fontSize: '1.05rem', lineHeight: 1.8,
                color: 'var(--text)', whiteSpace: 'pre-wrap',
                marginBottom: q.imageUrl ? '1.25rem' : 0,
                pointerEvents: 'none',
              }}>
                {q.questionText}
              </p>

              {q.imageUrl && (
                <div style={{
                  borderRadius: 14, overflow: 'hidden',
                  border: '1px solid var(--border)',
                  background: 'rgba(255,255,255,0.5)',
                  maxWidth: 500,
                }}>
                  <img
                    src={q.imageUrl}
                    alt={lang === 'ar' ? 'صورة السؤال' : 'Question image'}
                    style={{ width: '100%', display: 'block', objectFit: 'contain', maxHeight: 360 }}
                  />
                </div>
              )}
            </div>

            {/* Right: options */}
            <div style={{ order: isRtl ? 1 : 2 }}>
              <p style={{
                fontSize: '.72rem', fontWeight: 700, letterSpacing: '.08em',
                textTransform: 'uppercase', color: 'var(--muted2)', marginBottom: '.75rem',
              }}>
                {lang === 'ar' ? 'اختر إجابة' : 'Choose an answer'}
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '.5rem' }}>
                {q.options.map((opt, oi) => {
                  const chosen = answers[q.id!] === opt;
                  const letters = ['A','B','C','D','E'];
                  return (
                    <button
                      key={opt}
                      onClick={() => setAnswers(prev => ({ ...prev, [q.id!]: opt }))}
                      style={{
                        width: '100%',
                        textAlign: isRtl ? 'right' : 'left',
                        padding: '.75rem 1rem',
                        borderRadius: 12,
                        cursor: 'pointer',
                        fontSize: '.9rem',
                        fontFamily: 'var(--font)',
                        fontWeight: chosen ? 600 : 400,
                        transition: 'all .15s',
                        border: `1.5px solid ${chosen ? 'var(--violet-400)' : 'var(--border)'}`,
                        background: chosen
                          ? 'linear-gradient(135deg, rgba(197,212,254,0.4), rgba(124,148,248,0.15))'
                          : 'rgba(255,255,255,0.65)',
                        color: chosen ? 'var(--violet-800)' : 'var(--text)',
                        boxShadow: chosen ? 'var(--shadow-accent)' : 'var(--shadow-sm)',
                        backdropFilter: 'blur(6px)',
                        userSelect: 'none',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '.75rem',
                      }}
                    >
                      {/* Letter badge */}
                      <span style={{
                        width: 26, height: 26, borderRadius: 8, flexShrink: 0,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontSize: '.72rem', fontWeight: 800,
                        background: chosen ? 'var(--violet-500)' : 'var(--surface3)',
                        color: chosen ? '#fff' : 'var(--muted)',
                        transition: 'all .15s',
                      }}>
                        {letters[oi] ?? oi + 1}
                      </span>

                      <span style={{ flex: 1, whiteSpace: 'pre-wrap' }}>{opt}</span>

                      {chosen && (
                        <span style={{
                          width: 20, height: 20, borderRadius: '50%',
                          background: 'var(--violet-500)',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          color: '#fff', fontSize: '.65rem', flexShrink: 0,
                        }}>✓</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── Fixed bottom nav ── */}
      <div style={{
        position: 'fixed', bottom: 0, left: 0, right: 0,
        background: 'rgba(255,255,255,0.82)',
        backdropFilter: 'blur(16px)',
        borderTop: '1px solid var(--border)',
        padding: '1rem 1.5rem',
        zIndex: 100,
      }}>
        <div style={{
          maxWidth: 700, margin: '0 auto',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '.75rem',
        }}>
          <button
            className="btn btn-ghost"
            disabled={currentIdx === 0 || !canGoBack}
            onClick={() => setCurrentIdx(i => i - 1)}
          >
            {isRtl ? `${tr.prev} →` : `← ${tr.prev}`}
          </button>

          {/* Centre: answered counter */}
          <div style={{
            display: 'flex', alignItems: 'center', gap: '.4rem',
            fontSize: '.78rem', color: 'var(--muted2)', fontWeight: 500,
          }}>
            <span style={{
              display: 'inline-block', width: 8, height: 8, borderRadius: '50%',
              background: answeredCount === questions.length ? 'var(--success)' : 'var(--violet-400)',
            }} />
            {answeredCount} / {questions.length}
          </div>

          {currentIdx < questions.length - 1 ? (
            <button className="btn btn-primary" onClick={() => setCurrentIdx(i => i + 1)}>
              {isRtl ? `← ${tr.next}` : `${tr.next} →`}
            </button>
          ) : (
            <button
              className="btn btn-primary"
              style={{ background: 'linear-gradient(135deg, var(--sky-500), var(--violet-600))' }}
              onClick={() => handleFinish(false)}
            >
              ✓ {tr.submitQuiz}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
