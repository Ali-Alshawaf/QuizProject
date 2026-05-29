import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLang } from '../context/LangContext';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faGraduationCap, faArrowRight, faBookOpen,
  faSpellCheck, faFont, faHeadphones, faCheckCircle,
} from '@fortawesome/free-solid-svg-icons';

const SECTIONS = [
  { icon: faBookOpen,   label: 'Reading',    desc: 'Comprehension passages and detail questions', enabled: true  },
  { icon: faSpellCheck, label: 'Grammar',    desc: 'Sentence structure and language rules',       enabled: true  },
  { icon: faFont,       label: 'Vocabulary', desc: 'Word meanings, synonyms and collocations',    enabled: true  },
  { icon: faHeadphones, label: 'Listening',  desc: 'Audio-based comprehension tasks',              enabled: false },
];

export default function StepModeLandingPage() {
  const navigate    = useNavigate();
  const { isAuthenticated } = useAuth();
  const { lang, isRtl } = useLang();
  const ar = lang === 'ar';

  const handleStart = () => {
    if (!isAuthenticated) {
      window.dispatchEvent(new CustomEvent('open-login'));
      return;
    }
    navigate('/step/setup');
  };

  return (
    <div className="page" dir={isRtl ? 'rtl' : 'ltr'}>
      <style>{`
        .step-hero {
          text-align: center;
          padding: 4rem 1.5rem 2.5rem;
          max-width: 720px;
          margin: 0 auto;
        }
        .step-badge {
          display: inline-flex;
          align-items: center;
          gap: .45rem;
          background: linear-gradient(135deg, var(--indigo-500), var(--violet-600));
          color: white;
          border-radius: 99px;
          padding: .35rem 1.1rem;
          font-size: .78rem;
          font-weight: 700;
          letter-spacing: .08em;
          text-transform: uppercase;
          margin-bottom: 1.5rem;
          box-shadow: 0 4px 14px rgba(99,102,241,.35);
        }
        .step-title {
          font-size: clamp(2rem, 5vw, 3rem);
          font-weight: 900;
          color: var(--text);
          line-height: 1.15;
          margin-bottom: 1rem;
        }
        .step-title span {
          background: linear-gradient(135deg, var(--indigo-500), var(--violet-500));
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
          background-clip: text;
        }
        .step-sub {
          font-size: 1.05rem;
          color: var(--muted);
          line-height: 1.7;
          max-width: 540px;
          margin: 0 auto 2.5rem;
        }
        .step-start-btn {
          display: inline-flex;
          align-items: center;
          gap: .65rem;
          background: linear-gradient(135deg, var(--indigo-500), var(--violet-600));
          color: white;
          border: none;
          border-radius: 14px;
          padding: .9rem 2.2rem;
          font-size: 1rem;
          font-weight: 700;
          cursor: pointer;
          font-family: var(--font);
          box-shadow: 0 6px 24px rgba(99,102,241,.35);
          transition: transform .15s, box-shadow .15s;
          text-decoration: none;
        }
        .step-start-btn:hover {
          transform: translateY(-2px);
          box-shadow: 0 10px 30px rgba(99,102,241,.4);
        }
        .step-sections {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
          gap: 1rem;
          max-width: 860px;
          margin: 3rem auto 0;
          padding: 0 1.5rem 3rem;
        }
        .step-section-card {
          background: var(--surface2);
          border: 1.5px solid var(--border);
          border-radius: 16px;
          padding: 1.5rem 1.25rem;
          text-align: center;
          position: relative;
          transition: transform .15s, box-shadow .15s;
        }
        .step-section-card:not(.disabled):hover {
          transform: translateY(-3px);
          box-shadow: 0 8px 28px rgba(99,102,241,.15);
          border-color: var(--indigo-300);
        }
        .step-section-card.disabled {
          opacity: .55;
        }
        .step-section-icon {
          width: 52px;
          height: 52px;
          border-radius: 14px;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 1.2rem;
          margin: 0 auto .9rem;
          background: linear-gradient(135deg, var(--indigo-100, #e0e7ff), var(--violet-100, #ede9fe));
          color: var(--indigo-600, #4f46e5);
        }
        [data-theme="dark"] .step-section-icon {
          background: rgba(99,102,241,.18);
          color: var(--indigo-400, #818cf8);
        }
        .step-section-label {
          font-weight: 700;
          font-size: .95rem;
          color: var(--text);
          margin-bottom: .3rem;
        }
        .step-section-desc {
          font-size: .78rem;
          color: var(--muted);
          line-height: 1.5;
        }
        .step-coming-soon {
          display: inline-block;
          background: var(--amber-100, #fef3c7);
          color: var(--amber-700, #b45309);
          border: 1px solid var(--amber-200, #fde68a);
          border-radius: 99px;
          font-size: .68rem;
          font-weight: 700;
          padding: .15rem .6rem;
          margin-top: .6rem;
          text-transform: uppercase;
          letter-spacing: .06em;
        }
        [data-theme="dark"] .step-coming-soon {
          background: rgba(251,191,36,.12);
          color: var(--amber-400, #fbbf24);
          border-color: rgba(251,191,36,.25);
        }
        .step-check {
          display: inline-block;
          background: var(--emerald-100, #d1fae5);
          color: var(--emerald-700, #047857);
          border: 1px solid var(--emerald-200, #a7f3d0);
          border-radius: 99px;
          font-size: .68rem;
          font-weight: 700;
          padding: .15rem .6rem;
          margin-top: .6rem;
        }
        [data-theme="dark"] .step-check {
          background: rgba(16,185,129,.12);
          color: #34d399;
          border-color: rgba(16,185,129,.25);
        }
      `}</style>

      <div className="step-hero">
        <div className="step-badge">
          <FontAwesomeIcon icon={faGraduationCap} />
          {ar ? 'محاكاة اختبار STEP' : 'STEP Exam Simulation'}
        </div>

        <h1 className="step-title">
          {ar ? (
            <>اختبر نفسك بـ<span>اختبار STEP</span></>
          ) : (
            <>Practice with a <span>STEP Exam</span><br />Simulation</>
          )}
        </h1>

        <p className="step-sub">
          {ar
            ? 'اختبر مهاراتك الإنجليزية في بيئة محاكاة حقيقية لاختبار STEP. تشمل أقسام القراءة والقواعد والمفردات.'
            : 'Experience a realistic STEP exam environment covering Reading, Grammar, and Vocabulary. Get instant feedback, identify weak topics, and generate targeted practice quizzes.'}
        </p>

        <button className="step-start-btn" onClick={handleStart}>
          {ar ? 'ابدأ محاكاة STEP' : 'Start STEP Simulation'}
          <FontAwesomeIcon icon={faArrowRight} />
        </button>
      </div>

      <div className="step-sections">
        {SECTIONS.map(sec => (
          <div
            key={sec.label}
            className={`step-section-card${sec.enabled ? '' : ' disabled'}`}
          >
            <div className="step-section-icon">
              <FontAwesomeIcon icon={sec.icon} />
            </div>
            <div className="step-section-label">{sec.label}</div>
            <div className="step-section-desc">{sec.desc}</div>
            {sec.enabled
              ? <div className="step-check"><FontAwesomeIcon icon={faCheckCircle} /> Available</div>
              : <div className="step-coming-soon">Coming Soon</div>
            }
          </div>
        ))}
      </div>
    </div>
  );
}
