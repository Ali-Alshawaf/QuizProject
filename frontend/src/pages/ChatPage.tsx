import { useState, useRef, ChangeEvent, KeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLang } from '../context/LangContext';
import { useT } from '../i18n/translations';
import { quizApi, apiError } from '../services/api';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import {
  faWandMagicSparkles, faArrowUpFromBracket, faPen,
  faBolt, faFileLines, faGlobe, faBullseye,
  faFolderOpen, faImage, faFile, faXmark,
  faLightbulb, faRotate, faChevronRight,
} from '@fortawesome/free-solid-svg-icons';
import { SelectChip } from '../components/SelectChip';

type Difficulty = 'easy' | 'medium' | 'hard';
type Mode = 'ai' | 'upload' | 'manual';

function getFileIcon(name: string): IconDefinition {
  if (name.endsWith('.pdf')) return faFileLines;
  if (name.match(/\.docx?$/)) return faFileLines;
  if (name.endsWith('.txt')) return faFile;
  return faImage;
}

const FEATURE_CHIPS = [
  { icon: faBolt,      en: 'AI-powered',          ar: 'مدعوم بالذكاء الاصطناعي' },
  { icon: faFileLines, en: 'PDF · DOCX · Images', ar: 'PDF · DOCX · صور' },
  { icon: faGlobe,     en: 'Arabic & English',     ar: 'عربي وإنجليزي' },
  { icon: faBullseye,  en: 'Custom difficulty',    ar: 'مستويات متعددة' },
];

export default function ChatPage() {
  const { isAuthenticated } = useAuth();
  const { lang, isRtl }     = useLang();
  const tr                  = useT(lang);
  const navigate            = useNavigate();
  const fileInputRef        = useRef<HTMLInputElement>(null);

  const [mode, setMode]               = useState<Mode>('ai');
  const [subject, setSubject]         = useState('');
  const [questionCount, setQCount]    = useState(10);
  const [difficulty, setDiff]         = useState<Difficulty>('medium');

  const [file, setFile]               = useState<File | null>(null);
  const [extractedText, setExtractedText] = useState<string | null>(null);
  const [extracting, setExtracting]   = useState(false);
  const [dragOver, setDragOver]       = useState(false);

  const [quizName, setQuizName]       = useState('');
  const [quizDesc, setQuizDesc]       = useState('');

  const [loading, setLoading]         = useState(false);
  const [error, setError]             = useState('');

  const ar  = lang === 'ar';
  const MAX = 500;

  const isPdf = (f: File) =>
    f.name.toLowerCase().endsWith('.pdf') || f.type === 'application/pdf';

  const handleFileSelect = async (f: File | null) => {
    if (!f) return;
    setFile(f); setExtractedText(null); setError(''); setExtracting(true);
    try {
      if (isPdf(f)) { setExtracting(false); return; }
      const { extractTextFromFile } = await import('../utils/extraction');
      const { text } = await extractTextFromFile(f);
      setExtractedText(text);
    } catch {
      /* non-fatal */
    } finally { setExtracting(false); }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) =>
    handleFileSelect(e.target.files?.[0] ?? null);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault(); setDragOver(false);
    handleFileSelect(e.dataTransfer.files?.[0] ?? null);
  };

  const handleSubmit = async () => {
    setError('');
    if (mode === 'manual') {
      if (!quizName.trim()) { setError(ar ? 'يرجى إدخال اسم الاختبار' : 'Please enter a quiz name.'); return; }
      setLoading(true);
      try {
        const res = await quizApi.createEmpty({ title: quizName.trim(), description: quizDesc.trim() || undefined });
        navigate(`/quiz/edit/${res.id}`);
      } catch (err) { setError(apiError(err, lang)); }
      finally { setLoading(false); }
      return;
    }
    if (mode === 'upload' && !file) { setError(ar ? 'يرجى رفع ملف' : 'Please upload a file.'); return; }
    if (mode === 'ai' && !subject.trim()) { setError(ar ? 'أضف موضوعاً' : 'Add a subject.'); return; }

    setLoading(true);
    try {
      let res: { id: number; questionCount: number };
      if (mode === 'upload' && file) {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('title', file.name.replace(/\.[^/.]+$/, ''));
        fd.append('isPublic', 'false');
        res = await quizApi.generateFromFile(fd);
      } else {
        res = await quizApi.generateFromText({
          subject: subject.trim(), title: subject.trim(),
          questionCount, difficulty, isPublic: false,
        });
      }
      navigate(`/quiz/edit/${res.id}`);
    } catch (err) { setError(apiError(err, lang)); }
    finally { setLoading(false); }
  };

  const handleKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) handleSubmit();
  };

  const canSubmit = mode === 'ai'
    ? subject.trim().length > 0
    : mode === 'upload'
    ? !!file && !extracting
    : quizName.trim().length > 0;

  /* ── Loading state ── */
  if (loading) {
    return (
      <div className="chat-wrap">
        <div style={{ width: '100%', maxWidth: 480 }}>
          <div className="chat-card" style={{ padding: '3rem 2rem', textAlign: 'center' }}>
            <div className="gen-dots" style={{ marginBottom: '1.5rem' }}>
              <span /><span /><span />
            </div>
            <p style={{ fontWeight: 700, fontSize: '1.05rem', color: 'var(--text)', marginBottom: '.5rem' }}>
              {tr.generating}
            </p>
            <p style={{ color: 'var(--muted)', fontSize: '.875rem', marginBottom: '1.25rem' }}>
              {tr.generatingHint}
            </p>
            <div style={{
              display: 'inline-flex', alignItems: 'center', gap: '.45rem',
              fontSize: '.8rem', color: 'var(--indigo-600)',
              background: 'var(--indigo-50)', borderRadius: 8,
              padding: '.5rem .9rem', border: '1px solid var(--indigo-100)',
            }}>
              <FontAwesomeIcon icon={faBolt} />
              {mode === 'upload'
                ? (ar ? 'جارٍ تحليل الملف…' : 'Analysing file in sections…')
                : (ar ? `إنشاء ${questionCount} سؤال` : `Generating ${questionCount} questions`)}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <style>{`
        /* ── Chat page layout ── */
        .chat-new-wrap {
          min-height: calc(100vh - 64px);
          display: flex;
          flex-direction: column;
          align-items: center;
          padding: 3.5rem 1.25rem 5rem;
        }

        /* ── Hero ── */
        .chat-hero {
          text-align: center;
          max-width: 560px;
          margin-bottom: 2.75rem;
          animation: fadeUp .4s cubic-bezier(.22,1,.36,1) both;
        }
        .chat-hero-title {
          font-weight: 800;
          font-size: clamp(1.9rem, 5vw, 2.8rem);
          letter-spacing: -.04em;
          line-height: 1.12;
          margin-bottom: .65rem;
        }
        .chat-hero-sub {
          color: var(--muted);
          font-size: clamp(.88rem, 2vw, 1rem);
          line-height: 1.65;
        }

        /* ── Method cards grid ── */
        .method-grid {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 1rem;
          width: 100%;
          max-width: 780px;
          margin-bottom: 1.25rem;
        }
        @media (max-width: 640px) {
          .method-grid { grid-template-columns: 1fr; gap: .6rem; }
        }

        .method-card {
          position: relative;
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          gap: .6rem;
          padding: 1.25rem 1.2rem 1.1rem;
          border-radius: 18px;
          border: 2px solid var(--border);
          background: var(--bg-surface);
          cursor: pointer;
          transition: border-color .2s, box-shadow .2s, transform .15s, background .2s;
          backdrop-filter: blur(10px);
          text-align: start;
          font-family: var(--font);
        }
        .method-card:hover {
          transform: translateY(-2px);
          box-shadow: 0 6px 24px rgba(100,120,230,.13);
        }
        .method-card.active {
          border-width: 2px;
          transform: translateY(-2px);
          box-shadow: 0 6px 28px rgba(99,102,241,.16);
        }
        .method-card.active-ai    { border-color: var(--indigo-400); background: rgba(238,242,255,.7); }
        .method-card.active-upload { border-color: var(--sky-400);   background: rgba(240,249,255,.7); }
        .method-card.active-manual { border-color: var(--violet-400); background: rgba(245,243,255,.7); }

        .method-card-icon {
          width: 40px; height: 40px; border-radius: 12px;
          display: flex; align-items: center; justify-content: center;
          font-size: 1rem; flex-shrink: 0;
          transition: transform .15s;
        }
        .method-card:hover .method-card-icon { transform: scale(1.08); }
        .method-card-icon-ai     { background: var(--indigo-100); color: var(--indigo-600); }
        .method-card-icon-upload { background: var(--sky-100);    color: var(--sky-600);    }
        .method-card-icon-manual { background: var(--violet-100); color: var(--violet-600); }

        .method-card-title {
          font-weight: 700; font-size: .9rem; color: var(--text); line-height: 1.25;
        }
        .method-card-desc {
          font-size: .77rem; color: var(--muted); line-height: 1.45;
        }
        .method-card-chevron {
          position: absolute; inset-inline-end: .85rem; top: 50%;
          transform: translateY(-50%);
          font-size: .65rem; color: var(--muted2);
          opacity: 0; transition: opacity .15s;
        }
        .method-card:hover .method-card-chevron,
        .method-card.active .method-card-chevron { opacity: 1; }

        /* ── Content panel ── */
        .content-panel {
          width: 100%; max-width: 780px;
          background: var(--bg-surface);
          border: 1.5px solid var(--border);
          border-radius: 20px;
          overflow: hidden;
          backdrop-filter: blur(14px);
          box-shadow: 0 4px 24px rgba(100,120,230,.08);
          animation: panelIn .2s cubic-bezier(.22,1,.36,1) both;
        }
        @keyframes panelIn {
          from { opacity: 0; transform: translateY(8px); }
          to   { opacity: 1; transform: translateY(0); }
        }

        /* AI textarea */
        .new-chat-textarea {
          width: 100%; min-height: 140px;
          padding: 1.25rem 1.35rem;
          border: none; outline: none; resize: none;
          font-family: var(--font); font-size: .925rem;
          color: var(--text); background: transparent;
          line-height: 1.65;
        }
        .new-chat-textarea::placeholder { color: var(--muted2); }

        /* Settings bar (AI mode) */
        .ai-settings-bar {
          display: flex; align-items: center; gap: .65rem;
          flex-wrap: wrap;
          padding: .75rem 1.35rem;
          border-top: 1px solid var(--slate-100);
          background: var(--slate-50);
        }
        .ai-settings-label {
          font-size: .75rem; font-weight: 600; color: var(--muted2);
          text-transform: uppercase; letter-spacing: .07em; flex-shrink: 0;
        }

        /* Upload zone */
        .upload-zone {
          padding: 1.35rem;
        }
        .upload-drop-area {
          border: 2px dashed var(--slate-300);
          border-radius: 14px;
          padding: 2.75rem 1.5rem;
          text-align: center;
          cursor: pointer;
          background: var(--slate-50);
          transition: all .15s;
        }
        .upload-drop-area:hover,
        .upload-drop-area.drag-active {
          border-color: var(--sky-400);
          background: var(--sky-50);
        }
        .upload-drop-icon {
          width: 56px; height: 56px; border-radius: 16px;
          background: var(--slate-100); color: var(--slate-400);
          display: flex; align-items: center; justify-content: center;
          font-size: 1.35rem; margin: 0 auto 1rem;
          transition: all .15s;
        }
        .upload-drop-area:hover .upload-drop-icon,
        .upload-drop-area.drag-active .upload-drop-icon {
          background: var(--sky-100); color: var(--sky-600);
        }
        .upload-file-card {
          background: rgba(240,249,255,.7);
          border: 1.5px solid var(--sky-200);
          border-radius: 14px;
          padding: 1rem 1.1rem;
          display: flex; flex-direction: column; gap: .5rem;
        }

        /* Manual form */
        .manual-form {
          padding: 1.35rem;
          display: flex; flex-direction: column; gap: .9rem;
        }

        /* Action bar */
        .content-action-bar {
          display: flex; align-items: center; justify-content: space-between;
          gap: 1rem;
          padding: .9rem 1.35rem;
          border-top: 1px solid var(--slate-100);
        }
        .char-counter {
          font-size: .72rem; font-weight: 600; color: var(--muted2);
        }
        .char-counter.warn { color: var(--warn); }

        /* Error */
        .content-error {
          margin: 0 1.35rem .75rem;
          padding: .65rem 1rem;
          border-radius: 10px;
          background: var(--rose-50); border: 1px solid var(--rose-200);
          color: var(--rose-700, var(--danger)); font-size: .83rem; font-weight: 500;
        }

        /* Feature bar */
        .feature-bar {
          display: flex; align-items: center; justify-content: center;
          flex-wrap: wrap; gap: .5rem .9rem;
          margin-top: 1.5rem;
          padding: .75rem 1.25rem;
          max-width: 780px; width: 100%;
        }
        .feature-bar-item {
          display: flex; align-items: center; gap: .35rem;
          font-size: .74rem; color: var(--muted2); font-weight: 500;
        }
        .feature-bar-sep {
          width: 3px; height: 3px; border-radius: 50%;
          background: var(--border2); flex-shrink: 0;
        }

        @media (max-width: 500px) {
          .chat-new-wrap { padding: 2rem 1rem 4rem; }
          .content-action-bar { flex-direction: column; align-items: stretch; }
          .ai-settings-bar { padding: .65rem 1rem; }
        }
      `}</style>

      <div className="chat-new-wrap" dir={isRtl ? 'rtl' : 'ltr'}>

        {/* ── Hero ── */}
        <div className="chat-hero">
          <h1 className="chat-hero-title">
            <span className="gradient-text">{tr.heroTitle}</span>
          </h1>
          <p className="chat-hero-sub">{tr.heroSub}</p>
        </div>

        {/* ── Method cards ── */}
        <div className="method-grid">
          {/* AI */}
          <button
            className={`method-card ${mode === 'ai' ? 'active active-ai' : ''}`}
            onClick={() => { setMode('ai'); setError(''); }}
          >
            <div className="method-card-icon method-card-icon-ai">
              <FontAwesomeIcon icon={faWandMagicSparkles} />
            </div>
            <div>
              <div className="method-card-title">
                {ar ? 'توليد بالذكاء الاصطناعي' : 'AI Generate'}
              </div>
              <div className="method-card-desc">
                {ar ? 'اكتب موضوعاً وسيُنشئ الذكاء الاصطناعي اختبارك' : 'Type a topic and let AI build your quiz'}
              </div>
            </div>
            <FontAwesomeIcon icon={faChevronRight} className="method-card-chevron" />
          </button>

          {/* Upload */}
          <button
            className={`method-card ${mode === 'upload' ? 'active active-upload' : ''}`}
            onClick={() => { setMode('upload'); setError(''); }}
          >
            <div className="method-card-icon method-card-icon-upload">
              <FontAwesomeIcon icon={faArrowUpFromBracket} />
            </div>
            <div>
              <div className="method-card-title">
                {ar ? 'رفع ملف' : 'Upload File'}
              </div>
              <div className="method-card-desc">
                {ar ? 'استورد من PDF أو DOCX أو TXT أو صورة' : 'Import from PDF, DOCX, TXT or image'}
              </div>
            </div>
            <FontAwesomeIcon icon={faChevronRight} className="method-card-chevron" />
          </button>

          {/* Manual */}
          <button
            className={`method-card ${mode === 'manual' ? 'active active-manual' : ''}`}
            onClick={() => { setMode('manual'); setError(''); }}
          >
            <div className="method-card-icon method-card-icon-manual">
              <FontAwesomeIcon icon={faPen} />
            </div>
            <div>
              <div className="method-card-title">
                {ar ? 'إنشاء يدوياً' : 'Create Manually'}
              </div>
              <div className="method-card-desc">
                {ar ? 'ابنِ اختبارك خطوة بخطوة بنفسك' : 'Build a quiz step by step yourself'}
              </div>
            </div>
            <FontAwesomeIcon icon={faChevronRight} className="method-card-chevron" />
          </button>
        </div>

        {/* ── Content panel ── */}
        <div className="content-panel">

          {/* AI mode */}
          {mode === 'ai' && (
            <>
              <textarea
                className="new-chat-textarea"
                placeholder={ar
                  ? 'اكتب موضوع الاختبار هنا… مثلاً: أساسيات الفيزياء، الحرب العالمية الثانية'
                  : 'Type your quiz topic… e.g. "Python basics", "World War II", "Human anatomy"'}
                value={subject}
                maxLength={MAX}
                onChange={e => setSubject(e.target.value)}
                onKeyDown={handleKey}
                dir={isRtl ? 'rtl' : 'ltr'}
              />
              {isAuthenticated && (
                <div className="ai-settings-bar">
                  <span className="ai-settings-label">
                    {ar ? 'إعدادات:' : 'Settings:'}
                  </span>
                  <SelectChip
                    label={`${tr.questionCount}:`}
                    options={[5, 10, 15, 20, 25].map(n => ({ value: n, label: String(n) }))}
                    value={questionCount}
                    onChange={v => setQCount(Number(v))}
                    isRtl={isRtl}
                  />
                  <SelectChip
                    label={`${tr.difficulty}:`}
                    options={[
                      { value: 'easy',   label: tr.easy   },
                      { value: 'medium', label: tr.medium },
                      { value: 'hard',   label: tr.hard   },
                    ]}
                    value={difficulty}
                    onChange={v => setDiff(v as Difficulty)}
                    isRtl={isRtl}
                  />
                </div>
              )}
            </>
          )}

          {/* Upload mode */}
          {mode === 'upload' && (
            <div className="upload-zone">
              <input
                ref={fileInputRef} type="file"
                accept=".pdf,.docx,.doc,.txt,.png,.jpg,.jpeg,.webp"
                style={{ display: 'none' }}
                onChange={handleFileChange}
              />
              {!file ? (
                <div
                  className={`upload-drop-area${dragOver ? ' drag-active' : ''}`}
                  onDragOver={e => { e.preventDefault(); setDragOver(true); }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <div className="upload-drop-icon">
                    <FontAwesomeIcon icon={dragOver ? faFolderOpen : faArrowUpFromBracket} />
                  </div>
                  <p style={{ fontWeight: 700, color: 'var(--text)', marginBottom: '.3rem', fontSize: '.9rem' }}>
                    {ar ? 'اسحب الملف هنا أو انقر للاختيار' : 'Drag & drop or click to browse'}
                  </p>
                  <p style={{ fontSize: '.78rem', color: 'var(--muted2)' }}>
                    PDF · DOCX · TXT · PNG · JPG · WEBP
                  </p>
                </div>
              ) : (
                <div className="upload-file-card">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '.65rem' }}>
                    <span style={{ fontSize: '1.4rem', color: 'var(--sky-600)' }}>
                      <FontAwesomeIcon icon={getFileIcon(file.name)} />
                    </span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ fontWeight: 700, color: 'var(--text)', fontSize: '.875rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {file.name}
                      </p>
                      <p style={{ fontSize: '.74rem', color: 'var(--muted2)', display: 'flex', gap: '.4rem' }}>
                        <span>{(file.size / 1024).toFixed(0)} KB</span>
                        {extracting && <span style={{ color: 'var(--muted)' }}>· {ar ? 'جارٍ الاستخراج…' : 'extracting…'}</span>}
                        {extractedText && !extracting && <span style={{ color: 'var(--emerald-600)' }}>· {ar ? 'النص جاهز ✓' : 'text ready ✓'}</span>}
                      </p>
                    </div>
                    <button
                      onClick={() => { setFile(null); setExtractedText(null); }}
                      style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted)', fontSize: '1rem', padding: '.2rem', borderRadius: 5, lineHeight: 1 }}
                    >
                      <FontAwesomeIcon icon={faXmark} />
                    </button>
                  </div>
                  {extractedText && !extracting && (
                    <p style={{ fontSize: '.77rem', color: 'var(--muted2)', background: 'var(--bg-surface)', borderRadius: 7, padding: '.45rem .7rem', whiteSpace: 'pre-wrap', overflow: 'hidden', maxHeight: 64 }}>
                      {extractedText.slice(0, 300)}{extractedText.length > 300 ? '…' : ''}
                    </p>
                  )}
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    style={{ background: 'none', border: '1.5px dashed var(--sky-300)', borderRadius: 8, padding: '.35rem', cursor: 'pointer', color: 'var(--sky-600)', fontSize: '.78rem', fontWeight: 500, fontFamily: 'var(--font)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '.35rem' }}
                  >
                    <FontAwesomeIcon icon={faRotate} />
                    {ar ? 'استبدال الملف' : 'Replace file'}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Manual mode */}
          {mode === 'manual' && (
            <div className="manual-form">
              <div className="field" style={{ marginBottom: 0 }}>
                <label className="label">{ar ? 'اسم الاختبار' : 'Quiz Name'}</label>
                <input
                  className="input" type="text"
                  placeholder={ar ? 'مثال: اختبار الفيزياء – الفصل الثالث' : 'e.g. Physics Quiz – Chapter 3'}
                  value={quizName} onChange={e => setQuizName(e.target.value)} dir={isRtl ? 'rtl' : 'ltr'}
                />
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label className="label">{ar ? 'الوصف (اختياري)' : 'Description (optional)'}</label>
                <textarea
                  className="input"
                  placeholder={ar ? 'أضف وصفاً مختصراً…' : 'Add a short description…'}
                  value={quizDesc} onChange={e => setQuizDesc(e.target.value)}
                  dir={isRtl ? 'rtl' : 'ltr'} rows={2} style={{ resize: 'none', lineHeight: 1.6 }}
                />
              </div>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '.5rem', background: 'var(--violet-50)', border: '1px solid var(--violet-100)', borderRadius: 10, padding: '.65rem .9rem', fontSize: '.8rem', color: 'var(--violet-600)' }}>
                <FontAwesomeIcon icon={faLightbulb} style={{ marginTop: '.1rem', flexShrink: 0 }} />
                <span>{ar ? 'ستُوجَّه إلى محرر الأسئلة بعد الإنشاء.' : "You'll be taken to the question editor after creation."}</span>
              </div>
            </div>
          )}

          {/* Error */}
          {error && <div className="content-error">{error}</div>}

          {/* Action bar */}
          <div className="content-action-bar">
            <button
              className="btn btn-primary"
              style={{ padding: '.58rem 1.4rem', fontSize: '.875rem', display: 'inline-flex', alignItems: 'center', gap: '.4rem' }}
              onClick={() => {
                if (!isAuthenticated) window.dispatchEvent(new CustomEvent('open-login'));
                else handleSubmit();
              }}
              disabled={loading || !canSubmit}
            >
              <FontAwesomeIcon icon={mode === 'ai' ? faWandMagicSparkles : mode === 'upload' ? faArrowUpFromBracket : faPen} />
              {mode === 'manual'
                ? (ar ? 'إنشاء الاختبار' : 'Create Quiz')
                : mode === 'upload'
                ? (ar ? 'رفع وتحليل' : 'Upload & Analyse')
                : tr.createQuiz}
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
              {mode === 'ai' && (
                <span className={`char-counter${subject.length > MAX * .8 ? ' warn' : ''}`}>
                  {subject.length}/{MAX}
                </span>
              )}
              {!isAuthenticated && (
                <span style={{ fontSize: '.78rem', color: 'var(--muted)' }}>
                  {ar ? 'يرجى تسجيل الدخول للبدء' : 'Sign in to get started'}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* ── Feature bar ── */}
        <div className="feature-bar">
          {FEATURE_CHIPS.map((chip, i) => (
            <span key={chip.en} style={{ display: 'contents' }}>
              {i > 0 && <span className="feature-bar-sep" />}
              <span className="feature-bar-item">
                <FontAwesomeIcon icon={chip.icon} style={{ fontSize: '.7rem' }} />
                {ar ? chip.ar : chip.en}
              </span>
            </span>
          ))}
        </div>

      </div>
    </>
  );
}
