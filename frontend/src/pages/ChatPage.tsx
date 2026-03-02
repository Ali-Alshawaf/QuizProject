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

export default function ChatPage() {
  const { isAuthenticated } = useAuth();
  const { lang, isRtl }     = useLang();
  const tr                  = useT(lang);
  const navigate            = useNavigate();

  const [showLogin, setShowLogin] = useState(false);
  const [showRegister, setShowRegister] = useState(false);
  const fileInputRef        = useRef<HTMLInputElement>(null);

  const [subject, setSubject]       = useState('');
  const [file, setFile]             = useState<File | null>(null);
  // text that was extracted client‑side from the uploaded file (if any)
  const [extractedText, setExtractedText] = useState<string | null>(null);
  const [extracting, setExtracting] = useState(false);

  const [questionCount, setQCount]  = useState(10);
  const [difficulty, setDiff]       = useState<Difficulty>('medium');
  
  const [loading, setLoading]       = useState(false);
  const [error, setError]           = useState('');

  const charCount = extractedText ? extractedText.length : subject.length;
  const MAX       = 500; // only enforced on manual subject input


  // attempt to pull plain text out of a file in the browser
  const handleFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] ?? null;
    setFile(f);
    setExtractedText(null);

    if (f) {
      if (!subject) setSubject(f.name.replace(/\.[^/.]+$/, ''));
      setExtracting(true);
      try {
        // try local extraction first
        const { extractTextFromFile } = await import('../utils/extraction');
        const { text } = await extractTextFromFile(f);
        setExtractedText(text);
      } catch (err) {
        console.error('client preview extraction failed', err);
        // fallback to server-side extraction
        try {
          const fd = new FormData();
          fd.append('file', f);
          const res = await quizApi.extractFromFile(fd);
          if (res.extractedText) setExtractedText(res.extractedText);
        } catch (inner) {
          console.error('fallback extraction failed', inner);
        }
      } finally {
        setExtracting(false);
      }
    }
  };

  const handleSubmit = async () => {
    if (!subject.trim() && !file) { setError(lang === 'ar' ? 'أضف موضوعاً أو ملفاً' : 'Add a subject or file.'); return; }
    setError(''); setLoading(true);

    try {
      let res: { id: number; questionCount: number };

      if (file) {
        // always upload the file; backend will extract and create questions
        const fd = new FormData();
        fd.append('file', file);
        fd.append('title', subject.trim() || file.name.replace(/\.[^/.]+$/, ''));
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
      // Go to editor before taking quiz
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


  // custom events allow switching between modals without navigating
  useEffect(() => {
    const openLogin = () => { setShowLogin(true); };
    const openRegister = () => { setShowRegister(true); };
    window.addEventListener('open-login', openLogin as any);
    window.addEventListener('open-register', openRegister as any);
    return () => {
      window.removeEventListener('open-login', openLogin as any);
      window.removeEventListener('open-register', openRegister as any);
    };
  }, [navigate]);

  // Generating screen
  if (loading) {
    return (
      <div className="chat-wrap">
        <div className="chat-card">
          <div className="generating-overlay">
            <div className="gen-dots">
              <span /><span /><span />
            </div>
            <div style={{ textAlign: 'center' }}>
              <p style={{ fontWeight: 700, fontSize: '1.1rem', color: 'var(--text)', marginBottom: '.4rem' }}>
                {tr.generating}
              </p>
              <p style={{ color: 'var(--muted)', fontSize: '.875rem' }}>{tr.generatingHint}</p>
            </div>
            <div style={{ fontSize: '.8rem', color: 'var(--muted2)', background: 'var(--surface2)',
              borderRadius: 10, padding: '.6rem 1.1rem', display: 'flex', gap: '.5rem', alignItems: 'center' }}>
              <span>⚡</span>
              <span>{file
                ? (lang === 'ar' ? 'جارٍ معالجة الملف وإنشاء الأسئلة…' : 'Processing file and generating questions…')
                : (lang === 'ar' ? `جارٍ إنشاء ${questionCount} سؤالاً عن "${subject}"` : `Generating ${questionCount} questions about "${subject}"`)}
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <LoginModal isOpen={showLogin} onClose={() => setShowLogin(false)} />
      <RegisterModal isOpen={showRegister} onClose={() => setShowRegister(false)} />
      <div className="chat-wrap" dir={isRtl ? 'rtl' : 'ltr'}>
      {/* Hero text */}
      <div style={{ textAlign: 'center', marginBottom: '2rem', animation: 'fadeUp .5s ease both' }}>
        <h1 style={{ fontWeight: 800, fontSize: 'clamp(1.6rem, 4vw, 2.5rem)',
          letterSpacing: '-.03em', color: 'var(--text)', marginBottom: '.6rem', lineHeight: 1.2 }}>
          {tr.heroTitle}
        </h1>
        <p style={{ color: 'var(--muted)', fontSize: '1rem', maxWidth: 500, margin: '0 auto' }}>
          {tr.heroSub}
        </p>
      </div>

      {/* Main chat card */}
      <div className="ai-border-wrapper" tabIndex={-1}>
        <div className="chat-card" style={{ width: '100%', maxWidth: 720 }}>
        {/* Textarea */}
        <textarea
          className="chat-textarea"
          placeholder={file ? (lang==='ar' ? 'استخدم زر الإضافة لتحميل ملف' : 'Use the attach button to upload a file') : tr.placeholder}
          value={subject}
          maxLength={MAX}
          onChange={e => setSubject(e.target.value)}
          onKeyDown={handleKey}
          dir={isRtl ? 'rtl' : 'ltr'}
          disabled={!!file}
        />

        {/* File pill */}
        {file && (
          <div style={{ padding: '0 1.5rem .5rem', display: 'flex', gap: '.5rem', flexWrap: 'wrap' }}>
            <div className="file-pill" style={{ position: 'relative' }}>
              <span>{file.name.endsWith('.pdf') ? '📄' : file.name.match(/\.docx?$/) ? '📝' : file.name.endsWith('.txt') ? '📃' : '🖼️'}</span>
              <span>{file.name}</span>
              <span style={{ color: 'var(--muted)', fontSize: '.72rem' }}>({(file.size / 1024).toFixed(0)} KB)</span>
              {extracting && <span style={{marginLeft:'.5rem',fontSize:'.7rem',color:'var(--muted)'}}>extracting…</span>}
              {extractedText && !extracting && <span style={{marginLeft:'.5rem',fontSize:'.7rem',color:'var(--success)'}}>text ready</span>}
              <button className="file-pill-remove" onClick={() => { setFile(null); setExtractedText(null); }}>✕</button>
            </div>
            {/* small preview of extracted text */}
            {extractedText && !extracting && (
              <div style={{ maxWidth: '100%', fontSize: '.8rem', color: 'var(--muted2)', whiteSpace: 'pre-wrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {extractedText.slice(0, 500)}{extractedText.length > 500 ? '…' : ''}
              </div>
            )}
          </div>
        )}

        {/* Error */}
        {error && (
          <div style={{ margin: '0 1.5rem .5rem' }}>
            <div className="alert alert-error" style={{ margin: 0 }}>{error}</div>
          </div>
        )}

        {/* Options row (only for text-based subjects) */}
        {isAuthenticated && !file && (
          <div className="chat-options">
            {/* Question count */}
            <div className="opt-chip">
              <label>{tr.questionCount}:</label>
              <select value={questionCount} onChange={e => setQCount(Number(e.target.value))}>
                {[5, 10, 15, 20, 25].map(n => <option key={n} value={n}>{n}</option>)}
              </select>
            </div>
            {/* Difficulty */}
            <div className="opt-chip">
              <label>{tr.difficulty}:</label>
              <select value={difficulty} onChange={e => setDiff(e.target.value as Difficulty)}>
                <option value="easy">{tr.easy}</option>
                <option value="medium">{tr.medium}</option>
                <option value="hard">{tr.hard}</option>
              </select>
            </div>
            {/* Removed time limit and allow-previous from creation UI; configured in editor */}
          </div>
        )}

        {/* Toolbar */}
        <div className="chat-toolbar">
            <div className="toolbar-left">
              {/* Create button */}
              <button
                className="btn btn-primary"
                style={{ gap: '.5rem', padding: '.6rem 1.4rem', fontSize: '.9rem' }}
                onClick={() => {
                  if (!isAuthenticated) {
                    setShowLogin(true);
                  } else {
                    handleSubmit();
                  }
                }}
                disabled={loading || (!subject.trim() && !file)}
              >
                <span style={{ fontSize: '1rem' }}>✦</span>
                {tr.createQuiz}
              </button>
            </div>

            <div className="toolbar-right" style={{alignItems:'center'}}>
              {/* Microphone (stub) */}
              {/* <button className="btn-icon" title={lang === 'ar' ? 'ميكروفون' : 'Microphone'}
                onClick={() => console.log('mic')}>🎤</button> */}

              {/* File attach */}
              <input
                ref={fileInputRef} type="file"
                accept=".pdf,.docx,.doc,.txt,.png,.jpg,.jpeg,.webp"
                style={{ display: 'none' }} onChange={handleFile}
              />
              <button className="btn-icon" title={tr.attachFile}
                onClick={() => fileInputRef.current?.click()}>
                📎
              </button>
              {/* Image upload */}
              <button className="btn-icon" title={lang === 'ar' ? 'رفع صورة' : 'Upload image'}
                onClick={() => {
                  if (fileInputRef.current) {
                    fileInputRef.current.accept = '.png,.jpg,.jpeg,.webp';
                    fileInputRef.current.click();
                    fileInputRef.current.accept = '.pdf,.docx,.doc,.txt,.png,.jpg,.jpeg,.webp';
                  }
                }}>
                🖼️
              </button>
              {/* Char counter */}
              <span style={{ fontSize: '.75rem', color: charCount > MAX * .8 ? 'var(--warn)' : 'var(--muted2)',
                fontWeight: 500, minWidth: 45, textAlign: 'end' }}>
                {charCount}/{MAX}
              </span>
            </div>
        </div>
        </div>
      </div>

      {/* Hint */}
      {isAuthenticated && (
        <p style={{ color: 'var(--muted2)', fontSize: '.78rem', marginTop: '1rem',
          animation: 'fadeUp .6s .1s ease both', opacity: 0, animationFillMode: 'forwards' }}>
          {lang === 'ar' ? 'Ctrl+Enter للإنشاء السريع · يدعم PDF و DOCX و TXT والصور'
                         : 'Ctrl+Enter to generate · Supports PDF, DOCX, TXT, images'}
        </p>
      )}
    </div>
  </>
  );
}
