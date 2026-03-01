import { useState, useRef, ChangeEvent, KeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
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
  const fileInputRef        = useRef<HTMLInputElement>(null);

  const [subject, setSubject]       = useState('');
  const [file, setFile]             = useState<File | null>(null);
  // text that was extracted client‑side from the uploaded file (if any)
  const [extractedText, setExtractedText] = useState<string | null>(null);
  const [extracting, setExtracting] = useState(false);

  const [questionCount, setQCount]  = useState(10);
  const [difficulty, setDiff]       = useState<Difficulty>('medium');
  const [timeLimit, setTimeLimit]   = useState('');
  const [loading, setLoading]       = useState(false);
  const [error, setError]           = useState('');

  const charCount = subject.length;
  const MAX       = 500;

  // attempt to pull plain text from the uploaded file using browser APIs
  const extractTextFromFile = async (file: File): Promise<string | null> => {
    const name = file.name.toLowerCase();
    const ext = name.split('.').pop() || '';

    try {
      if (ext === 'pdf') {
        // pdfjs currently has no TS declarations in this repo
        // eslint-disable-next-line @typescript-eslint/ban-ts-comment
        // @ts-ignore
        const pdfjsLib = await import('pdfjs-dist/build/pdf');
        // worker location (cdn) – works with vite
        pdfjsLib.GlobalWorkerOptions.workerSrc =
          `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.js`;
        const arrayBuffer = await file.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
        let text = '';
        for (let i = 1; i <= pdf.numPages; i++) {
          const page = await pdf.getPage(i);
          const content = await page.getTextContent();
          const pageText = content.items.map((it: any) => ('str' in it ? it.str : '')).join(' ');
          text += pageText + '\n\n';
        }
        return text;
      }

      if (ext === 'docx' || ext === 'doc') {
        const mammoth = await import('mammoth');
        const arrayBuffer = await file.arrayBuffer();
        const result = await mammoth.extractRawText({ arrayBuffer });
        return result.value;
      }

      if (['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif'].includes(ext)) {
        const Tesseract = await import('tesseract.js');
        const { data } = await Tesseract.recognize(file, 'eng');
        return data.text;
      }

      if (ext === 'txt') {
        return await file.text();
      }
    } catch (err) {
      console.error('failed to extract text from file', err);
    }
    return null;
  };

  const handleFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] ?? null;
    setFile(f);
    setExtractedText(null);

    if (f) {
      if (!subject) setSubject(f.name.replace(/\.[^/.]+$/, ''));
      setExtracting(true);
      try {
        const txt = await extractTextFromFile(f);
        if (txt) setExtractedText(txt);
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
        if (extractedText) {
          // we've already pulled the file's text on the client
          res = await quizApi.generateFromText({
            subject: extractedText,
            title: subject.trim() || file.name.replace(/\.[^/.]+$/, ''),
            questionCount,
            difficulty,
            timeLimitSeconds: timeLimit ? parseInt(timeLimit) * 60 : undefined,
            isPublic: false,
          });
        } else {
          // fallback to original upload path
          const fd = new FormData();
          fd.append('file', file);
          fd.append('title', subject.trim() || file.name.replace(/\.[^/.]+$/, ''));
          if (timeLimit) fd.append('timeLimitSeconds', String(parseInt(timeLimit) * 60));
          fd.append('isPublic', 'false');
          res = await quizApi.generateFromFile(fd);
        }
      } else {
        res = await quizApi.generateFromText({
          subject: subject.trim(),
          title: subject.trim(),
          questionCount,
          difficulty,
          timeLimitSeconds: timeLimit ? parseInt(timeLimit) * 60 : undefined,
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
                ? (extracting
                    ? (lang === 'ar' ? 'جارٍ استخراج النص من الملف…' : 'Extracting text from file…')
                    : (extractedText
                        ? (lang === 'ar' ? 'جارٍ إنشاء أسئلة من النص المستخرج…' : 'Generating questions from extracted text…')
                        : (lang === 'ar' ? 'جارٍ استخراج الأسئلة من الملف…' : 'Extracting questions from file…')))
                : (lang === 'ar' ? `جارٍ إنشاء ${questionCount} سؤالاً عن "${subject}"` : `Generating ${questionCount} questions about "${subject}"`)}
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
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
      <div className="chat-card" style={{ width: '100%', maxWidth: 720 }}>
        {/* Textarea */}
        <textarea
          className="chat-textarea"
          placeholder={tr.placeholder}
          value={subject}
          maxLength={MAX}
          onChange={e => setSubject(e.target.value)}
          onKeyDown={handleKey}
          disabled={!isAuthenticated}
          dir={isRtl ? 'rtl' : 'ltr'}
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
          </div>
        )}

        {/* Error */}
        {error && (
          <div style={{ margin: '0 1.5rem .5rem' }}>
            <div className="alert alert-error" style={{ margin: 0 }}>{error}</div>
          </div>
        )}

        {/* Options row */}
        {isAuthenticated && (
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
            {/* Time limit */}
            <div className="opt-chip">
              <label>{tr.timeLimit}:</label>
              <input
                type="number" min="1" max="180" placeholder={tr.noLimit}
                value={timeLimit} onChange={e => setTimeLimit(e.target.value)}
                style={{ width: 70 }}
              />
            </div>
          </div>
        )}

        {/* Toolbar */}
        <div className="chat-toolbar">
          {isAuthenticated ? (
            <>
              <div className="toolbar-left">
                {/* Create button */}
                <button
                  className="btn btn-primary"
                  style={{ gap: '.5rem', padding: '.6rem 1.4rem', fontSize: '.9rem' }}
                  onClick={handleSubmit}
                  disabled={loading || (!subject.trim() && !file)}
                >
                  <span style={{ fontSize: '1rem' }}>✦</span>
                  {tr.createQuiz}
                </button>
              </div>

              <div className="toolbar-right" style={{alignItems:'center'}}>
                {/* Microphone (stub) */}
                <button className="btn-icon" title={lang === 'ar' ? 'ميكروفون' : 'Microphone'}
                  onClick={() => console.log('mic')}>🎤</button>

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
            </>
          ) : (
            /* Login gate */
            <div className="login-gate" style={{ width: '100%' }}>
              <p style={{ color: 'var(--muted)', marginBottom: '1rem', fontSize: '.9rem' }}>
                🔒 {tr.loginToChat}
              </p>
              <a href="/login" className="btn btn-primary" style={{ display: 'inline-flex' }}>
                {tr.loginBtn}
              </a>
            </div>
          )}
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
  );
}
