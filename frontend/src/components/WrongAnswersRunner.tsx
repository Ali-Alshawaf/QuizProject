import { useState } from 'react';
import { isOptionCorrect, normalizeImageUrl } from '../utils/answers';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faCheck, faXmark, faLightbulb, faArrowLeft, faRotate,
  faFire, faBullseye, faChevronRight,
} from '@fortawesome/free-solid-svg-icons';
import { useLang } from '../context/LangContext';
import { useT } from '../i18n/translations';
import type { AnswerReview } from '../types';

interface WrongAnswersRunnerProps {
  wrongQuestions: AnswerReview[];
  quizTitle: string;
  onBack: () => void;
}

type Phase = 'quiz' | 'done';

export function WrongAnswersRunner({ wrongQuestions, quizTitle, onBack }: WrongAnswersRunnerProps) {
  const { lang, isRtl } = useLang();
  const tr = useT(lang);
  const ar = lang === 'ar';

  const [phase, setPhase]         = useState<Phase>('quiz');
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selected, setSelected]   = useState<string | null>(null);
  const [revealed, setRevealed]   = useState(false);
  const [retryAnswers, setRetryAnswers] = useState<Record<number, string>>({});
  const [showExpl, setShowExpl]   = useState(false);

  const q = wrongQuestions[currentIdx];
  const total = wrongQuestions.length;
  const progress = Math.round(((currentIdx) / total) * 100);

  const correctCount = Object.entries(retryAnswers).filter(([qid, ans]) => {
    const item = wrongQuestions.find(w => w.questionId === Number(qid));
    return item && ans === item.correctAnswer;
  }).length;

  const handleSelect = (opt: string) => {
    if (revealed) return;
    setSelected(opt);
    setRevealed(true);
    setShowExpl(false);
    setRetryAnswers(prev => ({ ...prev, [q.questionId]: opt }));
  };

  const handleNext = () => {
    if (currentIdx < total - 1) {
      setCurrentIdx(i => i + 1);
      setSelected(null);
      setRevealed(false);
      setShowExpl(false);
    } else {
      setPhase('done');
    }
  };

  const handleRetryAgain = () => {
    setPhase('quiz');
    setCurrentIdx(0);
    setSelected(null);
    setRevealed(false);
    setShowExpl(false);
    setRetryAnswers({});
  };

  /* ══ DONE SCREEN ════════════════════════════════════════════ */
  if (phase === 'done') {
    const pct = total > 0 ? Math.round((correctCount / total) * 100) : 0;
    const improved = correctCount > 0;

    return (
      <div className="page" dir={isRtl ? 'rtl' : 'ltr'}>
        <style>{`
          @keyframes wa-pop {
            from { opacity: 0; transform: scale(.92) translateY(12px); }
            to   { opacity: 1; transform: scale(1) translateY(0); }
          }
          .wa-done-card { animation: wa-pop .4s ease both; }
        `}</style>
        <div style={{ maxWidth: 560, margin: '0 auto' }}>

          <div className="wa-done-card" style={{
            background: 'var(--surface)',
            border: '1.5px solid var(--border-default)',
            borderRadius: 'var(--radius-xl)',
            padding: 'clamp(2rem, 6vw, 3rem) clamp(1.5rem, 4vw, 2.5rem)',
            textAlign: 'center',
            boxShadow: 'var(--shadow-lg)',
            marginBottom: '1.5rem',
          }}>
            {/* Icon */}
            <div style={{
              width: 80, height: 80, borderRadius: '50%', margin: '0 auto 1.25rem',
              background: improved
                ? 'linear-gradient(135deg, var(--emerald-500), var(--emerald-600))'
                : 'linear-gradient(135deg, var(--amber-400), var(--amber-500))',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '2rem', boxShadow: improved
                ? '0 8px 24px rgba(16,185,129,.3)'
                : '0 8px 24px rgba(245,158,11,.3)',
            }}>
              <FontAwesomeIcon icon={improved ? faBullseye : faFire} style={{ color: 'white' }} />
            </div>

            {/* Title */}
            <h2 style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 .4rem' }}>
              {tr.improvementTitle}
            </h2>
            <p style={{ color: 'var(--text-muted)', fontSize: '.9rem', margin: '0 0 1.75rem' }}>
              {tr.improvementSub}
            </p>

            {/* Score ring */}
            <div style={{ position: 'relative', width: 100, height: 100, margin: '0 auto 1.5rem' }}>
              <svg width="100" height="100" style={{ transform: 'rotate(-90deg)' }}>
                <circle cx="50" cy="50" r="42" fill="none" stroke="var(--border-default)" strokeWidth="6" />
                <circle cx="50" cy="50" r="42" fill="none"
                  stroke={pct >= 70 ? 'var(--emerald-500)' : pct >= 50 ? 'var(--amber-500)' : 'var(--rose-500)'}
                  strokeWidth="6" strokeLinecap="round"
                  strokeDasharray={`${2 * Math.PI * 42}`}
                  strokeDashoffset={`${2 * Math.PI * 42 * (1 - pct / 100)}`}
                  style={{ transition: 'stroke-dashoffset 1s ease' }}
                />
              </svg>
              <div style={{
                position: 'absolute', inset: 0,
                display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
              }}>
                <span style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1 }}>
                  {pct}%
                </span>
              </div>
            </div>

            {/* Stats */}
            <div style={{
              display: 'flex', gap: '.75rem', justifyContent: 'center', flexWrap: 'wrap',
              marginBottom: '1.75rem',
            }}>
              <div style={{
                background: 'color-mix(in srgb, var(--emerald-500) 12%, transparent)',
                border: '1.5px solid var(--emerald-500)',
                borderRadius: 12, padding: '.7rem 1.2rem', textAlign: 'center',
              }}>
                <div style={{ fontSize: '1.6rem', fontWeight: 800, color: 'var(--emerald-500)', lineHeight: 1 }}>
                  {correctCount}
                </div>
                <div style={{ fontSize: '.72rem', fontWeight: 600, color: 'var(--emerald-500)', marginTop: '.2rem' }}>
                  <FontAwesomeIcon icon={faCheck} /> {tr.gotRightThisTime}
                </div>
              </div>
              <div style={{
                background: 'color-mix(in srgb, var(--rose-500) 12%, transparent)',
                border: '1.5px solid var(--rose-500)',
                borderRadius: 12, padding: '.7rem 1.2rem', textAlign: 'center',
              }}>
                <div style={{ fontSize: '1.6rem', fontWeight: 800, color: 'var(--rose-500)', lineHeight: 1 }}>
                  {total - correctCount}
                </div>
                <div style={{ fontSize: '.72rem', fontWeight: 600, color: 'var(--rose-500)', marginTop: '.2rem' }}>
                  <FontAwesomeIcon icon={faXmark} /> {ar ? 'لا تزال خاطئة' : 'Still incorrect'}
                </div>
              </div>
              <div style={{
                background: 'var(--background-subtle)',
                border: '1.5px solid var(--border-default)',
                borderRadius: 12, padding: '.7rem 1.2rem', textAlign: 'center',
              }}>
                <div style={{ fontSize: '1.6rem', fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1 }}>
                  {total}
                </div>
                <div style={{ fontSize: '.72rem', fontWeight: 600, color: 'var(--text-muted)', marginTop: '.2rem' }}>
                  {tr.wrongBefore}
                </div>
              </div>
            </div>

            {/* Actions */}
            <div style={{ display: 'flex', gap: '.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
              <button className="btn btn-ghost"
                onClick={onBack}
                style={{ display: 'flex', alignItems: 'center', gap: '.4rem' }}>
                <FontAwesomeIcon icon={faArrowLeft} /> {tr.backToResults}
              </button>
              <button className="btn btn-primary"
                onClick={handleRetryAgain}
                style={{ display: 'flex', alignItems: 'center', gap: '.4rem' }}>
                <FontAwesomeIcon icon={faRotate} /> {tr.retryAgain}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  /* ══ QUIZ SCREEN ═════════════════════════════════════════════ */
  const isCorrectAnswer = selected === q.correctAnswer;

  return (
    <div className="page" dir={isRtl ? 'rtl' : 'ltr'}>
      <style>{`
        @keyframes wa-slide {
          from { opacity: 0; transform: translateX(${isRtl ? '-' : ''}16px); }
          to   { opacity: 1; transform: translateX(0); }
        }
        @keyframes wa-reveal {
          from { opacity: 0; transform: translateY(8px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        .wa-option {
          transition: transform .15s, box-shadow .15s, border-color .15s, background .15s;
        }
        .wa-option:hover:not([disabled]) {
          transform: translateY(-2px);
          box-shadow: 0 4px 16px rgba(99,102,241,.14);
        }
      `}</style>

      <div style={{ maxWidth: 760, margin: '0 auto' }}>

        {/* ── Header banner ── */}
        <div style={{
          background: 'linear-gradient(135deg, var(--rose-50) 0%, var(--violet-50) 100%)',
          border: '1.5px solid color-mix(in srgb, var(--rose-500) 20%, transparent)',
          borderRadius: 'var(--radius-lg)',
          padding: '1rem 1.5rem',
          marginBottom: '1.5rem',
          display: 'flex', alignItems: 'center', gap: '1rem',
          flexWrap: 'wrap',
        }}>
          <div style={{
            width: 40, height: 40, borderRadius: 12, flexShrink: 0,
            background: 'linear-gradient(135deg, var(--rose-500), var(--violet-600))',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            boxShadow: '0 4px 12px rgba(244,63,94,.25)',
          }}>
            <FontAwesomeIcon icon={faFire} style={{ color: 'white', fontSize: '.9rem' }} />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 700, fontSize: '.9rem', color: 'var(--text-primary)' }}>
              {tr.wrongAnswersMode}
            </div>
            <div style={{ fontSize: '.78rem', color: 'var(--text-muted)', marginTop: '.1rem' }}>
              {quizTitle}
            </div>
          </div>
          <button
            className="btn btn-ghost"
            onClick={onBack}
            style={{ fontSize: '.8rem', padding: '.35rem .75rem', flexShrink: 0 }}>
            <FontAwesomeIcon icon={faArrowLeft} />
          </button>
        </div>

        {/* ── Progress bar ── */}
        <div style={{ marginBottom: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '.4rem' }}>
            <span style={{ fontSize: '.75rem', fontWeight: 600, color: 'var(--text-muted)' }}>
              {ar
                ? `سؤال ${currentIdx + 1} من ${total}`
                : `Question ${currentIdx + 1} of ${total}`}
            </span>
            <span style={{ fontSize: '.75rem', fontWeight: 700, color: 'var(--primary)' }}>
              {progress}%
            </span>
          </div>
          <div style={{ height: 6, borderRadius: 99, background: 'var(--border-default)', overflow: 'hidden' }}>
            <div style={{
              height: '100%', borderRadius: 99,
              width: `${progress}%`,
              background: 'linear-gradient(90deg, var(--rose-500), var(--violet-600))',
              transition: 'width .4s ease',
            }} />
          </div>
        </div>

        {/* ── Question card ── */}
        <div key={currentIdx} style={{ animation: 'wa-slide .3s ease both' }}>

          {/* Badge */}
          <div style={{ marginBottom: '1rem' }}>
            <span style={{
              display: 'inline-flex', alignItems: 'center', gap: '.35rem',
              background: 'linear-gradient(135deg, var(--rose-500), var(--violet-600))',
              color: 'white', borderRadius: 99, padding: '.28rem .85rem',
              fontSize: '.75rem', fontWeight: 700,
              boxShadow: '0 2px 8px rgba(244,63,94,.25)',
            }}>
              <FontAwesomeIcon icon={faFire} style={{ fontSize: '.65rem' }} />
              {ar ? `السؤال ${currentIdx + 1}` : `Question ${currentIdx + 1}`}
            </span>
          </div>

          {/* Question image — shown only when the question has an extracted image */}
          {q.imageUrl && (
            <div style={{ marginBottom: '1rem', borderRadius: 'var(--radius-lg)', overflow: 'hidden', border: '1.5px solid var(--border-default)', background: 'var(--surface-2)' }}>
              <img
                src={normalizeImageUrl(q.imageUrl) ?? ''}
                alt={ar ? 'صورة السؤال' : 'Question image'}
                onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
                style={{ width: '100%', maxHeight: 320, objectFit: 'contain', display: 'block' }}
              />
            </div>
          )}

          {/* Question text */}
          <div style={{
            background: 'var(--surface)',
            border: '1.5px solid var(--border-default)',
            borderRadius: 'var(--radius-lg)',
            padding: 'clamp(1.25rem, 3vw, 1.75rem)',
            marginBottom: '1rem',
            boxShadow: 'var(--shadow-sm)',
          }}>
            <p style={{
              fontWeight: 700, fontSize: 'clamp(.95rem, 2.2vw, 1.1rem)',
              lineHeight: 1.75, color: 'var(--text-primary)', margin: 0,
              textAlign: isRtl ? 'right' : 'left',
            }}>
              {q.questionText}
            </p>
          </div>

          {/* Options */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '.6rem', marginBottom: '1rem' }}>
            {q.options.map((opt, i) => {
              const letter = String.fromCharCode(65 + i);
              const isChosen = selected === opt;
              const isRight = isOptionCorrect(opt, q.correctAnswer);

              let border = 'var(--border-default)';
              let bg = 'var(--surface)';
              let color = 'var(--text-secondary)';
              let badgeText = '';
              let badgeIcon = null as typeof faCheck | null;

              if (revealed) {
                if (isRight) {
                  border = 'var(--emerald-500)';
                  bg = 'color-mix(in srgb, var(--emerald-500) 10%, transparent)';
                  color = 'var(--emerald-500)';
                  badgeText = ar ? '✓ صحيح' : '✓ Correct';
                  badgeIcon = faCheck;
                }
                if (isChosen && !isRight) {
                  border = 'var(--rose-500)';
                  bg = 'color-mix(in srgb, var(--rose-500) 10%, transparent)';
                  color = 'var(--rose-500)';
                  badgeText = tr.yourAnswer;
                  badgeIcon = faXmark;
                }
                if (isChosen && isRight) {
                  border = 'var(--emerald-500)';
                  bg = 'color-mix(in srgb, var(--emerald-500) 15%, transparent)';
                  color = 'var(--emerald-500)';
                  badgeText = ar ? '✓ إجابتك صحيحة!' : '✓ Correct!';
                  badgeIcon = faCheck;
                }
              } else {
                if (isChosen) {
                  border = 'var(--primary)';
                  bg = 'color-mix(in srgb, var(--primary) 10%, transparent)';
                  color = 'var(--primary)';
                }
              }

              return (
                <button
                  key={opt}
                  className="wa-option"
                  disabled={revealed}
                  onClick={() => handleSelect(opt)}
                  style={{
                    width: '100%', display: 'flex', alignItems: 'center', gap: '.85rem',
                    padding: '.85rem 1.1rem', borderRadius: 12, cursor: revealed ? 'default' : 'pointer',
                    border: `2px solid ${border}`, background: bg,
                    fontFamily: 'var(--font)',
                    textAlign: isRtl ? 'right' : 'left',
                    flexDirection: isRtl ? 'row-reverse' : 'row',
                  }}
                >
                  {/* Letter badge */}
                  <div style={{
                    width: 32, height: 32, borderRadius: 9, flexShrink: 0,
                    border: `1.5px solid ${border}`,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: '.78rem', fontWeight: 800, color,
                    background: revealed && (isRight || (isChosen && !isRight)) ? border : 'transparent',
                    transition: 'all .15s',
                  }}>
                    <span style={{ color: revealed && (isRight || (isChosen && !isRight)) ? 'white' : color }}>
                      {revealed && isChosen
                        ? <FontAwesomeIcon icon={isRight ? faCheck : faXmark} />
                        : letter}
                    </span>
                  </div>

                  {/* Option text */}
                  <span style={{
                    flex: 1, fontSize: '.88rem', fontWeight: 600, color,
                    lineHeight: 1.5, whiteSpace: 'pre-wrap',
                    textAlign: isRtl ? 'right' : 'left',
                  }}>
                    {opt}
                  </span>

                  {/* Badge */}
                  {revealed && badgeIcon && (
                    <span style={{
                      fontSize: '.7rem', fontWeight: 700, flexShrink: 0, color,
                      display: 'inline-flex', alignItems: 'center', gap: '.2rem',
                    }}>
                      <FontAwesomeIcon icon={badgeIcon} /> {badgeText}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* ── Feedback area ── */}
          {revealed && (
            <div style={{ animation: 'wa-reveal .3s ease both' }}>

              {/* Result banner */}
              <div style={{
                background: isCorrectAnswer
                  ? 'color-mix(in srgb, var(--emerald-500) 12%, transparent)'
                  : 'color-mix(in srgb, var(--rose-500) 12%, transparent)',
                border: `1.5px solid ${isCorrectAnswer ? 'var(--emerald-500)' : 'var(--rose-500)'}`,
                borderRadius: 12, padding: '.9rem 1.1rem',
                display: 'flex', alignItems: 'center', gap: '.75rem',
                marginBottom: q.explanation ? '.75rem' : '1rem',
              }}>
                <div style={{
                  width: 36, height: 36, borderRadius: 10, flexShrink: 0,
                  background: isCorrectAnswer ? 'var(--emerald-500)' : 'var(--rose-500)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  <FontAwesomeIcon
                    icon={isCorrectAnswer ? faCheck : faXmark}
                    style={{ color: 'white', fontSize: '1rem' }}
                  />
                </div>
                <div>
                  <div style={{
                    fontWeight: 700, fontSize: '.88rem',
                    color: isCorrectAnswer ? 'var(--emerald-500)' : 'var(--rose-500)',
                  }}>
                    {isCorrectAnswer
                      ? (ar ? 'ممتاز! إجابة صحيحة 🎉' : 'Excellent! Correct answer 🎉')
                      : (ar ? 'إجابة خاطئة' : 'Incorrect answer')}
                  </div>
                  {!isCorrectAnswer && (
                    <div style={{ fontSize: '.8rem', color: 'var(--text-muted)', marginTop: '.2rem' }}>
                      {ar ? `الإجابة الصحيحة: ${q.correctAnswer}` : `Correct answer: ${q.correctAnswer}`}
                    </div>
                  )}
                </div>
              </div>

              {/* Explanation toggle */}
              {q.explanation && (
                <>
                  {!showExpl ? (
                    <button
                      onClick={() => setShowExpl(true)}
                      style={{
                        background: 'var(--background-subtle)',
                        border: '1.5px solid var(--border-default)',
                        borderRadius: 10, padding: '.55rem 1rem',
                        fontSize: '.82rem', fontWeight: 600,
                        color: 'var(--text-muted)', cursor: 'pointer',
                        fontFamily: 'var(--font)',
                        display: 'flex', alignItems: 'center', gap: '.4rem',
                        marginBottom: '1rem',
                      }}
                    >
                      <FontAwesomeIcon icon={faLightbulb} style={{ color: 'var(--amber-500)' }} />
                      {tr.showExplanation}
                    </button>
                  ) : (
                    <div style={{
                      background: 'color-mix(in srgb, var(--amber-500) 8%, transparent)',
                      border: '1.5px solid var(--amber-400)',
                      borderRadius: 12, padding: '.9rem 1.1rem',
                      marginBottom: '1rem', fontSize: '.85rem', lineHeight: 1.7,
                      color: 'var(--text-secondary)',
                    }}>
                      <div style={{
                        fontWeight: 700, fontSize: '.8rem', color: 'var(--amber-600)',
                        marginBottom: '.4rem',
                        display: 'flex', alignItems: 'center', gap: '.3rem',
                      }}>
                        <FontAwesomeIcon icon={faLightbulb} /> {tr.explanation2}
                      </div>
                      {q.explanation}
                    </div>
                  )}
                </>
              )}

              {/* Next / Done button */}
              <div style={{ display: 'flex', justifyContent: isRtl ? 'flex-start' : 'flex-end' }}>
                <button
                  className="btn btn-primary"
                  onClick={handleNext}
                  style={{
                    display: 'flex', alignItems: 'center', gap: '.5rem',
                    background: 'linear-gradient(135deg, var(--rose-500), var(--violet-600))',
                    border: 'none', borderRadius: 12,
                    padding: '.7rem 1.5rem', fontWeight: 700,
                    boxShadow: '0 4px 12px rgba(244,63,94,.25)',
                  }}
                >
                  {currentIdx < total - 1
                    ? (isRtl
                      ? <><FontAwesomeIcon icon={faChevronRight} style={{ transform: 'rotate(180deg)' }} /> {tr.nextQuestion}</>
                      : <>{tr.nextQuestion} <FontAwesomeIcon icon={faChevronRight} /></>)
                    : (ar ? <><FontAwesomeIcon icon={faBullseye} /> عرض النتائج</> : <><FontAwesomeIcon icon={faBullseye} /> {tr.seeResults}</>)}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
