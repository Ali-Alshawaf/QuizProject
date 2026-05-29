import { useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faChartBar, faBookOpen, faLayerGroup, faBolt,
  faSpinner, faCircleExclamation, faArrowRight,
  faTag, faExternalLinkAlt,
} from '@fortawesome/free-solid-svg-icons';
import { useLang } from '../context/LangContext';
import { attemptApi } from '../services/api';
import type { PerformanceAnalysis, WeakTopic } from '../types';

interface Props {
  attemptId: number;
  wrongCount: number;
}

export function WeakTopicsAnalysis({ attemptId, wrongCount }: Props) {
  const { lang, isRtl } = useLang();
  const ar              = lang === 'ar';

  const [analysis,    setAnalysis]    = useState<PerformanceAnalysis | null>(null);
  const [loading,     setLoading]     = useState(false);
  const [error,       setError]       = useState('');
  const [generating,  setGenerating]  = useState(false);
  const [genError,    setGenError]    = useState('');
  const [generatedId, setGeneratedId] = useState<number | null>(null);

  if (wrongCount === 0) return null;

  async function loadAnalysis() {
    if (analysis) { return; }
    setLoading(true);
    setError('');
    try {
      const data = await attemptApi.getPerformanceAnalysis(attemptId);
      setAnalysis(data);
    } catch {
      setError(
        ar
          ? 'تعذّر تحليل نقاط الضعف في الوقت الحالي.'
          : 'Unable to analyze weak topics at the moment.',
      );
    } finally {
      setLoading(false);
    }
  }

  async function generateQuiz() {
    setGenerating(true);
    setGenError('');
    setGeneratedId(null);
    try {
      const result = await attemptApi.generateWeakTopicsQuiz(attemptId, 10);
      if (!result?.quizId) throw new Error('No quiz ID returned');
      setGeneratedId(result.quizId);
      // Use hard navigation so QuizPage fully remounts for the new quiz
      window.location.href = `/quiz/${result.quizId}`;
    } catch {
      setGenError(
        ar
          ? 'تعذّر إنشاء الاختبار التدريبي. يرجى المحاولة مرة أخرى.'
          : 'Unable to generate a practice quiz. Please try again.',
      );
    } finally {
      setGenerating(false);
    }
  }

  const hasRealTopics = analysis
    ? analysis.weakTopics.some(
        t => t.topic !== analysis.quizTitle && t.topic !== 'General Practice',
      )
    : false;

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} style={{ marginBottom: '1.5rem' }}>

      {/* ── Header ── */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        gap: '.75rem', marginBottom: '.75rem', flexWrap: 'wrap',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '.5rem' }}>
          <FontAwesomeIcon icon={faChartBar}
            style={{ color: 'var(--indigo-500)', fontSize: '.9rem' }} />
          <span style={{
            fontSize: '.72rem', fontWeight: 700, letterSpacing: '.1em',
            textTransform: 'uppercase', color: 'var(--muted2)',
          }}>
            {ar ? 'تحليل الأداء' : 'Weak Topics Analysis'}
          </span>
        </div>

        {/* Only show "Analyze" button if analysis not yet loaded */}
        {!analysis && !loading && (
          <button
            onClick={loadAnalysis}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: '.35rem',
              background: 'var(--primary-subtle)', border: '1.5px solid var(--indigo-300)',
              color: 'var(--indigo-700)', borderRadius: 8, padding: '.35rem .8rem',
              fontSize: '.78rem', fontWeight: 700, cursor: 'pointer', fontFamily: 'var(--font)',
            }}
          >
            <FontAwesomeIcon icon={faChartBar} />
            {ar ? 'تحليل نقاط الضعف' : 'Analyze Weak Topics'}
          </button>
        )}
      </div>

      {/* ── Loading state ── */}
      {loading && (
        <div style={{
          padding: '.75rem 1rem', borderRadius: 10, display: 'flex',
          alignItems: 'center', gap: '.6rem', color: 'var(--muted)',
          background: 'var(--bg-surface)', border: '1.5px solid var(--border)',
          fontSize: '.84rem',
        }}>
          <FontAwesomeIcon icon={faSpinner} spin style={{ color: 'var(--indigo-500)' }} />
          {ar ? 'جارٍ التحليل…' : 'Analyzing your answers…'}
        </div>
      )}

      {/* ── Fetch error ── */}
      {error && (
        <div style={{
          padding: '.75rem 1rem', borderRadius: 10,
          background: 'rgba(239,68,68,.08)', border: '1.5px solid rgba(239,68,68,.3)',
          color: 'var(--rose-600)', fontSize: '.84rem',
          display: 'flex', alignItems: 'center', gap: '.5rem',
        }}>
          <FontAwesomeIcon icon={faCircleExclamation} />
          {error}
        </div>
      )}

      {/* ── Analysis content ── */}
      {analysis && !loading && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>

          {analysis.weakTopics.length === 0 ? (
            <div style={{
              padding: '1rem', borderRadius: 12, textAlign: 'center',
              background: 'var(--bg-surface)', border: '1.5px solid var(--border)',
              color: 'var(--muted)', fontSize: '.88rem',
            }}>
              {ar ? 'لا توجد بيانات كافية لتحليل نقاط الضعف.' : 'No weak-topic analysis data available.'}
            </div>
          ) : (
            <>
              {/* Context note for quizzes without topic metadata */}
              {!hasRealTopics && (
                <div style={{
                  padding: '.65rem 1rem', borderRadius: 10, fontSize: '.8rem',
                  background: 'rgba(99,102,241,.07)', border: '1.5px solid rgba(99,102,241,.2)',
                  color: 'var(--indigo-600)', display: 'flex', alignItems: 'flex-start', gap: '.5rem',
                }}>
                  <FontAwesomeIcon icon={faTag} style={{ marginTop: '.15rem', flexShrink: 0 }} />
                  <span>
                    {ar
                      ? 'لا تتوفر بيانات تصنيفية مفصّلة لهذه الأسئلة. يمكنك إنشاء اختبار تدريبي بالأسئلة التي أخطأت فيها مباشرةً.'
                      : 'These questions were created before topic metadata was introduced. You can still generate a focused practice quiz targeting the exact questions you got wrong.'}
                  </span>
                </div>
              )}

              {/* Topic cards */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '.75rem' }}>
                {analysis.weakTopics.map(topic => (
                  <WeakTopicCard key={topic.topic} topic={topic} ar={ar} isGenericGroup={!hasRealTopics} />
                ))}
              </div>
            </>
          )}

          {/* ── Generate quiz section ── */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '.5rem' }}>

            {/* Generation error */}
            {genError && (
              <div style={{
                padding: '.6rem .9rem', borderRadius: 8, fontSize: '.82rem',
                background: 'rgba(239,68,68,.08)', border: '1.5px solid rgba(239,68,68,.3)',
                color: 'var(--rose-600)', display: 'flex', alignItems: 'center', gap: '.4rem',
              }}>
                <FontAwesomeIcon icon={faCircleExclamation} />
                {genError}
              </div>
            )}

            {/* Fallback link if navigation somehow didn't happen */}
            {generatedId && (
              <div style={{
                padding: '.6rem .9rem', borderRadius: 8, fontSize: '.82rem',
                background: 'rgba(16,185,129,.08)', border: '1.5px solid rgba(16,185,129,.3)',
                color: 'var(--emerald-700)', display: 'flex', alignItems: 'center',
                justifyContent: 'space-between', gap: '.6rem', flexWrap: 'wrap',
              }}>
                <span>
                  {ar ? 'تم إنشاء الاختبار بنجاح.' : 'Quiz created successfully.'}
                </span>
                <button
                  onClick={() => { window.location.href = `/quiz/${generatedId}`; }}
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: '.35rem',
                    background: 'var(--emerald-600)', color: 'white',
                    border: 'none', borderRadius: 6, padding: '.3rem .75rem',
                    fontSize: '.8rem', fontWeight: 700, cursor: 'pointer', fontFamily: 'var(--font)',
                  }}
                >
                  <FontAwesomeIcon icon={faExternalLinkAlt} style={{ fontSize: '.7rem' }} />
                  {ar ? 'فتح الاختبار' : 'Open Quiz'}
                </button>
              </div>
            )}

            {/* Generate button */}
            <button
              onClick={generateQuiz}
              disabled={generating}
              style={{
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                gap: '.5rem', width: '100%',
                background: generating
                  ? 'var(--border2)'
                  : 'linear-gradient(135deg, var(--indigo-500), var(--sky-500))',
                color: generating ? 'var(--muted)' : 'white',
                border: 'none', borderRadius: 12,
                padding: '.75rem 1.5rem', fontSize: '.9rem', fontWeight: 700,
                cursor: generating ? 'not-allowed' : 'pointer',
                fontFamily: 'var(--font)',
                boxShadow: generating ? 'none' : '0 4px 16px rgba(99,102,241,.3)',
                transition: 'all .15s',
              }}
            >
              {generating
                ? (<><FontAwesomeIcon icon={faSpinner} spin />
                    {ar ? 'جارٍ إنشاء الاختبار…' : 'Generating quiz…'}</>)
                : (<><FontAwesomeIcon icon={faBolt} />
                    {ar ? 'إنشاء اختبار تدريبي' : 'Generate Practice Quiz'}
                    <FontAwesomeIcon icon={faArrowRight} style={{ fontSize: '.75rem' }} /></>)}
            </button>

            <p style={{ textAlign: 'center', fontSize: '.72rem', color: 'var(--muted2)', margin: 0 }}>
              {hasRealTopics
                ? (ar
                    ? 'يركّز على المواضيع التي أخطأت فيها — يستخدم بنك الأسئلة أولاً ثم الذكاء الاصطناعي'
                    : 'Targets your weak topics — uses existing question bank first, then AI to fill gaps.')
                : (ar
                    ? 'ينشئ اختباراً بالأسئلة التي أخطأت فيها لمزيد من التدريب'
                    : 'Creates a new quiz using the exact questions you got wrong.')}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

function WeakTopicCard({
  topic,
  ar,
  isGenericGroup,
}: {
  topic: WeakTopic;
  ar: boolean;
  isGenericGroup: boolean;
}) {
  const mistakeColor =
    topic.mistakeCount >= 3 ? 'var(--rose-600)'
    : topic.mistakeCount === 2 ? 'var(--amber-600)'
    : 'var(--muted)';

  // Extract only the leading numeric/dot portion from a section reference.
  // e.g. "2.1 Agile Manifesto Principles" → "2.1"
  //      "3.2.1"                           → "3.2.1"
  //      ""                                → ""
  function sectionNumber(ref: string): string {
    if (!ref) return '';
    const m = ref.match(/^([\d]+(?:\.[\d]+)*)/);
    return m ? m[1] : ref;
  }

  // Build the full heading label:
  //   CertName — SectionNum TopicName
  //   CertName — TopicName        (no section)
  //   SectionNum TopicName        (no cert)
  //   TopicName                   (no cert or section)
  function buildHeading(): string {
    const cert    = topic.certificationName?.trim() ?? '';
    const secNum  = sectionNumber(topic.sectionReference?.trim() ?? '');
    const topName = topic.topic?.trim() ?? '';

    const rightSide = secNum
      ? (topName ? `${secNum} ${topName}` : secNum)
      : topName;

    if (cert && rightSide) return `${cert} — ${rightSide}`;
    if (cert)              return cert;
    return rightSide || 'General Practice';
  }

  const heading  = buildHeading();
  const hasRefs  = topic.references.length > 0;
  const hasSource = topic.sourceName && !eqIgnoreCase(topic.sourceName, topic.certificationName ?? '');

  return (
    <div style={{
      background: 'var(--bg-surface)',
      border: '1.5px solid var(--border)',
      borderRadius: 12,
      padding: '1rem 1.2rem',
      backdropFilter: 'blur(10px)',
      boxShadow: 'var(--shadow-sm)',
    }}>
      {/* Header row: topic title + mistake badge */}
      <div style={{
        display: 'flex', justifyContent: 'space-between',
        alignItems: 'flex-start', gap: '.5rem',
        marginBottom: (hasSource || hasRefs) ? '.55rem' : 0,
        flexWrap: 'wrap',
      }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '.4rem', minWidth: 0 }}>
          <FontAwesomeIcon
            icon={isGenericGroup ? faBookOpen : faLayerGroup}
            style={{ color: 'var(--indigo-500)', flexShrink: 0, fontSize: '.8rem', marginTop: '.2rem' }}
          />
          <span style={{ fontWeight: 700, fontSize: '.9rem', color: 'var(--text)', lineHeight: 1.4 }}>
            {heading}
          </span>
        </div>
        <span style={{
          display: 'inline-flex', alignItems: 'center', gap: '.3rem',
          background: 'rgba(239,68,68,.1)',
          border: '1.5px solid rgba(239,68,68,.25)',
          color: mistakeColor,
          borderRadius: 99, padding: '.15rem .65rem',
          fontSize: '.75rem', fontWeight: 800, flexShrink: 0,
        }}>
          {topic.mistakeCount}{' '}
          {ar ? 'خطأ' : topic.mistakeCount === 1 ? 'mistake' : 'mistakes'}
        </span>
      </div>

      {/* Source name (smaller, muted — shown only when different from cert name) */}
      {hasSource && (
        <p style={{
          margin: '0 0 ' + (hasRefs ? '.6rem' : '0'),
          fontSize: '.73rem', color: 'var(--muted2)',
          display: 'flex', alignItems: 'center', gap: '.3rem',
        }}>
          <FontAwesomeIcon icon={faBookOpen} style={{ fontSize: '.65rem' }} />
          {topic.sourceName}
        </p>
      )}

      {/* References */}
      {hasRefs && (
        <div>
          <p style={{
            fontSize: '.7rem', fontWeight: 700, letterSpacing: '.06em',
            color: 'var(--muted2)', textTransform: 'uppercase', marginBottom: '.35rem',
          }}>
            {ar ? 'المراجع' : 'References'}
          </p>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0,
            display: 'flex', flexDirection: 'column', gap: '.25rem' }}>
            {topic.references.map((ref, i) => (
              <li key={i} style={{
                fontSize: '.8rem', color: 'var(--text2)', lineHeight: 1.5,
                display: 'flex', alignItems: 'flex-start', gap: '.4rem',
              }}>
                <span style={{ color: 'var(--indigo-400)', flexShrink: 0, marginTop: '.15rem' }}>—</span>
                {ref}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}


function eqIgnoreCase(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase();
}
