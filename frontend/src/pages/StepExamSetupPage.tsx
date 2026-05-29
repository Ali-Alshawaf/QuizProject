import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { stepApi } from '../services/api';
import { useLang } from '../context/LangContext';
import type { StepCategory } from '../types';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faGraduationCap, faBookOpen, faSpellCheck, faFont,
  faHeadphones, faClock, faArrowRight, faSpinner,
  faCircleExclamation, faBrain, faChartBar, faRotateRight,
} from '@fortawesome/free-solid-svg-icons';

// ── STEP-specific error mapper — never shows raw status codes to users ─────────
function mapStepError(err: unknown, lang: string): string {
  const ar = lang === 'ar';

  if (axios.isAxiosError(err)) {
    // Prefer the server's own message if it's human-readable
    const serverMsg = err.response?.data?.message;
    if (serverMsg && typeof serverMsg === 'string' && serverMsg.length < 200) {
      return serverMsg;
    }

    if (!err.response) {
      return ar
        ? 'لا يمكن الوصول إلى الخادم. يرجى التحقق من اتصالك بالإنترنت.'
        : 'Cannot reach the server. Check your internet connection and try again.';
    }

    switch (err.response.status) {
      case 400:
        return ar
          ? 'الطلب غير صحيح. يرجى التحقق من الأقسام المختارة والمحاولة مجدداً.'
          : 'Invalid request. Please check your selected sections and try again.';
      case 401:
        return ar
          ? 'انتهت صلاحية جلستك. يرجى تسجيل الدخول مجدداً.'
          : 'Your session has expired. Please sign in again.';
      case 403:
        return ar
          ? 'غير مصرح بالوصول إلى هذه الخدمة.'
          : 'Access denied. Please sign in and try again.';
      case 404:
        return ar
          ? 'خدمة STEP غير متاحة حالياً. يرجى تحديث الصفحة والمحاولة مجدداً.'
          : 'STEP service is currently unavailable. Please refresh the page and try again.';
      case 405:
        return ar
          ? 'تعذّر بدء محاكاة STEP. يرجى تحديث الصفحة والمحاولة مجدداً.'
          : 'Unable to start STEP simulation. Please refresh the page and try again.';
      case 429:
        return ar
          ? 'طلبات كثيرة جداً. يرجى الانتظار لحظة والمحاولة مجدداً.'
          : 'Too many requests. Please wait a moment and try again.';
      case 500:
      case 502:
      case 503:
      case 504:
        return ar
          ? 'حدث خطأ في الخادم أثناء إنشاء الاختبار. يرجى المحاولة مجدداً.'
          : 'Something went wrong while generating your STEP quiz. Please try again.';
      default:
        return ar
          ? 'تعذّر إنشاء اختبار STEP في الوقت الحالي. يرجى المحاولة مجدداً.'
          : 'Unable to generate STEP quiz at the moment. Please try again.';
    }
  }

  if (err instanceof Error) return err.message;
  return ar
    ? 'حدث خطأ غير متوقع. يرجى المحاولة مجدداً.'
    : 'An unexpected error occurred. Please try again.';
}

// ── Static section config — never needs a backend call ────────────────────────
const STATIC_SECTIONS = [
  {
    category:    'reading'    as StepCategory,
    label:       'Reading',
    labelAr:     'القراءة',
    desc:        'Comprehension passages, main idea, and detail questions',
    descAr:      'فقرات استيعابية، الفكرة الرئيسية، وأسئلة التفاصيل',
    icon:        faBookOpen,
    color:       '#0ea5e9',
    iconBg:      'rgba(14,165,233,0.13)',
    enabled:     true,
    comingSoon:  false,
    defaultCount: 10,
  },
  {
    category:    'grammar'    as StepCategory,
    label:       'Grammar',
    labelAr:     'القواعد',
    desc:        'Sentence structure, tense, agreement, and prepositions',
    descAr:      'تراكيب الجمل، الأزمنة، التوافق، وحروف الجر',
    icon:        faSpellCheck,
    color:       '#10b981',
    iconBg:      'rgba(16,185,129,0.13)',
    enabled:     true,
    comingSoon:  false,
    defaultCount: 10,
  },
  {
    category:    'vocabulary' as StepCategory,
    label:       'Vocabulary',
    labelAr:     'المفردات',
    desc:        'Word meanings, synonyms, antonyms, and collocations',
    descAr:      'معاني الكلمات، المرادفات، المتضادات، والتلازمات',
    icon:        faFont,
    color:       '#8b5cf6',
    iconBg:      'rgba(139,92,246,0.13)',
    enabled:     true,
    comingSoon:  false,
    defaultCount: 10,
  },
  {
    category:    'listening'  as StepCategory,
    label:       'Listening',
    labelAr:     'الاستماع',
    desc:        'Audio-based comprehension tasks',
    descAr:      'مهام الفهم القائمة على الصوت',
    icon:        faHeadphones,
    color:       '#9ca3af',
    iconBg:      'rgba(156,163,175,0.13)',
    enabled:     false,
    comingSoon:  true,
    defaultCount: 10,
  },
] as const;

const MIN_Q = 5;
const MAX_Q = 30;
const STEP_Q = 5;

// ── Feature highlights shown above the form ───────────────────────────────────
const HIGHLIGHTS = [
  { icon: faBrain,     label: 'AI-Generated',    labelAr: 'مولّد بالذكاء الاصطناعي' },
  { icon: faChartBar,  label: 'Weak-Topic Analysis', labelAr: 'تحليل نقاط الضعف' },
  { icon: faRotateRight, label: 'Retry Mistakes', labelAr: 'إعادة الأخطاء' },
];

export default function StepExamSetupPage() {
  const navigate        = useNavigate();
  const { lang, isRtl } = useLang();
  const ar = lang === 'ar';

  // Initialize from static config — no API call required
  const [selected, setSelected] = useState<Record<string, boolean>>(
    Object.fromEntries(STATIC_SECTIONS.map(s => [s.category, s.enabled]))
  );
  const [counts, setCounts] = useState<Record<string, number>>(
    Object.fromEntries(STATIC_SECTIONS.map(s => [s.category, s.defaultCount]))
  );
  const [timed,        setTimed]        = useState(false);
  const [timeMins,     setTimeMins]     = useState(60);
  const [difficulty,   setDifficulty]   = useState('medium');

  const [generating,    setGenerating]    = useState(false);
  const [genError,      setGenError]      = useState('');
  const [validationErr, setValidationErr] = useState('');

  const toggleSection = (cat: string, enabled: boolean) => {
    if (!enabled) return;
    setSelected(prev => ({ ...prev, [cat]: !prev[cat] }));
    setValidationErr('');
  };

  const adjustCount = (cat: string, delta: number) => {
    setCounts(prev => ({
      ...prev,
      [cat]: Math.max(MIN_Q, Math.min(MAX_Q, (prev[cat] ?? 10) + delta)),
    }));
  };

  const handleStart = async () => {
    const activeSections = STATIC_SECTIONS
      .filter(s => s.enabled && selected[s.category])
      .map(s => ({
        category:      s.category,
        questionCount: counts[s.category] ?? s.defaultCount,
      }));

    if (activeSections.length === 0) {
      setValidationErr(
        ar ? 'يرجى اختيار قسم واحد على الأقل.' : 'Please select at least one STEP section.'
      );
      return;
    }

    setValidationErr('');
    setGenError('');
    setGenerating(true);

    try {
      const res = await stepApi.startExam({
        sections:         activeSections,
        timed,
        timeLimitSeconds: timed ? timeMins * 60 : undefined,
        difficulty,
      });
      navigate(`/step/exam/${res.id}`);
    } catch (e) {
      setGenError(mapStepError(e, lang));
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="page" dir={isRtl ? 'rtl' : 'ltr'}>
      <style>{`
        /* ── Page layout ── */
        .step-setup-wrap {
          max-width: 700px;
          margin: 0 auto;
          padding: 2.5rem 1.25rem 4rem;
        }

        /* ── Header / hero ── */
        .step-setup-hero {
          text-align: center;
          margin-bottom: 2.25rem;
        }
        .step-badge {
          display: inline-flex;
          align-items: center;
          gap: .4rem;
          background: linear-gradient(135deg,#6366f1,#7c3aed);
          color: #fff;
          border-radius: 99px;
          padding: .3rem .95rem;
          font-size: .72rem;
          font-weight: 700;
          letter-spacing: .08em;
          text-transform: uppercase;
          margin-bottom: 1rem;
          box-shadow: 0 4px 14px rgba(99,102,241,.3);
        }
        .step-setup-title {
          font-size: clamp(1.55rem,4vw,2.1rem);
          font-weight: 900;
          color: var(--text);
          line-height: 1.2;
          margin-bottom: .5rem;
        }
        .step-setup-title span {
          background: linear-gradient(135deg,#6366f1,#7c3aed);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
          background-clip: text;
        }
        .step-setup-sub {
          font-size: .88rem;
          color: var(--muted);
          line-height: 1.65;
          max-width: 480px;
          margin: 0 auto 1.25rem;
        }
        .step-highlights {
          display: flex;
          justify-content: center;
          gap: .6rem;
          flex-wrap: wrap;
          margin-bottom: .25rem;
        }
        .step-highlight-pill {
          display: inline-flex;
          align-items: center;
          gap: .35rem;
          background: var(--surface2);
          border: 1.5px solid var(--border);
          border-radius: 99px;
          padding: .3rem .8rem;
          font-size: .75rem;
          font-weight: 600;
          color: var(--muted);
        }

        /* ── Card wrapper ── */
        .step-card {
          background: var(--surface2);
          border: 1.5px solid var(--border);
          border-radius: 16px;
          padding: 1.2rem 1.25rem;
          margin-bottom: 1.1rem;
        }
        .step-card-title {
          font-size: .68rem;
          font-weight: 700;
          letter-spacing: .1em;
          text-transform: uppercase;
          color: var(--muted2, var(--muted));
          margin-bottom: .85rem;
          display: flex;
          align-items: center;
          gap: .35rem;
        }

        /* ── Section rows ── */
        .step-section-row {
          display: flex;
          align-items: center;
          gap: .8rem;
          background: var(--surface);
          border: 1.5px solid var(--border);
          border-radius: 12px;
          padding: .75rem 1rem;
          margin-bottom: .55rem;
          cursor: pointer;
          user-select: none;
          transition: border-color .15s, box-shadow .15s, background .15s;
        }
        .step-section-row:last-child { margin-bottom: 0; }
        .step-section-row.row-active {
          border-color: #818cf8;
          background: rgba(99,102,241,.04);
          box-shadow: 0 0 0 3px rgba(99,102,241,.09);
        }
        .step-section-row.row-disabled {
          opacity: .5;
          cursor: not-allowed;
        }
        .step-checkbox {
          width: 20px; height: 20px;
          border-radius: 6px;
          border: 2px solid var(--border);
          display: flex; align-items: center; justify-content: center;
          flex-shrink: 0;
          font-size: .7rem;
          transition: all .15s;
          background: var(--surface2);
          color: transparent;
        }
        .step-checkbox.cb-checked {
          background: linear-gradient(135deg,#6366f1,#7c3aed);
          border-color: transparent;
          color: #fff;
        }
        .step-section-icon-wrap {
          width: 36px; height: 36px;
          border-radius: 10px;
          flex-shrink: 0;
          display: flex; align-items: center; justify-content: center;
          font-size: .85rem;
          transition: background .15s;
        }
        .step-section-text { flex: 1; min-width: 0; }
        .step-section-name {
          font-weight: 700;
          font-size: .875rem;
          color: var(--text);
          display: flex;
          align-items: center;
          gap: .4rem;
          flex-wrap: wrap;
        }
        .step-section-desc {
          font-size: .74rem;
          color: var(--muted);
          margin-top: .15rem;
          line-height: 1.4;
        }
        .step-soon-tag {
          font-size: .62rem;
          font-weight: 700;
          background: rgba(251,191,36,.14);
          color: #b45309;
          border: 1px solid rgba(251,191,36,.3);
          border-radius: 99px;
          padding: .1rem .5rem;
          text-transform: uppercase;
          letter-spacing: .05em;
        }
        [data-theme="dark"] .step-soon-tag {
          background: rgba(251,191,36,.12);
          color: #fbbf24;
          border-color: rgba(251,191,36,.25);
        }

        /* ── Question counter ── */
        .step-counter {
          display: flex; align-items: center; gap: .4rem; flex-shrink: 0;
        }
        .step-count-btn {
          width: 26px; height: 26px;
          border-radius: 7px;
          border: 1.5px solid var(--border);
          background: var(--surface2);
          color: var(--text);
          font-size: .88rem; font-weight: 700;
          cursor: pointer;
          display: flex; align-items: center; justify-content: center;
          font-family: var(--font);
          transition: border-color .1s, color .1s;
          line-height: 1;
        }
        .step-count-btn:hover:not(:disabled) {
          border-color: #818cf8; color: #6366f1;
        }
        .step-count-btn:disabled { opacity: .3; cursor: not-allowed; }
        .step-count-val {
          font-size: .85rem; font-weight: 700;
          color: var(--text);
          min-width: 26px; text-align: center;
        }

        /* ── Toggle buttons ── */
        .step-toggle-row { display: flex; gap: .45rem; flex-wrap: wrap; }
        .step-toggle-btn {
          padding: .4rem .95rem;
          border-radius: 9px;
          border: 1.5px solid var(--border);
          background: var(--surface2);
          color: var(--muted);
          font-size: .8rem; font-weight: 600;
          cursor: pointer; font-family: var(--font);
          transition: all .15s;
        }
        .step-toggle-btn.tb-active {
          background: linear-gradient(135deg,#6366f1,#7c3aed);
          border-color: transparent; color: #fff;
        }

        /* ── Timer row ── */
        .step-timer-row {
          display: flex; align-items: center; gap: .75rem; flex-wrap: wrap;
        }
        .step-mins-input {
          width: 68px;
          padding: .38rem .6rem;
          border: 1.5px solid var(--border);
          border-radius: 8px;
          background: var(--surface);
          color: var(--text);
          font-size: .85rem;
          font-family: var(--font);
        }
        .step-mins-input:focus { outline: 2px solid rgba(99,102,241,.4); border-color: #818cf8; }

        /* ── Generate button ── */
        .step-gen-btn {
          width: 100%;
          display: flex; align-items: center; justify-content: center; gap: .55rem;
          background: linear-gradient(135deg,#6366f1,#7c3aed);
          color: #fff;
          border: none;
          border-radius: 13px;
          padding: .9rem 1.5rem;
          font-size: .98rem; font-weight: 700;
          cursor: pointer; font-family: var(--font);
          box-shadow: 0 6px 22px rgba(99,102,241,.28);
          transition: transform .15s, box-shadow .15s;
          margin-top: 1.1rem;
        }
        .step-gen-btn:hover:not(:disabled) {
          transform: translateY(-2px);
          box-shadow: 0 10px 28px rgba(99,102,241,.35);
        }
        .step-gen-btn:disabled {
          background: var(--border);
          color: var(--muted);
          box-shadow: none;
          cursor: not-allowed;
          transform: none;
        }

        /* ── Inline alerts ── */
        .step-inline-error {
          display: flex; align-items: center; gap: .45rem;
          background: rgba(239,68,68,.07);
          border: 1.5px solid rgba(239,68,68,.22);
          border-radius: 10px;
          padding: .7rem 1rem;
          font-size: .82rem;
          color: #dc2626;
          margin-bottom: .65rem;
        }
        [data-theme="dark"] .step-inline-error { color: #f87171; }
        .step-gen-hint {
          text-align: center;
          font-size: .72rem;
          color: var(--muted2, var(--muted));
          margin-top: .65rem;
        }
        .step-gen-progress {
          text-align: center;
          font-size: .82rem;
          color: var(--muted);
          margin-bottom: .4rem;
        }
      `}</style>

      <div className="step-setup-wrap">

        {/* ── Hero ── */}
        <div className="step-setup-hero">
          <div className="step-badge">
            <FontAwesomeIcon icon={faGraduationCap} />
            {ar ? 'محاكاة اختبار STEP' : 'STEP Exam Simulation'}
          </div>

          <h1 className="step-setup-title">
            {ar ? (
              <>أنشئ <span>اختبار STEP</span> مخصص</>
            ) : (
              <>Build Your <span>STEP Exam</span> Simulation</>
            )}
          </h1>

          <p className="step-setup-sub">
            {ar
              ? 'اختر الأقسام وعدد الأسئلة وخيارات الاختبار — سيقوم الذكاء الاصطناعي بإنشاء أسئلة على غرار STEP الرسمي.'
              : 'Pick your sections, question count, and options — AI generates questions modelled on the official STEP exam.'}
          </p>

          <div className="step-highlights">
            {HIGHLIGHTS.map(h => (
              <span key={h.label} className="step-highlight-pill">
                <FontAwesomeIcon icon={h.icon} style={{ fontSize: '.72rem', opacity: .7 }} />
                {ar ? h.labelAr : h.label}
              </span>
            ))}
          </div>
        </div>

        {/* ── Sections ── */}
        <div className="step-card">
          <div className="step-card-title">
            {ar ? 'أقسام الاختبار' : 'Exam Sections'}
          </div>

          {STATIC_SECTIONS.map(sec => {
            const isChecked = !sec.comingSoon && selected[sec.category];
            return (
              <div
                key={sec.category}
                className={[
                  'step-section-row',
                  isChecked         ? 'row-active'   : '',
                  sec.comingSoon    ? 'row-disabled'  : '',
                ].filter(Boolean).join(' ')}
                onClick={() => toggleSection(sec.category, sec.enabled)}
                title={sec.comingSoon ? 'Coming soon' : undefined}
              >
                {/* checkbox */}
                <div className={`step-checkbox${isChecked ? ' cb-checked' : ''}`}>
                  {isChecked && '✓'}
                </div>

                {/* icon */}
                <div
                  className="step-section-icon-wrap"
                  style={{
                    background: sec.comingSoon ? 'rgba(156,163,175,0.13)' : sec.iconBg,
                    color: sec.comingSoon ? '#9ca3af' : sec.color,
                  }}
                >
                  <FontAwesomeIcon icon={sec.icon} />
                </div>

                {/* text */}
                <div className="step-section-text">
                  <div className="step-section-name">
                    {ar ? sec.labelAr : sec.label}
                    {sec.comingSoon && (
                      <span className="step-soon-tag">Coming Soon</span>
                    )}
                  </div>
                  <div className="step-section-desc">
                    {ar ? sec.descAr : sec.desc}
                  </div>
                </div>

                {/* question count stepper (enabled sections only) */}
                {!sec.comingSoon && (
                  <div
                    className="step-counter"
                    onClick={e => e.stopPropagation()}
                  >
                    <button
                      className="step-count-btn"
                      disabled={(counts[sec.category] ?? 10) <= MIN_Q}
                      onClick={() => adjustCount(sec.category, -STEP_Q)}
                    >−</button>
                    <span className="step-count-val">
                      {counts[sec.category] ?? sec.defaultCount}
                    </span>
                    <button
                      className="step-count-btn"
                      disabled={(counts[sec.category] ?? 10) >= MAX_Q}
                      onClick={() => adjustCount(sec.category, +STEP_Q)}
                    >+</button>
                  </div>
                )}
              </div>
            );
          })}

          {validationErr && (
            <div className="step-inline-error" style={{ marginTop: '.65rem', marginBottom: 0 }}>
              <FontAwesomeIcon icon={faCircleExclamation} />
              {validationErr}
            </div>
          )}
        </div>

        {/* ── Difficulty ── */}
        <div className="step-card">
          <div className="step-card-title">{ar ? 'مستوى الصعوبة' : 'Difficulty'}</div>
          <div className="step-toggle-row">
            {(['easy', 'medium', 'hard'] as const).map(d => (
              <button
                key={d}
                className={`step-toggle-btn${difficulty === d ? ' tb-active' : ''}`}
                onClick={() => setDifficulty(d)}
              >
                {d === 'easy'   ? (ar ? 'سهل'    : 'Easy')
                : d === 'medium' ? (ar ? 'متوسط'  : 'Medium')
                :                  (ar ? 'صعب'    : 'Hard')}
              </button>
            ))}
          </div>
        </div>

        {/* ── Timer ── */}
        <div className="step-card">
          <div className="step-card-title">
            <FontAwesomeIcon icon={faClock} />
            {ar ? 'الوقت' : 'Timer'}
          </div>
          <div className="step-timer-row">
            <div className="step-toggle-row">
              <button
                className={`step-toggle-btn${!timed ? ' tb-active' : ''}`}
                onClick={() => setTimed(false)}
              >{ar ? 'بدون مؤقت' : 'No Timer'}</button>
              <button
                className={`step-toggle-btn${timed ? ' tb-active' : ''}`}
                onClick={() => setTimed(true)}
              >{ar ? 'مع مؤقت' : 'Timed'}</button>
            </div>

            {timed && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '.4rem' }}>
                <input
                  type="number"
                  className="step-mins-input"
                  value={timeMins}
                  min={10} max={180}
                  onChange={e =>
                    setTimeMins(Math.max(10, Math.min(180, Number(e.target.value))))
                  }
                />
                <span style={{ fontSize: '.82rem', color: 'var(--muted)' }}>
                  {ar ? 'دقيقة' : 'min'}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* ── Generation button + states ── */}
        {genError && (
          <div className="step-inline-error">
            <FontAwesomeIcon icon={faCircleExclamation} />
            {genError}
          </div>
        )}

        {generating && (
          <p className="step-gen-progress">
            <FontAwesomeIcon icon={faSpinner} spin style={{ marginRight: '.4rem' }} />
            {ar
              ? 'جارٍ إنشاء الاختبار بالذكاء الاصطناعي… قد يستغرق هذا دقيقة.'
              : 'Generating your STEP exam with AI… this may take a minute.'}
          </p>
        )}

        <button
          className="step-gen-btn"
          disabled={generating}
          onClick={handleStart}
        >
          {generating ? (
            <>{ar ? 'جارٍ الإنشاء…' : 'Generating…'}</>
          ) : (
            <>{ar ? 'ابدأ محاكاة STEP' : 'Start STEP Simulation'} <FontAwesomeIcon icon={faArrowRight} /></>
          )}
        </button>

        <p className="step-gen-hint">
          {ar
            ? 'تُنشأ الأسئلة بالذكاء الاصطناعي وفق إرشادات اختبار STEP الرسمي'
            : 'Questions are AI-generated based on official STEP exam guidelines'}
        </p>
      </div>
    </div>
  );
}
