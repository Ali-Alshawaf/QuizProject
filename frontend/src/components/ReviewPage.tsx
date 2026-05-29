import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLang } from '../context/LangContext';
import { useT } from '../i18n/translations';
import type { AttemptResult } from '../types';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import {
  faCheck, faXmark, faLightbulb, faArrowLeft, faRotate, faFire,
} from '@fortawesome/free-solid-svg-icons';
import { WrongAnswersRunner } from './WrongAnswersRunner';
import { WeakTopicsAnalysis } from './WeakTopicsAnalysis';
import { isOptionCorrect } from '../utils/answers';

export function ReviewPage({ result, quizTitle, onRetake, showAnswers = true }:
  { result: AttemptResult; quizTitle: string; onRetake: () => void; showAnswers?: boolean }) {
  const navigate = useNavigate();
  const { lang, isRtl } = useLang();
  const tr = useT(lang);
  const { score, correct, total, review } = result;
  const [wrongAnswersMode, setWrongAnswersMode] = useState(false);

  const grade   = score >= 90 ? 'A' : score >= 80 ? 'B' : score >= 70 ? 'C' : score >= 60 ? 'D' : 'F';
  const skipped = review.filter(r => r.selectedAnswer === null).length;
  const wrong   = total - correct - skipped;

  const scoreStyle =
    score >= 70
      ? { color: 'var(--sky-700)',   bg: 'var(--sky-100)',   border: 'var(--sky-300)',   glow: 'rgba(91,180,245,.18)' }
      : score >= 50
      ? { color: 'var(--amber-700)', bg: 'var(--amber-50)',  border: 'var(--amber-200)', glow: 'rgba(245,158,11,.15)' }
      : { color: 'var(--blush-600)', bg: 'var(--blush-100)', border: 'var(--blush-300)', glow: 'rgba(240,124,160,.18)' };

  const wrongItems = review.filter(r => !r.isCorrect);

  /* ── Wrong answers mode ── */
  if (wrongAnswersMode) {
    if (wrongItems.length === 0) {
      return (
        <div className="page" dir={isRtl ? 'rtl' : 'ltr'}>
          <div style={{ maxWidth: 560, margin: '4rem auto', textAlign: 'center' }}>
            <p style={{ fontSize: '1.1rem', color: 'var(--text-muted)', marginBottom: '1.5rem' }}>
              {tr.noWrongAnswers}
            </p>
            <button className="btn btn-primary" onClick={() => setWrongAnswersMode(false)}>
              {tr.backToResults}
            </button>
          </div>
        </div>
      );
    }
    return (
      <WrongAnswersRunner
        wrongQuestions={wrongItems}
        quizTitle={quizTitle}
        onBack={() => setWrongAnswersMode(false)}
      />
    );
  }

  return (
    <div className="page" dir={isRtl ? 'rtl' : 'ltr'}>
      <div style={{ maxWidth: 680, margin: '0 auto' }}>

        {/* ── Score hero card ── */}
        <div style={{
          background: 'linear-gradient(135deg, var(--violet-50) 0%, var(--sky-50) 100%)',
          border: '1.5px solid var(--border)',
          borderRadius: 'var(--radius-lg)',
          padding: 'clamp(1.5rem, 5vw, 2.5rem) clamp(1rem, 4vw, 2rem)',
          textAlign: 'center',
          marginBottom: '1.5rem',
          boxShadow: `var(--shadow), 0 0 0 4px ${scoreStyle.glow}`,
          position: 'relative',
          overflow: 'hidden',
        }}>
          {/* Decorative blobs */}
          <div style={{
            position: 'absolute', top: -40, right: -40, width: 180, height: 180,
            borderRadius: '50%', pointerEvents: 'none',
            background: 'radial-gradient(circle, var(--primary-subtle) 0%, transparent 70%)',
          }} />
          <div style={{
            position: 'absolute', bottom: -30, left: -30, width: 140, height: 140,
            borderRadius: '50%', pointerEvents: 'none',
            background: 'radial-gradient(circle, var(--blush-100, rgba(255,179,198,.25)) 0%, transparent 70%)',
          }} />

          {/* Quiz title */}
          <p style={{ fontSize: '.78rem', fontWeight: 600, color: 'var(--muted)',
            letterSpacing: '.08em', textTransform: 'uppercase', marginBottom: '.75rem' }}>
            {quizTitle}
          </p>

          {/* Grade ring */}
          <div style={{
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            width: 90, height: 90, borderRadius: '50%',
            background: scoreStyle.bg, border: `3px solid ${scoreStyle.border}`,
            fontSize: '2.4rem', fontWeight: 800, color: scoreStyle.color,
            marginBottom: '1rem', boxShadow: `0 4px 16px ${scoreStyle.glow}`,
          }}>
            {grade}
          </div>

          {/* Score percent */}
          <div style={{ fontSize: '2rem', fontWeight: 800, color: scoreStyle.color, lineHeight: 1, marginBottom: '.3rem' }}>
            {score.toFixed(1)}%
          </div>
          <p style={{ color: 'var(--muted2)', fontSize: '.9rem', marginBottom: '1.5rem' }}>
            {lang === 'ar' ? `${correct} من ${total} إجابة صحيحة` : `${correct} of ${total} correct`}
          </p>

          {/* ── Stats row: correct / wrong / skipped ── */}
          <div style={{
            display: 'flex', justifyContent: 'center', gap: '.75rem',
            flexWrap: 'wrap', marginBottom: '1.5rem',
          }}>
            {/* Correct */}
            <div style={{
              display: 'flex', flexDirection: 'column', alignItems: 'center',
              background: 'var(--sky-50)', border: '1.5px solid var(--sky-300)',
              borderRadius: 12, padding: '.6rem 1.1rem', minWidth: 80,
            }}>
              <span style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--sky-700)', lineHeight: 1 }}>
                {correct}
              </span>
              <span style={{ fontSize: '.68rem', fontWeight: 600, color: 'var(--sky-600)',
                marginTop: '.2rem', letterSpacing: '.04em',
                display: 'flex', alignItems: 'center', gap: '.25rem' }}>
                <FontAwesomeIcon icon={faCheck} />
                {lang === 'ar' ? 'صحيح' : 'Correct'}
              </span>
            </div>

            {/* Wrong */}
            <div style={{
              display: 'flex', flexDirection: 'column', alignItems: 'center',
              background: 'var(--blush-50, rgba(255,179,198,.18))', border: '1.5px solid var(--blush-300)',
              borderRadius: 12, padding: '.6rem 1.1rem', minWidth: 80,
            }}>
              <span style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--blush-600)', lineHeight: 1 }}>
                {wrong}
              </span>
              <span style={{ fontSize: '.68rem', fontWeight: 600, color: 'var(--blush-500)',
                marginTop: '.2rem', letterSpacing: '.04em',
                display: 'flex', alignItems: 'center', gap: '.25rem' }}>
                <FontAwesomeIcon icon={faXmark} />
                {lang === 'ar' ? 'خطأ' : 'Wrong'}
              </span>
            </div>

            {/* Skipped */}
            <div style={{
              display: 'flex', flexDirection: 'column', alignItems: 'center',
              background: 'var(--primary-subtle)', border: '1.5px solid var(--border2)',
              borderRadius: 12, padding: '.6rem 1.1rem', minWidth: 80,
            }}>
              <span style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--muted)', lineHeight: 1 }}>
                {skipped}
              </span>
              <span style={{ fontSize: '.68rem', fontWeight: 600, color: 'var(--muted2)',
                marginTop: '.2rem', letterSpacing: '.04em' }}>
                {lang === 'ar' ? '— تخطى' : '— Skipped'}
              </span>
            </div>
          </div>

          {/* Progress bar */}
          <div style={{
            height: 6, borderRadius: 99, background: 'var(--border)',
            maxWidth: 320, margin: '0 auto 1.75rem', overflow: 'hidden',
          }}>
            <div style={{
              height: '100%', borderRadius: 99, width: `${score}%`,
              background: score >= 70
                ? 'linear-gradient(90deg, var(--sky-400), var(--violet-500))'
                : score >= 50
                ? 'linear-gradient(90deg, var(--amber-400), var(--amber-500))'
                : 'linear-gradient(90deg, var(--blush-400), var(--blush-600))',
              transition: 'width .8s ease',
            }} />
          </div>

          {/* Actions */}
          <div style={{ display: 'flex', gap: '.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
            <button className="btn btn-primary" onClick={() => navigate('/quizzes')}
              style={{ display: 'flex', alignItems: 'center', gap: '.4rem' }}>
              <FontAwesomeIcon icon={faArrowLeft} /> {tr.backDashboard}
            </button>
            <button className="btn btn-ghost" onClick={onRetake}
              style={{ display: 'flex', alignItems: 'center', gap: '.4rem' }}>
              <FontAwesomeIcon icon={faRotate} /> {tr.retake}
            </button>
            {wrongItems.length > 0 && (
              <button
                onClick={() => setWrongAnswersMode(true)}
                style={{
                  display: 'flex', alignItems: 'center', gap: '.4rem',
                  background: 'linear-gradient(135deg, var(--rose-500), var(--violet-600))',
                  color: 'white', border: 'none', borderRadius: 10,
                  padding: '.55rem 1.1rem', fontSize: '.85rem', fontWeight: 700,
                  cursor: 'pointer', fontFamily: 'var(--font)',
                  boxShadow: '0 4px 12px rgba(244,63,94,.28)',
                }}
              >
                <FontAwesomeIcon icon={faFire} />
                {tr.retryIncorrect}
                <span style={{
                  background: 'rgba(255,255,255,.25)', borderRadius: 99,
                  padding: '.1rem .45rem', fontSize: '.72rem', fontWeight: 800,
                }}>
                  {wrongItems.length}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* ── Weak Topics Analysis ── */}
        <WeakTopicsAnalysis attemptId={result.attemptId} wrongCount={wrongItems.length} />

        {/* ── Section title ── */}
        <p style={{
          fontSize: '.72rem', fontWeight: 700, letterSpacing: '.1em',
          textTransform: 'uppercase', color: 'var(--muted2)', marginBottom: '1rem',
        }}>
          {lang === 'ar' ? 'مراجعة الإجابات' : 'Answer Review'} · {total} {lang === 'ar' ? 'سؤال' : 'questions'}
        </p>

        {/* ── Question review cards ── */}
        {review.map((item, i) => {
          const isSkipped  = item.selectedAnswer === null;
          const isCorrect2 = !isSkipped && item.isCorrect;
          const isWrong    = !isSkipped && !item.isCorrect;

          const cardBorder = isCorrect2 ? 'var(--sky-400)' : isWrong ? 'var(--blush-400)' : 'var(--border2)';
          const cardBg     = isCorrect2
            ? 'color-mix(in srgb, var(--sky-300) 8%, transparent)'
            : isWrong
            ? 'color-mix(in srgb, var(--blush-300) 8%, transparent)'
            : 'var(--bg-surface)';

          return (
            <div key={item.questionId} style={{
              background: cardBg, border: `1.5px solid ${cardBorder}`,
              borderRadius: 'var(--radius)', padding: '1.25rem', marginBottom: '.85rem',
              backdropFilter: 'blur(10px)', boxShadow: 'var(--shadow-sm)',
            }}>
              {/* Header */}
              <div style={{ display: 'flex', justifyContent: 'space-between',
                alignItems: 'center', marginBottom: '.75rem', flexWrap: 'wrap', gap: '.5rem' }}>
                <span style={{ fontSize: '.72rem', fontWeight: 700, color: 'var(--muted)', letterSpacing: '.05em' }}>
                  Q{i + 1}
                </span>
                <span className={isSkipped ? 'badge badge-muted' : isCorrect2 ? 'badge badge-green' : 'badge badge-danger'}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '.3rem' }}>
                  {isSkipped
                    ? (lang === 'ar' ? '— تخطى' : '— Skipped')
                    : isCorrect2
                    ? <><FontAwesomeIcon icon={faCheck} /> {tr.correctLabel}</>
                    : <><FontAwesomeIcon icon={faXmark} /> {tr.wrongLabel}</>}
                </span>
              </div>

              {/* Question text */}
              <p style={{ fontWeight: 600, fontSize: '.9rem', lineHeight: 1.6, color: 'var(--text)', marginBottom: '1rem' }}>
                {item.questionText}
              </p>

              {/* Options */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '.35rem' }}>
                {item.options.map(opt => {
                  const isRight  = isOptionCorrect(opt, item.correctAnswer);
                  const isChosen = opt === item.selectedAnswer;

                  let bg      = 'var(--bg-surface)';
                  let border2 = 'var(--border)';
                  let color   = 'var(--muted)';
                  let labelText = '';
                  let labelIcon: IconDefinition | null = null;

                  if (showAnswers && isRight)              { bg = 'var(--sky-50)';   border2 = 'var(--sky-400)';   color = 'var(--sky-800)';   labelText = tr.correctLabel; labelIcon = faCheck; }
                  if (isChosen && (!showAnswers || !isRight)) { bg = 'var(--blush-50, rgba(255,179,198,.18))'; border2 = 'var(--blush-400)'; color = 'var(--blush-600)'; labelText = tr.yourAnswer; labelIcon = faXmark; }
                  if (showAnswers && isChosen && isRight)  { bg = 'var(--sky-100)';  border2 = 'var(--sky-500)';   color = 'var(--sky-800)';   labelText = tr.correctLabel; labelIcon = faCheck; }
                  if (!showAnswers && isChosen && isRight) { bg = 'var(--sky-100)';  border2 = 'var(--sky-500)';   color = 'var(--sky-800)';   labelText = tr.yourAnswer;   labelIcon = faCheck; }

                  return (
                    <div key={opt} style={{
                      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                      padding: '.5rem .9rem', borderRadius: 10,
                      border: `1.5px solid ${border2}`, background: bg, color, fontSize: '.85rem',
                    }}>
                      <span style={{ fontWeight: isRight || isChosen ? 600 : 400 }}>{opt}</span>
                      {labelIcon && (
                        <span style={{ fontSize: '.7rem', fontWeight: 700, flexShrink: 0,
                          marginInlineStart: '.5rem', display: 'inline-flex', alignItems: 'center', gap: '.25rem' }}>
                          <FontAwesomeIcon icon={labelIcon} /> {labelText}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Explanation */}
              {showAnswers && item.explanation && (
                <div style={{
                  marginTop: '.9rem', padding: '.75rem 1rem',
                  background: 'var(--primary-subtle)', border: '1px solid var(--violet-300)',
                  borderRadius: 10, fontSize: '.82rem', lineHeight: 1.7, color: 'var(--text2)',
                }}>
                  <span style={{ color: 'var(--violet-600)', fontWeight: 700,
                    display: 'inline-flex', alignItems: 'center', gap: '.3rem' }}>
                    <FontAwesomeIcon icon={faLightbulb} /> {tr.explanation2}:{' '}
                  </span>
                  {item.explanation}
                </div>
              )}
            </div>
          );
        })}

        {/* ── Bottom CTA ── */}
        <div style={{ display: 'flex', gap: '.75rem', justifyContent: 'center',
          padding: '1.5rem 0 .5rem', flexWrap: 'wrap' }}>
          <button className="btn btn-primary" onClick={() => navigate('/quizzes')}
            style={{ display: 'flex', alignItems: 'center', gap: '.4rem' }}>
            <FontAwesomeIcon icon={faArrowLeft} /> {tr.backDashboard}
          </button>
          <button className="btn btn-ghost" onClick={() => window.location.reload()}
            style={{ display: 'flex', alignItems: 'center', gap: '.4rem' }}>
            <FontAwesomeIcon icon={faRotate} /> {tr.retake}
          </button>
        </div>

      </div>
    </div>
  );
}
