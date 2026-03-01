import { useNavigate } from 'react-router-dom';
import { useLang } from '../context/LangContext';
import { useT } from '../i18n/translations';
import type { AttemptResult } from '../types';

export function ReviewPage({ result, quizTitle }: { result: AttemptResult; quizTitle: string }) {
  const navigate = useNavigate();
  const { lang, isRtl } = useLang();
  const tr = useT(lang);
  const { score, correct, total, review } = result;
  const scoreColor = score >= 70 ? 'var(--green-600)' : score >= 50 ? 'var(--warn)' : 'var(--danger)';
  const grade = score >= 90 ? 'A' : score >= 80 ? 'B' : score >= 70 ? 'C' : score >= 60 ? 'D' : 'F';

  return (
    <div style={{ maxWidth: 720, margin: '0 auto', padding: '2rem 1.5rem' }} dir={isRtl ? 'rtl' : 'ltr'}>
      {/* Score card */}
      <div className="card" style={{ textAlign: 'center', marginBottom: '2rem', padding: '2.5rem',
        background: 'linear-gradient(135deg, var(--green-50), #fff)' }}>
        <h2 style={{ fontWeight: 800, color: 'var(--text)', marginBottom: '1.5rem', fontSize: '1.25rem' }}>
          {quizTitle} — {tr.results}
        </h2>
        <div style={{ fontSize: '5rem', fontWeight: 800, color: scoreColor, lineHeight: 1, marginBottom: '.5rem' }}>
          {grade}
        </div>
        <div style={{ fontSize: '1.75rem', fontWeight: 700, color: scoreColor, marginBottom: '.5rem' }}>
          {score.toFixed(1)}%
        </div>
        <p style={{ color: 'var(--muted)', fontSize: '.9rem', marginBottom: '1.75rem' }}>
          {correct} / {total}
        </p>
        <div style={{ display: 'flex', gap: '.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
          <button className="btn btn-primary" onClick={() => navigate('/quizzes')}>
            {tr.backDashboard}
          </button>
          <button className="btn btn-ghost" onClick={() => window.location.reload()}>
            {tr.retake}
          </button>
        </div>
      </div>

      {review.map((item, i) => {
        const skipped = item.selectedAnswer === null;
        const border  = skipped ? 'var(--border)' : item.isCorrect ? 'var(--green-400)' : 'var(--danger)';
        return (
          <div key={item.questionId} className="card"
            style={{ marginBottom: '1rem', borderLeft: `3px solid ${border}`, padding: '1.25rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '.6rem', flexWrap: 'wrap', gap: '.5rem' }}>
              <span style={{ color: 'var(--muted)', fontSize: '.75rem', fontWeight: 600 }}>Q{i + 1}</span>
              <span className={`badge ${skipped ? 'badge-muted' : item.isCorrect ? 'badge-green' : 'badge-danger'}`}>
                {skipped ? tr.skippedLabel : item.isCorrect ? tr.correctLabel : tr.wrongLabel}
              </span>
            </div>
            <p style={{ fontWeight: 600, marginBottom: '1rem', lineHeight: 1.55 }}>{item.questionText}</p>
            {item.options.map(opt => {
              const isRight = opt === item.correctAnswer;
              const isChosen = opt === item.selectedAnswer;
              return (
                <div key={opt} style={{
                  padding: '.45rem .9rem', borderRadius: 8, marginBottom: '.35rem', fontSize: '.87rem',
                  border: `1.5px solid ${isRight ? 'var(--green-400)' : isChosen ? 'var(--danger)' : 'var(--border)'}`,
                  background: isRight ? 'var(--green-50)' : isChosen ? '#fee2e2' : 'transparent',
                  color: isRight ? 'var(--green-700)' : isChosen ? '#991b1b' : 'var(--muted)',
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                }}>
                  <span>{opt}</span>
                  <span style={{ fontSize: '.72rem', fontWeight: 600 }}>
                    {isRight && tr.correctLabel}
                    {isChosen && !isRight && tr.yourAnswer}
                  </span>
                </div>
              );
            })}
            {item.explanation && (
              <div style={{ marginTop: '.85rem', padding: '.8rem 1rem',
                background: 'var(--green-50)', borderRadius: 8, fontSize: '.84rem',
                lineHeight: 1.65, borderLeft: '3px solid var(--green-400)' }}>
                <strong style={{ color: 'var(--green-700)' }}>💡 {tr.explanation2}: </strong>
                {item.explanation}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
