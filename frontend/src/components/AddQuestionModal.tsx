import { useState, useRef, ChangeEvent } from 'react';
import axios from 'axios';
import { useLang } from '../context/LangContext';
import { useT } from '../i18n/translations';
import { quizApi } from '../services/api';
import type { Question } from '../types';

interface AddQuestionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAdd: (question: Question) => void;
  questionCount: number;
}

type Tab = 'manual' | 'file' | 'image';

const TAB_CONFIG = {
  manual: { icon: '✎', labelEn: 'Manual',     labelAr: 'يدوي',  color: 'var(--violet-600)' },
  file:   { icon: '📄', labelEn: 'File',       labelAr: 'ملف',   color: 'var(--sky-600)'    },
  image:  { icon: '🖼️', labelEn: 'Image',      labelAr: 'صورة', color: 'var(--blush-500, #e0507c)' },
};

export default function AddQuestionModal({ isOpen, onClose, onAdd, questionCount }: AddQuestionModalProps) {
  const { lang, isRtl } = useLang();
  const tr = useT(lang);
  const ar = lang === 'ar';
  const fileInputRef  = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  const [tab, setTab]       = useState<Tab>('manual');
  const [loading, setLoading] = useState(false);
  const [error, setError]   = useState('');

  // Manual
  const [manualQuestion,       setManualQuestion]       = useState('');
  const [manualOptions,        setManualOptions]        = useState(['', '', '', '']);
  const [manualCorrect,        setManualCorrect]        = useState(0);
  const [manualExplanation,    setManualExplanation]    = useState('');
  const [manualImageUrl,       setManualImageUrl]       = useState('');
  const [manualImageUploading, setManualImageUploading] = useState(false);
  const [manualImageFile,      setManualImageFile]      = useState<File | null>(null);

  // File
  const [fileData,          setFileData]          = useState<File | null>(null);
  const [fileExtractedText, setFileExtractedText] = useState<string | null>(null);
  const [fileExtracting,    setFileExtracting]    = useState(false);
  const [fileQuestions,     setFileQuestions]     = useState<Question[]>([]);
  const [fileDragOver,      setFileDragOver]      = useState(false);

  // Image
  const [imageData,          setImageData]          = useState<File | null>(null);
  const [imageExtractedText, setImageExtractedText] = useState<string | null>(null);
  const [imageExtracting,    setImageExtracting]    = useState(false);
  const [imageQuestions,     setImageQuestions]     = useState<Question[]>([]);

  // ── Helpers ──────────────────────────────────────────────────────
  const mapQuestions = (rawQs: any[], offset = 0): Question[] =>
    rawQs.map((q, i) => ({
      id: -(questionCount + offset + i + 1),
      questionText: q.questionText,
      options: q.options,
      correctAnswer: q.correctAnswer,
      explanation: q.explanation,
      orderIndex: questionCount + offset + i,
    }));

  const extractAndParse = async (
    f: File,
    setExtracting: (v: boolean) => void,
    setExtractedText: (v: string | null) => void,
    setQuestions: (v: Question[]) => void,
  ) => {
    setExtracting(true);
    setExtractedText(null);
    setQuestions([]);
    setError('');
    try {
      const { extractTextFromFile } = await import('../utils/extraction');
      const { text } = await extractTextFromFile(f);
      setExtractedText(text);
      const response = await quizApi.extractQuestions({ content: text });
      setQuestions(mapQuestions(response.questions));
    } catch {
      try {
        const fd = new FormData();
        fd.append('file', f);
        const res = await quizApi.extractFromFile(fd);
        if (res.extractedText) setExtractedText(res.extractedText);
        setQuestions(mapQuestions(res.questions ?? []));
      } catch (inner) {
        setError(axios.isAxiosError(inner)
          ? inner.response?.data?.message || 'Extraction failed'
          : (ar ? 'حدث خطأ' : 'An error occurred'));
      }
    } finally {
      setExtracting(false);
    }
  };

  const handleFileSelect = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] ?? null;
    if (e.target) e.target.value = '';
    if (!f) return;
    setFileData(f);
    extractAndParse(f, setFileExtracting, setFileExtractedText, setFileQuestions);
  };

  const handleImageSelect = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] ?? null;
    if (e.target) e.target.value = '';
    if (!f) return;
    setImageData(f);
    extractAndParse(f, setImageExtracting, setImageExtractedText, setImageQuestions);
  };

  const handleFileDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setFileDragOver(false);
    const f = e.dataTransfer.files?.[0];
    if (f) { setFileData(f); extractAndParse(f, setFileExtracting, setFileExtractedText, setFileQuestions); }
  };

  const regenerate = async (mode: 'file' | 'image') => {
    const text = mode === 'file' ? fileExtractedText : imageExtractedText;
    if (!text) return;
    setLoading(true); setError('');
    try {
      const response = await quizApi.extractQuestions({ content: text });
      const qs = mapQuestions(response.questions);
      mode === 'file' ? setFileQuestions(qs) : setImageQuestions(qs);
    } catch (err) {
      setError(axios.isAxiosError(err)
        ? err.response?.data?.message || 'Error generating questions'
        : (ar ? 'حدث خطأ' : 'An error occurred'));
    } finally { setLoading(false); }
  };

  const addAll = (mode: 'file' | 'image') => {
    const qs = mode === 'file' ? fileQuestions : imageQuestions;
    qs.forEach(q => onAdd(q));
    resetForm(); onClose();
  };

  const addManualQuestion = () => {
    if (!manualQuestion.trim()) { setError(ar ? 'أدخل نص السؤال' : 'Enter question text'); return; }
    if (manualOptions.some(o => !o.trim())) { setError(ar ? 'أكمل جميع الخيارات' : 'Complete all options'); return; }
    onAdd({
      id: -(questionCount + 1),
      questionText: manualQuestion.trim(),
      options: manualOptions.map(o => o.trim()),
      correctAnswer: manualOptions[manualCorrect].trim(),
      explanation: manualExplanation.trim(),
      orderIndex: questionCount,
      imageUrl: manualImageUrl.trim() || null,
    });
    resetForm(); onClose();
  };

  const resetForm = () => {
    setManualQuestion(''); setManualOptions(['', '', '', '']); setManualCorrect(0);
    setManualExplanation(''); setManualImageUrl(''); setManualImageFile(null); setManualImageUploading(false);
    setFileData(null); setFileExtractedText(null); setFileQuestions([]);
    setImageData(null); setImageExtractedText(null); setImageQuestions([]);
    setError(''); setTab('manual');
  };

  if (!isOpen) return null;

  const activeCfg = TAB_CONFIG[tab];

  return (
    <div style={{
      position: 'fixed', inset: 0,
      background: 'rgba(26,35,64,0.45)',
      backdropFilter: 'blur(6px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      zIndex: 1000, padding: '1rem',
    }}>
      <div style={{
        width: '100%', maxWidth: 600,
        maxHeight: '92vh', overflowY: 'auto',
        background: 'rgba(255,255,255,0.95)',
        backdropFilter: 'blur(20px)',
        borderRadius: 'var(--radius-lg)',
        border: '1px solid var(--border)',
        boxShadow: 'var(--shadow-lg)',
        direction: isRtl ? 'rtl' : 'ltr',
        display: 'flex', flexDirection: 'column',
      }}>

        {/* ── Header ── */}
        <div style={{
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          padding: '1.25rem 1.5rem 1rem',
          borderBottom: '1px solid var(--border)',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '.65rem' }}>
            <div style={{
              width: 36, height: 36, borderRadius: 10,
              background: `linear-gradient(135deg, var(--violet-400), var(--sky-400))`,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '1rem', color: 'white',
            }}>✦</div>
            <div>
              <h2 style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text)', margin: 0 }}>
                {ar ? 'إضافة سؤال' : 'Add Question'}
              </h2>
              <p style={{ fontSize: '.72rem', color: 'var(--muted2)', margin: 0 }}>
                {ar ? `السؤال رقم ${questionCount + 1}` : `Question #${questionCount + 1}`}
              </p>
            </div>
          </div>
          <button onClick={onClose} style={{
            background: 'var(--violet-50)', border: '1.5px solid var(--border)',
            width: 32, height: 32, borderRadius: 8, cursor: 'pointer',
            color: 'var(--muted)', fontSize: '.85rem', display: 'flex',
            alignItems: 'center', justifyContent: 'center',
          }}>✕</button>
        </div>

        {/* ── Tabs (underline style) ── */}
        <div style={{
          display: 'flex', borderBottom: '1px solid var(--border)',
          padding: '0 1.5rem', background: 'rgba(197,212,254,0.06)',
        }}>
          {(Object.keys(TAB_CONFIG) as Tab[]).map(t => {
            const c = TAB_CONFIG[t];
            const active = tab === t;
            return (
              <button
                key={t}
                onClick={() => { setTab(t); setError(''); }}
                style={{
                  display: 'flex', alignItems: 'center', gap: '.35rem',
                  padding: '.75rem 1rem',
                  background: 'none', border: 'none',
                  borderBottom: active ? `2.5px solid ${c.color}` : '2.5px solid transparent',
                  marginBottom: -1,
                  color: active ? c.color : 'var(--muted)',
                  fontFamily: 'var(--font)', fontSize: '.85rem',
                  fontWeight: active ? 700 : 500,
                  cursor: 'pointer', transition: 'all .18s',
                  whiteSpace: 'nowrap',
                }}
              >
                <span>{c.icon}</span>
                {ar ? c.labelAr : c.labelEn}
              </button>
            );
          })}
        </div>

        {/* ── Body ── */}
        <div style={{ padding: '1.25rem 1.5rem', flex: 1 }}>

          {error && (
            <div className="alert alert-error" style={{ marginBottom: '1rem' }}>{error}</div>
          )}

          {/* ── MANUAL TAB ── */}
          {tab === 'manual' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '.9rem' }}>

              {/* Question text */}
              <div className="field" style={{ marginBottom: 0 }}>
                <label className="label" style={{ display: 'flex', alignItems: 'center', gap: '.35rem' }}>
                  <span style={{ color: 'var(--violet-500)' }}>✎</span>
                  {ar ? 'نص السؤال' : 'Question Text'}
                </label>
                <textarea
                  className="input" rows={3}
                  style={{ resize: 'vertical' }}
                  value={manualQuestion}
                  onChange={e => setManualQuestion(e.target.value)}
                  placeholder={ar ? 'اكتب السؤال…' : 'Enter question…'}
                />
              </div>

              {/* Question image */}
              <div className="field" style={{ marginBottom: 0 }}>
                <label className="label" style={{ display: 'flex', alignItems: 'center', gap: '.35rem' }}>
                  <span style={{ color: 'var(--sky-500)' }}>🖼️</span>
                  {ar ? 'صورة السؤال (اختياري)' : 'Question Image (optional)'}
                </label>
                <input
                  id="manual-image-input" type="file" accept="image/*"
                  style={{ display: 'none' }}
                  onChange={async e => {
                    const f = e.target.files?.[0] ?? null;
                    if (!f) return;
                    setManualImageFile(f);
                    setManualImageUploading(true);
                    try {
                      const res = await quizApi.uploadQuestionImage(f);
                      setManualImageUrl(res.url);
                    } catch {
                      setError(ar ? 'فشل رفع الصورة' : 'Failed to upload image');
                      setManualImageFile(null); setManualImageUrl('');
                    } finally { setManualImageUploading(false); }
                  }}
                />
                {!manualImageUrl ? (
                  <button
                    type="button" className="btn btn-soft"
                    onClick={() => document.getElementById('manual-image-input')?.click()}
                    disabled={manualImageUploading}
                    style={{ fontSize: '.82rem', padding: '.45rem .9rem', width: '100%', justifyContent: 'center' }}
                  >
                    {manualImageUploading
                      ? (ar ? '⏳ جاري الرفع…' : '⏳ Uploading…')
                      : (ar ? '⬆ اختيار صورة' : '⬆ Choose image')}
                  </button>
                ) : (
                  <div style={{ display: 'flex', gap: '.75rem', alignItems: 'flex-start' }}>
                    <div style={{
                      width: 120, height: 80, borderRadius: 10,
                      overflow: 'hidden', border: '1.5px solid var(--border2)',
                      flexShrink: 0,
                    }}>
                      <img src={manualImageUrl} alt="preview" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    </div>
                    <button
                      onClick={() => { setManualImageUrl(''); setManualImageFile(null); }}
                      style={{
                        background: 'var(--blush-100, #ffeef2)', border: '1px solid rgba(240,124,160,.3)',
                        borderRadius: 8, padding: '.35rem .7rem',
                        color: 'var(--blush-600, #c03060)', fontSize: '.78rem',
                        cursor: 'pointer', fontFamily: 'var(--font)', fontWeight: 500,
                      }}
                    >{ar ? '✕ إزالة' : '✕ Remove'}</button>
                  </div>
                )}
              </div>

              {/* Options */}
              <div className="field" style={{ marginBottom: 0 }}>
                <label className="label" style={{ display: 'flex', alignItems: 'center', gap: '.35rem' }}>
                  <span style={{ color: 'var(--sky-500)' }}>≡</span>
                  {ar ? 'الخيارات' : 'Options'}
                </label>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '.45rem' }}>
                  {manualOptions.map((opt, i) => (
                    <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '.5rem' }}>
                      <div style={{
                        width: 26, height: 26, borderRadius: 8, flexShrink: 0,
                        background: manualCorrect === i ? 'var(--violet-500)' : 'var(--violet-100)',
                        color: manualCorrect === i ? 'white' : 'var(--violet-600)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontSize: '.72rem', fontWeight: 700, cursor: 'pointer',
                        border: `1.5px solid ${manualCorrect === i ? 'var(--violet-500)' : 'var(--border)'}`,
                        transition: 'all .15s',
                      }} onClick={() => setManualCorrect(i)}>
                        {String.fromCharCode(65 + i)}
                      </div>
                      <input
                        className="input" type="text"
                        value={opt}
                        onChange={e => {
                          const n = [...manualOptions]; n[i] = e.target.value; setManualOptions(n);
                        }}
                        placeholder={`${ar ? 'خيار' : 'Option'} ${i + 1}`}
                        style={{ marginBottom: 0 }}
                      />
                      {manualCorrect === i && (
                        <span style={{ fontSize: '.7rem', color: 'var(--success)', fontWeight: 700, whiteSpace: 'nowrap' }}>
                          ✓ {ar ? 'صحيح' : 'Correct'}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
                <p style={{ fontSize: '.72rem', color: 'var(--muted2)', marginTop: '.4rem' }}>
                  {ar ? '← انقر على الحرف لتحديد الإجابة الصحيحة' : '← Click a letter to mark the correct answer'}
                </p>
              </div>

              {/* Explanation */}
              <div className="field" style={{ marginBottom: 0 }}>
                <label className="label" style={{ display: 'flex', alignItems: 'center', gap: '.35rem' }}>
                  <span style={{ color: 'var(--blush-400, #f07ca0)' }}>💡</span>
                  {ar ? 'التوضيح (اختياري)' : 'Explanation (optional)'}
                </label>
                <input
                  className="input" type="text"
                  value={manualExplanation}
                  onChange={e => setManualExplanation(e.target.value)}
                  placeholder={ar ? 'شرح الإجابة…' : 'Explain the answer…'}
                />
              </div>
            </div>
          )}

          {/* ── FILE TAB ── */}
          {tab === 'file' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <input ref={fileInputRef} type="file" accept=".pdf,.doc,.docx,.txt"
                onChange={handleFileSelect} style={{ display: 'none' }} />

              {!fileData ? (
                <div
                  onDragOver={e => { e.preventDefault(); setFileDragOver(true); }}
                  onDragLeave={() => setFileDragOver(false)}
                  onDrop={handleFileDrop}
                  onClick={() => fileInputRef.current?.click()}
                  style={{
                    border: `2px dashed ${fileDragOver ? 'var(--sky-500)' : 'var(--border2)'}`,
                    borderRadius: 'var(--radius-lg)', padding: '2.5rem 1.5rem',
                    textAlign: 'center', cursor: 'pointer',
                    background: fileDragOver ? 'rgba(194,231,254,0.25)' : 'rgba(240,248,255,0.5)',
                    transition: 'all .2s',
                  }}
                >
                  <div style={{ fontSize: '2.2rem', marginBottom: '.6rem' }}>{fileDragOver ? '📂' : '📄'}</div>
                  <p style={{ fontWeight: 600, color: 'var(--text)', marginBottom: '.25rem', fontSize: '.9rem' }}>
                    {ar ? 'اسحب الملف أو انقر للاختيار' : 'Drag & drop or click to browse'}
                  </p>
                  <p style={{ fontSize: '.78rem', color: 'var(--muted2)' }}>PDF · DOCX · TXT</p>
                </div>
              ) : (
                <>
                  {/* File preview bar */}
                  <div style={{
                    display: 'flex', alignItems: 'center', gap: '.6rem',
                    background: 'rgba(194,231,254,0.2)',
                    border: '1.5px solid var(--sky-200)',
                    borderRadius: 'var(--radius)', padding: '.7rem 1rem',
                  }}>
                    <span style={{ fontSize: '1.3rem' }}>📄</span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ fontWeight: 600, fontSize: '.85rem', color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', margin: 0 }}>
                        {fileData.name}
                      </p>
                      <p style={{ fontSize: '.72rem', color: 'var(--muted2)', margin: 0 }}>
                        {(fileData.size / 1024).toFixed(0)} KB
                        {fileExtracting && <span style={{ marginLeft: '.4rem', color: 'var(--muted)' }}>· {ar ? 'جارٍ الاستخراج…' : 'extracting…'}</span>}
                        {fileExtractedText && !fileExtracting && <span style={{ marginLeft: '.4rem', color: 'var(--success)' }}>· {ar ? 'جاهز ✓' : 'ready ✓'}</span>}
                      </p>
                    </div>
                    <button onClick={() => { setFileData(null); setFileExtractedText(null); setFileQuestions([]); }}
                      style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted)', fontSize: '.9rem' }}>✕</button>
                  </div>

                  {/* Extracted text */}
                  {fileExtractedText && !fileExtracting && (
                    <div>
                      <label className="label" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span>{ar ? 'النص المستخرج' : 'Extracted Text'}</span>
                        <button
                          onClick={() => regenerate('file')} disabled={loading}
                          style={{
                            background: 'var(--violet-100)', border: '1px solid var(--violet-300)',
                            borderRadius: 8, padding: '.25rem .65rem',
                            color: 'var(--violet-700)', fontSize: '.72rem', fontWeight: 600,
                            cursor: 'pointer', fontFamily: 'var(--font)',
                            display: 'flex', alignItems: 'center', gap: '.3rem',
                          }}
                        >
                          {loading ? '⏳' : '✦'} {ar ? 'توليد بالذكاء الاصطناعي' : 'Generate with AI'}
                        </button>
                      </label>
                      <textarea
                        className="input" rows={5}
                        value={fileExtractedText}
                        onChange={e => setFileExtractedText(e.target.value)}
                        style={{ resize: 'vertical', fontSize: '.82rem' }}
                      />
                    </div>
                  )}
                </>
              )}

              {/* Extracted questions list */}
              {fileQuestions.length > 0 && (
                <div style={{
                  background: 'rgba(197,212,254,0.12)',
                  border: '1.5px solid var(--border)',
                  borderRadius: 'var(--radius)', padding: '1rem',
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '.75rem' }}>
                    <p style={{ fontWeight: 700, fontSize: '.88rem', color: 'var(--text)', margin: 0 }}>
                      {ar ? `${fileQuestions.length} سؤال مستخرج` : `${fileQuestions.length} questions extracted`}
                    </p>
                    <span className="badge badge-violet" style={{ background: 'var(--violet-100)', color: 'var(--violet-700)' }}>
                      ✓ {ar ? 'جاهز للإضافة' : 'Ready to add'}
                    </span>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '.5rem', maxHeight: 220, overflowY: 'auto' }}>
                    {fileQuestions.map((q, i) => (
                      <div key={q.id} style={{
                        background: 'rgba(255,255,255,0.7)', borderRadius: 10,
                        padding: '.6rem .8rem', border: '1px solid var(--border)',
                      }}>
                        <p style={{ margin: '0 0 .2rem', fontSize: '.83rem', fontWeight: 600, color: 'var(--text)' }}>
                          Q{i + 1}: {q.questionText}
                        </p>
                        <p style={{ margin: 0, fontSize: '.75rem', color: 'var(--muted2)' }}>
                          {q.options.join(' · ')}
                        </p>
                      </div>
                    ))}
                  </div>
                  <button className="btn btn-primary" onClick={() => addAll('file')}
                    style={{ width: '100%', marginTop: '.75rem', justifyContent: 'center' }}>
                    ✓ {ar ? 'إضافة جميع الأسئلة' : 'Add All Questions'}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ── IMAGE TAB ── */}
          {tab === 'image' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <input ref={imageInputRef} type="file" accept="image/*"
                onChange={handleImageSelect} style={{ display: 'none' }} />

              {!imageData ? (
                <div
                  onClick={() => imageInputRef.current?.click()}
                  style={{
                    border: '2px dashed var(--border2)', borderRadius: 'var(--radius-lg)',
                    padding: '2.5rem 1.5rem', textAlign: 'center', cursor: 'pointer',
                    background: 'rgba(255,245,247,0.5)', transition: 'all .2s',
                  }}
                >
                  <div style={{ fontSize: '2.2rem', marginBottom: '.6rem' }}>🖼️</div>
                  <p style={{ fontWeight: 600, color: 'var(--text)', marginBottom: '.25rem', fontSize: '.9rem' }}>
                    {ar ? 'انقر لرفع صورة' : 'Click to upload an image'}
                  </p>
                  <p style={{ fontSize: '.78rem', color: 'var(--muted2)' }}>PNG · JPG · WEBP</p>
                </div>
              ) : (
                <>
                  <div style={{ position: 'relative' }}>
                    <img
                      src={URL.createObjectURL(imageData)} alt="preview"
                      style={{ width: '100%', maxHeight: 200, objectFit: 'contain',
                        borderRadius: 'var(--radius)', border: '1.5px solid var(--border)' }}
                    />
                    <button onClick={() => { setImageData(null); setImageExtractedText(null); setImageQuestions([]); }}
                      style={{
                        position: 'absolute', top: 8, right: 8,
                        background: 'rgba(255,255,255,0.9)', border: '1px solid var(--border)',
                        borderRadius: 8, width: 28, height: 28, cursor: 'pointer',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        color: 'var(--muted)', fontSize: '.8rem',
                      }}>✕</button>
                  </div>

                  {imageExtracting && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '.5rem',
                      fontSize: '.82rem', color: 'var(--muted)' }}>
                      <div className="spinner-sm" style={{ borderTopColor: 'var(--violet-400)', borderColor: 'var(--border)' }} />
                      {ar ? 'جارٍ استخراج النص من الصورة…' : 'Extracting text from image…'}
                    </div>
                  )}

                  {imageExtractedText && !imageExtracting && (
                    <div>
                      <label className="label" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span>{ar ? 'النص المستخرج' : 'Extracted Text'}</span>
                        <button
                          onClick={() => regenerate('image')} disabled={loading}
                          style={{
                            background: 'var(--violet-100)', border: '1px solid var(--violet-300)',
                            borderRadius: 8, padding: '.25rem .65rem',
                            color: 'var(--violet-700)', fontSize: '.72rem', fontWeight: 600,
                            cursor: 'pointer', fontFamily: 'var(--font)',
                            display: 'flex', alignItems: 'center', gap: '.3rem',
                          }}
                        >
                          {loading ? '⏳' : '✦'} {ar ? 'توليد بالذكاء الاصطناعي' : 'Generate with AI'}
                        </button>
                      </label>
                      <textarea
                        className="input" rows={4}
                        value={imageExtractedText}
                        onChange={e => setImageExtractedText(e.target.value)}
                        style={{ resize: 'vertical', fontSize: '.82rem' }}
                      />
                    </div>
                  )}
                </>
              )}

              {imageQuestions.length > 0 && (
                <div style={{
                  background: 'rgba(255,245,247,0.5)',
                  border: '1.5px solid rgba(240,124,160,.25)',
                  borderRadius: 'var(--radius)', padding: '1rem',
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '.75rem' }}>
                    <p style={{ fontWeight: 700, fontSize: '.88rem', color: 'var(--text)', margin: 0 }}>
                      {ar ? `${imageQuestions.length} سؤال مستخرج` : `${imageQuestions.length} questions extracted`}
                    </p>
                    <span style={{
                      background: 'var(--blush-100, #ffeef2)', color: 'var(--blush-600, #c03060)',
                      borderRadius: 99, padding: '.18rem .6rem', fontSize: '.7rem', fontWeight: 600,
                    }}>✓ {ar ? 'جاهز' : 'Ready'}</span>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '.5rem', maxHeight: 200, overflowY: 'auto' }}>
                    {imageQuestions.map((q, i) => (
                      <div key={q.id} style={{
                        background: 'rgba(255,255,255,0.7)', borderRadius: 10,
                        padding: '.6rem .8rem', border: '1px solid var(--border)',
                      }}>
                        <p style={{ margin: '0 0 .2rem', fontSize: '.83rem', fontWeight: 600, color: 'var(--text)' }}>
                          Q{i + 1}: {q.questionText}
                        </p>
                        <p style={{ margin: 0, fontSize: '.75rem', color: 'var(--muted2)' }}>
                          {q.options.join(' · ')}
                        </p>
                      </div>
                    ))}
                  </div>
                  <button className="btn btn-primary" onClick={() => addAll('image')}
                    style={{ width: '100%', marginTop: '.75rem', justifyContent: 'center' }}>
                    ✓ {ar ? 'إضافة جميع الأسئلة' : 'Add All Questions'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* ── Footer ── */}
        <div style={{
          display: 'flex', gap: '.6rem', justifyContent: 'flex-end',
          padding: '1rem 1.5rem',
          borderTop: '1px solid var(--border)',
          background: 'rgba(197,212,254,0.06)',
        }}>
          <button className="btn btn-ghost" onClick={() => { resetForm(); onClose(); }}>
            {ar ? 'إلغاء' : 'Cancel'}
          </button>
          {tab === 'manual' && (
            <button className="btn btn-primary" onClick={addManualQuestion} disabled={loading}>
              <span>✦</span> {ar ? 'إضافة السؤال' : 'Add Question'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
