import { useState, useRef, ChangeEvent, KeyboardEvent, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import LoginModal from '../components/LoginModal';
import RegisterModal from '../components/RegisterModal';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { useLang } from '../context/LangContext';
import { useT } from '../i18n/translations';
import { quizApi } from '../services/api';

type Difficulty = 'easy' | 'medium' | 'hard';
type Mode = 'ai' | 'upload' | 'manual';

const MODE_CONFIG = {
  ai: {
    icon: '✦',
    labelEn: 'Generate with AI',
    labelAr: 'توليد بالذكاء الاصطناعي',
    descEn: 'Type a topic and let AI build your quiz',
    descAr: 'اكتب موضوعاً وسيُنشئ الذكاء الاصطناعي اختبارك',
    color: 'var(--violet-600)',
    bg: 'var(--violet-100)',
  },
  upload: {
    icon: '⬆',
    labelEn: 'Upload Question Bank',
    labelAr: 'رفع بنك الأسئلة',
    descEn: 'Import from PDF, DOCX, TXT or image',
    descAr: 'استيراد من PDF أو DOCX أو TXT أو صورة',
    color: 'var(--sky-700)',
    bg: 'var(--sky-100)',
  },
  manual: {
    icon: '✎',
    labelEn: 'Create Manually',
    labelAr: 'إنشاء يدوياً',
    descEn: 'Build a quiz step by step yourself',
    descAr: 'أنشئ اختباراً خطوة بخطوة بنفسك',
    color: 'var(--blush-600, #c03060)',
    bg: 'var(--blush-100, #ffeef2)',
  },
};

export default function ChatPage() {
  const { isAuthenticated } = useAuth();
  const { lang, isRtl }     = useLang();
  const tr                  = useT(lang);
  const navigate            = useNavigate();

  const [showLogin, setShowLogin]       = useState(false);
  const [showRegister, setShowRegister] = useState(false);
  const [mode, setMode]                 = useState<Mode>('ai');
  const [dropOpen, setDropOpen]         = useState(false);
  const fileInputRef                    = useRef<HTMLInputElement>(null);
  const dropRef                         = useRef<HTMLDivElement>(null);

  // AI mode state
  const [subject, setSubject]           = useState('');
  const [questionCount, setQCount]      = useState(10);
  const [difficulty, setDiff]           = useState<Difficulty>('medium');

  // Upload mode state
  const [file, setFile]                 = useState<File | null>(null);
  const [extractedText, setExtractedText] = useState<string | null>(null);
  const [extracting, setExtracting]     = useState(false);
  const [dragOver, setDragOver]         = useState(false);

  // Manual mode state
  const [quizName, setQuizName]         = useState('');
  const [quizDesc, setQuizDesc]         = useState('');

  const [loading, setLoading]           = useState(false);
  const [error, setError]               = useState('');

  const ar = lang === 'ar';
  const cfg = MODE_CONFIG[mode];
  const charCount = subject.length;
  const MAX = 500;

  // Close dropdown on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (dropRef.current && !dropRef.current.contains(e.target as Node)) {
        setDropOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleFileSelect = async (f: File | null) => {
    if (!f) return;
    setFile(f);
    setExtractedText(null);
    setExtracting(true);
    try {
      const { extractTextFromFile } = await import('../utils/extraction');
      const { text } = await extractTextFromFile(f);
      setExtractedText(text);
    } catch {
      try {
        const fd = new FormData();
        fd.append('file', f);
        const res = await quizApi.extractFromFile(fd);
        if (res.extractedText) setExtractedText(res.extractedText);
      } catch (inner) {
        console.error('extraction failed', inner);
      }
    } finally {
      setExtracting(false);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    handleFileSelect(e.target.files?.[0] ?? null);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    handleFileSelect(e.dataTransfer.files?.[0] ?? null);
  };

  const handleSubmit = async () => {
    setError('');

    if (mode === 'manual') {
      if (!quizName.trim()) {
        setError(ar ? 'يرجى إدخال اسم الاختبار' : 'Please enter a quiz name.');
        return;
      }
      
      // Create empty quiz and navigate to editor
      setLoading(true);
      try {
        const res = await quizApi.createEmpty({
          title: quizName.trim(),
          description: quizDesc.trim() || undefined,
        });
        navigate(`/quiz/edit/${res.id}`);
      } catch (err) {
        const msg = axios.isAxiosError(err)
          ? (err.response?.data?.message ?? `Error ${err.response?.status}`)
          : tr.errGeneral;
        setError(msg);
      } finally {
        setLoading(false);
      }
      return;
    }

    if (mode === 'upload' && !file) {
      setError(ar ? 'يرجى رفع ملف' : 'Please upload a file.');
      return;
    }
    if (mode === 'ai' && !subject.trim()) {
      setError(ar ? 'أضف موضوعاً' : 'Add a subject.');
      return;
    }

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
          subject: subject.trim(),
          title: subject.trim(),
          questionCount,
          difficulty,
          isPublic: false,
        });
      }
      navigate(`/quiz/edit/${res.id}`);
    } catch (err) {
      const msg = axios.isAxiosError(err)
        ? (err.response?.data?.message ?? `Error ${err.response?.status}`)
        : tr.errGeneral;
      setError(msg);
    } finally { setLoading(false); }
  };

  const handleKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) handleSubmit();
  };

  useEffect(() => {
    const openLogin = () => setShowLogin(true);
    const openRegister = () => setShowRegister(true);
    window.addEventListener('open-login', openLogin as any);
    window.addEventListener('open-register', openRegister as any);
    return () => {
      window.removeEventListener('open-login', openLogin as any);
      window.removeEventListener('open-register', openRegister as any);
    };
  }, []);

  const canSubmit = mode === 'ai'
    ? subject.trim().length > 0
    : mode === 'upload'
    ? !!file
    : quizName.trim().length > 0;

  // ── Loading screen ───────────────────────────────────────────────
  if (loading) {
    return (
      <div className="chat-wrap">
        <div className="chat-card" style={{ maxWidth: 480 }}>
          <div className="generating-overlay">
            <div className="gen-dots"><span /><span /><span /></div>
            <div style={{ textAlign: 'center' }}>
              <p style={{ fontWeight: 700, fontSize: '1.1rem', color: 'var(--text)', marginBottom: '.4rem' }}>
                {tr.generating}
              </p>
              <p style={{ color: 'var(--muted)', fontSize: '.875rem' }}>{tr.generatingHint}</p>
            </div>
            <div style={{
              fontSize: '.8rem', color: 'var(--muted2)', background: 'var(--surface2)',
              borderRadius: 10, padding: '.6rem 1.1rem', display: 'flex', gap: '.5rem', alignItems: 'center'
            }}>
              <span>⚡</span>
              <span>
                {mode === 'upload'
                  ? (ar ? 'جارٍ معالجة الملف وإنشاء الأسئلة…' : 'Processing file and generating questions…')
                  : (ar ? `جارٍ إنشاء ${questionCount} سؤالاً عن "${subject}"` : `Generating ${questionCount} questions about "${subject}"`)}
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ── Main render ──────────────────────────────────────────────────
  return (
    <>
      <LoginModal isOpen={showLogin} onClose={() => setShowLogin(false)} />
      <RegisterModal isOpen={showRegister} onClose={() => setShowRegister(false)} />

      <div className="chat-wrap" dir={isRtl ? 'rtl' : 'ltr'}>

        {/* Hero */}
        <div style={{ textAlign: 'center', marginBottom: '2rem', animation: 'fadeUp .5s ease both' }}>
          <h1 style={{
            fontWeight: 800, fontSize: 'clamp(1.6rem, 4vw, 2.5rem)',
            letterSpacing: '-.03em', color: 'var(--text)', marginBottom: '.6rem', lineHeight: 1.2
          }}>
            {tr.heroTitle}
          </h1>
          <p style={{ color: 'var(--muted)', fontSize: '1rem', maxWidth: 500, margin: '0 auto' }}>
            {tr.heroSub}
          </p>
        </div>

        {/* Card */}
        <div className="ai-border-wrapper" tabIndex={-1}>
          <div className="chat-card" style={{ width: '100%', maxWidth: 720 }}>

            {/* ── Mode selector bar ── */}
            <div style={{
              display: 'flex', gap: '.5rem', padding: '1rem 1.25rem .75rem',
              borderBottom: '1px solid var(--border)',
              background: 'rgba(197,212,254,0.08)',
              flexWrap: 'wrap',
            }}>
              {(Object.keys(MODE_CONFIG) as Mode[]).map(m => {
                const c = MODE_CONFIG[m];
                const active = mode === m;
                return (
                  <button
                    key={m}
                    onClick={() => { setMode(m); setError(''); }}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '.45rem',
                      padding: '.42rem .95rem',
                      borderRadius: 99,
                      border: active ? `1.5px solid ${c.color}` : '1.5px solid var(--border)',
                      background: active ? c.bg : 'rgba(255,255,255,0.6)',
                      color: active ? c.color : 'var(--muted)',
                      fontFamily: 'var(--font)',
                      fontSize: '.82rem', fontWeight: active ? 700 : 500,
                      cursor: 'pointer',
                      transition: 'all .18s',
                      backdropFilter: 'blur(8px)',
                    }}
                  >
                    <span style={{ fontSize: '.9rem' }}>{c.icon}</span>
                    {ar ? c.labelAr : c.labelEn}
                  </button>
                );
              })}
            </div>

            {/* ── Mode: AI ── */}
            {mode === 'ai' && (
              <>
                <textarea
                  className="chat-textarea"
                  placeholder={ar ? 'اكتب موضوع الاختبار هنا…' : tr.placeholder}
                  value={subject}
                  maxLength={MAX}
                  onChange={e => setSubject(e.target.value)}
                  onKeyDown={handleKey}
                  dir={isRtl ? 'rtl' : 'ltr'}
                  style={{ borderBottom: '1px solid var(--border)' }}
                />

                {/* AI options */}
                {isAuthenticated && (
                  <div className="chat-options">
                    <div className="opt-chip">
                      <label>{tr.questionCount}:</label>
                      <select value={questionCount} onChange={e => setQCount(Number(e.target.value))}>
                        {[5, 10, 15, 20, 25].map(n => <option key={n} value={n}>{n}</option>)}
                      </select>
                    </div>
                    <div className="opt-chip">
                      <label>{tr.difficulty}:</label>
                      <select value={difficulty} onChange={e => setDiff(e.target.value as Difficulty)}>
                        <option value="easy">{tr.easy}</option>
                        <option value="medium">{tr.medium}</option>
                        <option value="hard">{tr.hard}</option>
                      </select>
                    </div>
                  </div>
                )}
              </>
            )}

            {/* ── Mode: Upload ── */}
            {mode === 'upload' && (
              <div style={{ padding: '1.25rem 1.5rem' }}>
                <input
                  ref={fileInputRef} type="file"
                  accept=".pdf,.docx,.doc,.txt,.png,.jpg,.jpeg,.webp"
                  style={{ display: 'none' }}
                  onChange={handleFileChange}
                />

                {!file ? (
                  /* Drop zone */
                  <div
                    onDragOver={e => { e.preventDefault(); setDragOver(true); }}
                    onDragLeave={() => setDragOver(false)}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current?.click()}
                    style={{
                      border: `2px dashed ${dragOver ? 'var(--sky-500)' : 'var(--border2)'}`,
                      borderRadius: 'var(--radius-lg)',
                      padding: '2.5rem 1.5rem',
                      textAlign: 'center',
                      cursor: 'pointer',
                      background: dragOver ? 'rgba(194,231,254,0.25)' : 'rgba(240,248,255,0.5)',
                      transition: 'all .2s',
                    }}
                  >
                    <div style={{ fontSize: '2.5rem', marginBottom: '.75rem', lineHeight: 1 }}>
                      {dragOver ? '📂' : '⬆️'}
                    </div>
                    <p style={{ fontWeight: 600, color: 'var(--text)', marginBottom: '.3rem' }}>
                      {ar ? 'اسحب الملف هنا أو انقر للاختيار' : 'Drag & drop or click to browse'}
                    </p>
                    <p style={{ fontSize: '.8rem', color: 'var(--muted2)' }}>
                      PDF · DOCX · TXT · PNG · JPG
                    </p>
                  </div>
                ) : (
                  /* File preview */
                  <div style={{
                    background: 'rgba(194,231,254,0.18)',
                    border: '1.5px solid var(--sky-200)',
                    borderRadius: 'var(--radius)',
                    padding: '1rem 1.25rem',
                    display: 'flex', flexDirection: 'column', gap: '.6rem',
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '.6rem' }}>
                      <span style={{ fontSize: '1.5rem' }}>
                        {file.name.endsWith('.pdf') ? '📄' : file.name.match(/\.docx?$/) ? '📝' : file.name.endsWith('.txt') ? '📃' : '🖼️'}
                      </span>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <p style={{ fontWeight: 600, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{file.name}</p>
                        <p style={{ fontSize: '.75rem', color: 'var(--muted2)' }}>
                          {(file.size / 1024).toFixed(0)} KB
                          {extracting && <span style={{ marginLeft: '.5rem', color: 'var(--muted)' }}>· {ar ? 'جارٍ الاستخراج…' : 'extracting…'}</span>}
                          {extractedText && !extracting && <span style={{ marginLeft: '.5rem', color: 'var(--success)' }}>· {ar ? 'النص جاهز ✓' : 'text ready ✓'}</span>}
                        </p>
                      </div>
                      <button
                        onClick={() => { setFile(null); setExtractedText(null); }}
                        style={{
                          background: 'none', border: 'none', cursor: 'pointer',
                          color: 'var(--muted)', fontSize: '1rem', padding: '.25rem',
                          borderRadius: 6, lineHeight: 1,
                        }}
                      >✕</button>
                    </div>
                    {extractedText && !extracting && (
                      <p style={{
                        fontSize: '.78rem', color: 'var(--muted2)',
                        background: 'rgba(255,255,255,0.6)', borderRadius: 8,
                        padding: '.5rem .75rem', whiteSpace: 'pre-wrap',
                        overflow: 'hidden', maxHeight: 80,
                      }}>
                        {extractedText.slice(0, 300)}{extractedText.length > 300 ? '…' : ''}
                      </p>
                    )}
                    <button
                      onClick={() => fileInputRef.current?.click()}
                      style={{
                        background: 'none', border: '1.5px dashed var(--sky-300)',
                        borderRadius: 8, padding: '.4rem', cursor: 'pointer',
                        color: 'var(--sky-600)', fontSize: '.78rem', fontWeight: 500,
                        fontFamily: 'var(--font)',
                      }}
                    >
                      {ar ? '↺ استبدال الملف' : '↺ Replace file'}
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* ── Mode: Manual ── */}
            {mode === 'manual' && (
              <div style={{ padding: '1.25rem 1.5rem', display: 'flex', flexDirection: 'column', gap: '.9rem' }}>

                {/* Quiz name */}
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="label" style={{ display: 'flex', alignItems: 'center', gap: '.4rem' }}>
                    <span style={{ color: 'var(--blush-400, #f07ca0)' }}>✎</span>
                    {ar ? 'اسم الاختبار' : 'Quiz Name'}
                  </label>
                  <input
                    className="input"
                    type="text"
                    placeholder={ar ? 'مثال: اختبار الفيزياء – الفصل الثالث' : 'e.g. Physics Quiz – Chapter 3'}
                    value={quizName}
                    onChange={e => setQuizName(e.target.value)}
                    dir={isRtl ? 'rtl' : 'ltr'}
                  />
                </div>

                {/* Description */}
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="label" style={{ display: 'flex', alignItems: 'center', gap: '.4rem' }}>
                    <span style={{ color: 'var(--blush-400, #f07ca0)' }}>≡</span>
                    {ar ? 'الوصف (اختياري)' : 'Description (optional)'}
                  </label>
                  <textarea
                    className="input"
                    placeholder={ar ? 'أضف وصفاً مختصراً للاختبار…' : 'Add a short description…'}
                    value={quizDesc}
                    onChange={e => setQuizDesc(e.target.value)}
                    dir={isRtl ? 'rtl' : 'ltr'}
                    rows={3}
                    style={{ resize: 'none', lineHeight: 1.6 }}
                  />
                </div>

                {/* Info hint */}
                <div style={{
                  display: 'flex', alignItems: 'center', gap: '.5rem',
                  background: 'rgba(255,238,242,0.6)',
                  border: '1px solid rgba(240,124,160,0.25)',
                  borderRadius: 10, padding: '.65rem .9rem',
                  fontSize: '.8rem', color: 'var(--blush-600, #c03060)',
                }}>
                  <span>💡</span>
                  <span>
                    {ar
                      ? 'ستُوجَّه إلى محرر الأسئلة لإضافة الأسئلة يدوياً بعد الإنشاء.'
                      : "You'll be taken to the question editor to add questions manually after creation."}
                  </span>
                </div>
              </div>
            )}

            {/* Error */}
            {error && (
              <div style={{ margin: '0 1.5rem .5rem' }}>
                <div className="alert alert-error" style={{ margin: 0 }}>{error}</div>
              </div>
            )}

            {/* Toolbar */}
            <div className="chat-toolbar">
              <div className="toolbar-left">
                <button
                  className="btn btn-primary"
                  style={{ gap: '.5rem', padding: '.6rem 1.4rem', fontSize: '.9rem' }}
                  onClick={() => {
                    if (!isAuthenticated) { setShowLogin(true); }
                    else { handleSubmit(); }
                  }}
                  disabled={loading || !canSubmit}
                >
                  <span style={{ fontSize: '1rem' }}>
                    {mode === 'manual' ? '✎' : mode === 'upload' ? '⬆' : '✦'}
                  </span>
                  {mode === 'manual'
                    ? (ar ? 'إنشاء الاختبار' : 'Create Quiz')
                    : mode === 'upload'
                    ? (ar ? 'رفع وتحليل' : 'Upload & Analyse')
                    : tr.createQuiz}
                </button>
              </div>

              <div className="toolbar-right" style={{ alignItems: 'center' }}>
                {/* Char counter — AI mode only */}
                {mode === 'ai' && (
                  <span style={{
                    fontSize: '.75rem',
                    color: charCount > MAX * .8 ? 'var(--warn)' : 'var(--muted2)',
                    fontWeight: 500, minWidth: 45, textAlign: 'end',
                  }}>
                    {charCount}/{MAX}
                  </span>
                )}
                {/* Mode description */}
                <span style={{
                  fontSize: '.75rem', color: 'var(--muted2)',
                  maxWidth: 220, textAlign: isRtl ? 'right' : 'left', lineHeight: 1.4,
                }}>
                  {ar ? cfg.descAr : cfg.descEn}
                </span>
              </div>
            </div>

          </div>
        </div>

        {/* Hint */}
        {isAuthenticated && mode === 'ai' && (
          <p style={{
            color: 'var(--muted2)', fontSize: '.78rem', marginTop: '1rem',
            animation: 'fadeUp .6s .1s ease both', opacity: 0, animationFillMode: 'forwards',
          }}>
            {ar ? 'Ctrl+Enter للإنشاء السريع · يدعم PDF و DOCX و TXT والصور'
               : 'Ctrl+Enter to generate · Supports PDF, DOCX, TXT, images'}
          </p>
        )}

      </div>
    </>
  );
}
