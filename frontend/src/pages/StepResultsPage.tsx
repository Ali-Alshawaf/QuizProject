import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { attemptApi } from '../services/api';
import { WeakTopicsAnalysis } from '../components/WeakTopicsAnalysis';
import { ReviewPage } from '../components/ReviewPage';
import { useLang } from '../context/LangContext';
import type { AttemptResult, AnswerReview } from '../types';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faGraduationCap, faCheckCircle, faXmarkCircle,
  faForwardStep, faTrophy, faClock, faRotateRight,
  faBookOpen, faSpellCheck, faFont,
} from '@fortawesome/free-solid-svg-icons';

const SECTION_META: Record<string, { label: string; icon: any; color: string }> = {
  reading:    { label: 'Reading',    icon: faBookOpen,   color: 'var(--sky-500, #0ea5e9)' },
  grammar:    { label: 'Grammar',    icon: faSpellCheck, color: 'var(--emerald-500, #10b981)' },
  vocabulary: { label: 'Vocabulary', icon: faFont,       color: 'var(--violet-500, #8b5cf6)' },
};

function scoreColor(pct: number) {
  if (pct >= 80) return { bg: 'rgba(16,185,129,.1)', border: 'rgba(16,185,129,.3)', text: 'var(--emerald-600, #059669)' };
  if (pct >= 50) return { bg: 'rgba(245,158,11,.1)', border: 'rgba(245,158,11,.3)', text: 'var(--amber-600, #d97706)' };
  return           { bg: 'rgba(239,68,68,.1)',  border: 'rgba(239,68,68,.3)',  text: 'var(--rose-600, #dc2626)' };
}

function fmt(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}m ${s}s`;
}

interface SectionStat {
  total: number;
  correct: number;
  wrong: number;
  skipped: number;
}

function buildSectionStats(review: AnswerReview[]): Record<string, SectionStat> {
  const stats: Record<string, SectionStat> = {};
  for (const r of review) {
    const cat = r.stepCategory?.toLowerCase() ?? 'other';
    if (!stats[cat]) stats[cat] = { total: 0, correct: 0, wrong: 0, skipped: 0 };
    stats[cat].total++;
    if (r.isCorrect)              stats[cat].correct++;
    else if (r.selectedAnswer)    stats[cat].wrong++;
    else                          stats[cat].skipped++;
  }
  return stats;
}

export default function StepResultsPage() {
  const { attemptId }    = useParams<{ attemptId: string }>();
  const location         = useLocation();
  const navigate         = useNavigate();
  const { lang, isRtl }  = useLang();
  const ar = lang === 'ar';

  const stateResult = (location.state as { result?: AttemptResult })?.result;

  const [result,       setResult]       = useState<AttemptResult | null>(stateResult ?? null);
  const [loading,      setLoading]      = useState(!stateResult);
  const [error,        setError]        = useState('');
  const [showReview,   setShowReview]   = useState(false);
  const [retrying,     setRetrying]     = useState(false);
  const [retryError,   setRetryError]   = useState('');
  const [timeTaken,    setTimeTaken]    = useState<number | null>(null);

  useEffect(() => {
    if (result || !attemptId) return;
    const id = Number(attemptId);
    attemptApi.getForQuiz(id)
      .catch(() => null);
  }, [attemptId]);

  useEffect(() => {
    if (!attemptId || result) return;
    setLoading(true);
    // We don't have a direct getAttempt endpoint, rely on state;
    // if state is missing (e.g. direct URL navigation), redirect to Step landing
    setError(ar
      ? 'لا يمكن تحميل نتائج الاختبار مباشرةً. يرجى بدء جلسة جديدة.'
      : 'Results cannot be loaded directly. Please start a new STEP session.');
    setLoading(false);
  }, []);

  if (loading) return <div className="page-center"><div className="spinner" /></div>;

  if (error || !result) return (
    <div className="page page-center">
      <div style={{ textAlign: 'center', maxWidth: 420, padding: '2rem 1.5rem' }}>
        <div className="alert alert-error" style={{ marginBottom: '1.25rem' }}>
          {error || (ar ? 'لا توجد نتائج.' : 'No results found.')}
        </div>
        <button className="btn btn-primary" onClick={() => navigate('/step')}>
          {ar ? 'ابدأ اختباراً جديداً' : 'Start New STEP Exam'}
        </button>
      </div>
    </div>
  );

  const sectionStats = buildSectionStats(result.review);
  const stepSections = Object.entries(sectionStats).filter(([cat]) => cat !== 'other');
  const scorePct     = Math.round(result.score);
  const sc           = scoreColor(scorePct);
  const wrongCount   = result.total - result.correct - result.review.filter(r => !r.selectedAnswer).length;

  const handleRetryWrong = async () => {
    if (!result) return;
    setRetrying(true);
    setRetryError('');
    try {
      const data = await attemptApi.getWrongAnswers(result.attemptId);
      if (data.wrongAnswers.length === 0) {
        setRetryError(ar ? 'لا توجد إجابات خاطئة لإعادة المحاولة!' : 'No incorrect answers to retry!');
        return;
      }
      const res = await attemptApi.generateWeakTopicsQuiz(result.attemptId, 15);
      window.location.href = `/step/exam/${res.quizId}`;
    } catch {
      setRetryError(ar ? 'تعذّر إنشاء اختبار الإعادة.' : 'Unable to generate retry quiz. Please try again.');
    } finally {
      setRetrying(false);
    }
  };

  if (showReview) {
    return (
      <ReviewPage
        result={result}
        quizTitle="STEP Exam Simulation"
        onRetake={() => {
          setShowReview(false);
          navigate('/step/setup');
        }}
        showAnswers={true}
      />
    );
  }

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'}>
      <style>{`
        .step-results {
          max-width: 680px;
          margin: 0 auto;
          padding: 2rem 1.5rem 4rem;
        }
        .step-results-header {
          text-align: center;
          margin-bottom: 2rem;
        }
        .step-score-circle {
          width: 110px;
          height: 110px;
          border-radius: 50%;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          margin: 0 auto 1.25rem;
          font-weight: 900;
          font-size: 2rem;
          border: 4px solid;
        }
        .step-score-sub {
          font-size: .78rem;
          font-weight: 700;
          margin-top: .1rem;
        }
        .step-stat-row {
          display: flex;
          gap: .65rem;
          justify-content: center;
          flex-wrap: wrap;
          margin-bottom: 1.75rem;
        }
        .step-stat-pill {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: .15rem;
          background: var(--surface2);
          border: 1.5px solid var(--border);
          border-radius: 12px;
          padding: .65rem .9rem;
          min-width: 72px;
        }
        .step-stat-pill-val {
          font-weight: 800;
          font-size: 1rem;
          color: var(--text);
        }
        .step-stat-pill-label {
          font-size: .68rem;
          color: var(--muted);
          text-transform: uppercase;
          letter-spacing: .06em;
          font-weight: 600;
        }
        .step-card {
          background: var(--surface2);
          border: 1.5px solid var(--border);
          border-radius: 16px;
          padding: 1.25rem;
          margin-bottom: 1.25rem;
        }
        .step-card-title {
          font-size: .7rem;
          font-weight: 700;
          letter-spacing: .1em;
          text-transform: uppercase;
          color: var(--muted2);
          margin-bottom: .85rem;
          display: flex;
          align-items: center;
          gap: .4rem;
        }
        .step-section-bar-row {
          display: flex;
          flex-direction: column;
          gap: .6rem;
        }
        .step-bar-item {
          display: flex;
          flex-direction: column;
          gap: .25rem;
        }
        .step-bar-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
        }
        .step-bar-label {
          display: flex;
          align-items: center;
          gap: .4rem;
          font-size: .85rem;
          font-weight: 600;
          color: var(--text);
        }
        .step-bar-pct {
          font-size: .82rem;
          font-weight: 700;
        }
        .step-bar-track {
          height: 8px;
          background: var(--border);
          border-radius: 99px;
          overflow: hidden;
        }
        .step-bar-fill {
          height: 100%;
          border-radius: 99px;
          transition: width .6s ease;
        }
        .step-actions {
          display: flex;
          flex-direction: column;
          gap: .65rem;
          margin-top: 1rem;
        }
        .step-action-btn {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: .55rem;
          border-radius: 12px;
          padding: .75rem 1.25rem;
          font-size: .9rem;
          font-weight: 700;
          cursor: pointer;
          font-family: var(--font);
          border: none;
          transition: all .15s;
        }
        .step-action-btn.primary {
          background: linear-gradient(135deg, var(--indigo-500), var(--violet-600));
          color: white;
          box-shadow: 0 4px 16px rgba(99,102,241,.28);
        }
        .step-action-btn.secondary {
          background: var(--surface2);
          border: 1.5px solid var(--border);
          color: var(--text);
        }
        .step-action-btn.danger {
          background: rgba(239,68,68,.08);
          border: 1.5px solid rgba(239,68,68,.25);
          color: var(--rose-600, #dc2626);
        }
        .step-action-btn:hover:not(:disabled) {
          transform: translateY(-1px);
          box-shadow: 0 6px 20px rgba(0,0,0,.12);
        }
        .step-action-btn:disabled {
          opacity: .55;
          cursor: not-allowed;
          transform: none;
        }
      `}</style>

      <div className="step-results">

        {/* ── Header ── */}
        <div className="step-results-header">
          <div style={{
            display: 'inline-flex', alignItems: 'center', gap: '.4rem',
            background: 'linear-gradient(135deg, var(--indigo-500), var(--violet-600))',
            color: 'white', borderRadius: 99, padding: '.3rem .9rem',
            fontSize: '.73rem', fontWeight: 700, letterSpacing: '.08em',
            textTransform: 'uppercase', marginBottom: '1.25rem',
          }}>
            <FontAwesomeIcon icon={faGraduationCap} />
            STEP Exam Results
          </div>

          {/* Score circle */}
          <div
            className="step-score-circle"
            style={{ background: sc.bg, borderColor: sc.border, color: sc.text }}
          >
            {scorePct}%
            <div className="step-score-sub" style={{ color: sc.text }}>
              {ar ? 'النتيجة' : 'Score'}
            </div>
          </div>

          <h2 style={{
            fontWeight: 900, fontSize: '1.3rem', color: 'var(--text)',
            marginBottom: '.35rem',
          }}>
            {scorePct >= 80
              ? (ar ? 'أداء ممتاز!' : 'Excellent Performance!')
              : scorePct >= 50
              ? (ar ? 'أداء جيد — استمر!' : 'Good Job — Keep Practicing!')
              : (ar ? 'لديك مجال للتحسن' : 'Room for Improvement')}
          </h2>
        </div>

        {/* ── Overall stats ── */}
        <div className="step-stat-row">
          <div className="step-stat-pill">
            <FontAwesomeIcon icon={faCheckCircle} style={{ color: 'var(--emerald-500)', fontSize: '.85rem' }} />
            <span className="step-stat-pill-val">{result.correct}</span>
            <span className="step-stat-pill-label">{ar ? 'صحيح' : 'Correct'}</span>
          </div>
          <div className="step-stat-pill">
            <FontAwesomeIcon icon={faXmarkCircle} style={{ color: 'var(--rose-500)', fontSize: '.85rem' }} />
            <span className="step-stat-pill-val">{wrongCount}</span>
            <span className="step-stat-pill-label">{ar ? 'خطأ' : 'Wrong'}</span>
          </div>
          <div className="step-stat-pill">
            <FontAwesomeIcon icon={faForwardStep} style={{ color: 'var(--muted)', fontSize: '.85rem' }} />
            <span className="step-stat-pill-val">
              {result.review.filter(r => !r.selectedAnswer).length}
            </span>
            <span className="step-stat-pill-label">{ar ? 'تخطى' : 'Skipped'}</span>
          </div>
          <div className="step-stat-pill">
            <FontAwesomeIcon icon={faTrophy} style={{ color: 'var(--amber-500)', fontSize: '.85rem' }} />
            <span className="step-stat-pill-val">{result.total}</span>
            <span className="step-stat-pill-label">{ar ? 'المجموع' : 'Total'}</span>
          </div>
        </div>

        {/* ── Section breakdown ── */}
        {stepSections.length > 0 && (
          <div className="step-card">
            <div className="step-card-title">
              {ar ? 'الأداء حسب القسم' : 'Section Breakdown'}
            </div>
            <div className="step-section-bar-row">
              {stepSections.map(([cat, stat]) => {
                const meta = SECTION_META[cat];
                if (!meta) return null;
                const pct = stat.total > 0 ? Math.round((stat.correct / stat.total) * 100) : 0;
                const barSc = scoreColor(pct);
                return (
                  <div key={cat} className="step-bar-item">
                    <div className="step-bar-header">
                      <div className="step-bar-label">
                        <FontAwesomeIcon icon={meta.icon} style={{ color: meta.color, fontSize: '.8rem' }} />
                        {meta.label}
                        <span style={{ color: 'var(--muted)', fontSize: '.74rem', fontWeight: 500 }}>
                          ({stat.correct}/{stat.total})
                        </span>
                      </div>
                      <span className="step-bar-pct" style={{ color: barSc.text }}>
                        {pct}%
                      </span>
                    </div>
                    <div className="step-bar-track">
                      <div
                        className="step-bar-fill"
                        style={{ width: `${pct}%`, background: meta.color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ── Weak topics analysis ── */}
        {wrongCount > 0 && (
          <div className="step-card">
            <WeakTopicsAnalysis
              attemptId={result.attemptId}
              wrongCount={wrongCount}
            />
          </div>
        )}

        {/* ── Actions ── */}
        <div className="step-actions">
          <button
            className="step-action-btn secondary"
            onClick={() => setShowReview(true)}
          >
            <FontAwesomeIcon icon={faBookOpen} />
            {ar ? 'مراجعة الإجابات' : 'Review Answers'}
          </button>

          {wrongCount > 0 && (
            <>
              {retryError && (
                <div style={{
                  fontSize: '.82rem', color: 'var(--rose-600)',
                  background: 'rgba(239,68,68,.07)',
                  border: '1.5px solid rgba(239,68,68,.2)',
                  borderRadius: 8, padding: '.6rem .9rem',
                  textAlign: 'center',
                }}>
                  {retryError}
                </div>
              )}
              <button
                className="step-action-btn danger"
                disabled={retrying}
                onClick={handleRetryWrong}
              >
                <FontAwesomeIcon icon={faRotateRight} spin={retrying} />
                {retrying
                  ? (ar ? 'جارٍ الإنشاء…' : 'Generating…')
                  : (ar ? 'إعادة الأسئلة الخاطئة' : 'Retry Incorrect Questions')}
              </button>
            </>
          )}

          <button
            className="step-action-btn primary"
            onClick={() => navigate('/step/setup')}
          >
            <FontAwesomeIcon icon={faGraduationCap} />
            {ar ? 'بدء محاكاة جديدة' : 'Start New STEP Simulation'}
          </button>
        </div>
      </div>
    </div>
  );
}
