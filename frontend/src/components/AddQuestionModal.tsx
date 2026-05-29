import { useState, useRef, ChangeEvent } from 'react';
import axios from 'axios';
import { useLang } from '../context/LangContext';
import { useT } from '../i18n/translations';
import { quizApi } from '../services/api';
import type { Question } from '../types';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import {
  faWandMagicSparkles, faPen, faFileLines, faImage,
  faXmark, faCheck, faGear, faBars,
  faArrowUpFromBracket, faLightbulb,
  faFolderOpen, faHourglassHalf, faPlus, faTrash,
} from '@fortawesome/free-solid-svg-icons';
import { serializeCorrectAnswers, normalizeImageUrl } from '../utils/answers';

interface AddQuestionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAdd: (question: Question) => void;
  questionCount: number;
}

type Tab          = 'manual' | 'file' | 'image';
type QuestionType = 'mcq' | 'truefalse';

const TAB_CONFIG: Record<Tab, { icon: IconDefinition; labelEn: string; labelAr: string; color: string }> = {
  manual: { icon: faPen,       labelEn: 'Manual', labelAr: 'يدوي', color: 'var(--violet-600)' },
  file:   { icon: faFileLines, labelEn: 'File',   labelAr: 'ملف',  color: 'var(--sky-600)'    },
  image:  { icon: faImage,     labelEn: 'Image',  labelAr: 'صورة', color: 'var(--blush-500, #e0507c)' },
};

const TF_EN = ['True', 'False'];
const TF_AR = ['صح',   'خطأ'];

export default function AddQuestionModal({ isOpen, onClose, onAdd, questionCount }: AddQuestionModalProps) {
  const { lang, isRtl } = useLang();
  const tr = useT(lang);
  const ar = lang === 'ar';
  const fileInputRef  = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  const [tab,   setTab]   = useState<Tab>('manual');
  const [qType, setQType] = useState<QuestionType>('mcq');
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState('');

  // Manual
  const [manualQuestion,       setManualQuestion]       = useState('');
  const [manualOptions,        setManualOptions]        = useState(['', '', '', '']);
  const [manualCorrects,       setManualCorrects]       = useState<number[]>([0]); // indices
  const [manualExplanation,    setManualExplanation]    = useState('');
  const [manualImageUrl,       setManualImageUrl]       = useState('');   // server URL (persisted)
  const [manualPreviewUrl,     setManualPreviewUrl]     = useState('');   // blob URL (display only)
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

  const tfOpts = ar ? TF_AR : TF_EN;

  const MAX_OPTIONS = 8;
  const MIN_OPTIONS = 2;

  const handleTypeChange = (type: QuestionType) => {
    setQType(type);
    setManualCorrects([0]);
    setManualOptions(type === 'truefalse' ? ['', ''] : ['', '', '', '']);
    setError('');
  };

  const addOption = () => {
    if (manualOptions.length >= MAX_OPTIONS) return;
    setManualOptions(prev => [...prev, '']);
  };

  const removeOption = (idx: number) => {
    if (manualOptions.length <= MIN_OPTIONS) return;
    setManualOptions(prev => prev.filter((_, j) => j !== idx));
    setManualCorrects(prev =>
      prev.filter(i => i !== idx).map(i => (i > idx ? i - 1 : i))
    );
  };

  const toggleCorrect = (idx: number) => {
    setManualCorrects(prev =>
      prev.includes(idx) ? prev.filter(i => i !== idx) : [...prev, idx]
    );
  };

  const mapQuestions = (rawQs: any[], offset = 0): Question[] =>
    rawQs.map((q, i) => ({
      id: -(questionCount + offset + i + 1),
      questionText: q.questionText,
      options: q.options,
      correctAnswer: q.correctAnswer,
      explanation: q.explanation,
      orderIndex: questionCount + offset + i,
    }));

  const isPdf = (f: File) =>
    f.name.toLowerCase().endsWith('.pdf') || f.type === 'application/pdf';

  const extractAndParse = async (
    f: File,
    setExtracting: (v: boolean) => void,
    setExtractedText: (v: string | null) => void,
    setQuestions: (v: Question[]) => void,
  ) => {
    setExtracting(true); setExtractedText(null); setQuestions([]); setError('');
    try {
      if (isPdf(f)) {
        const fd = new FormData(); fd.append('file', f);
        const res = await quizApi.extractFromFile(fd);
        if (res.extractedText) setExtractedText(res.extractedText);
        setQuestions(mapQuestions(res.questions ?? []));
        return;
      }
      const { extractTextFromFile } = await import('../utils/extraction');
      const { text } = await extractTextFromFile(f);
      setExtractedText(text);
      const response = await quizApi.extractQuestions({ content: text });
      setQuestions(mapQuestions(response.questions));
    } catch (err) {
      try {
        const fd = new FormData(); fd.append('file', f);
        const res = await quizApi.extractFromFile(fd);
        if (res.extractedText) setExtractedText(res.extractedText);
        setQuestions(mapQuestions(res.questions ?? []));
      } catch (inner) {
        setError(axios.isAxiosError(inner)
          ? inner.response?.data?.message || (ar ? 'فشل استخراج الأسئلة' : 'Extraction failed')
          : (ar ? 'حدث خطأ في الاستخراج' : 'An error occurred during extraction'));
      }
    } finally { setExtracting(false); }
  };

  const handleFileSelect = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] ?? null; if (e.target) e.target.value = '';
    if (!f) return; setFileData(f);
    extractAndParse(f, setFileExtracting, setFileExtractedText, setFileQuestions);
  };

  const handleImageSelect = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] ?? null; if (e.target) e.target.value = '';
    if (!f) return; setImageData(f);
    extractAndParse(f, setImageExtracting, setImageExtractedText, setImageQuestions);
  };

  const handleFileDrop = (e: React.DragEvent) => {
    e.preventDefault(); setFileDragOver(false);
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
    qs.forEach(q => onAdd(q)); resetForm(); onClose();
  };

  const addManualQuestion = () => {
    // Block submission if image upload is still in progress — imageUrl would be null
    if (manualImageUploading) {
      setError(ar ? 'يرجى الانتظار حتى يكتمل رفع الصورة.' : 'Please wait for the image to finish uploading.');
      return;
    }
    if (!manualQuestion.trim()) {
      setError(ar ? 'نص السؤال مطلوب.' : 'Question text is required.'); return;
    }
    const opts = qType === 'truefalse' ? tfOpts : manualOptions.map(o => o.trim());
    if (qType === 'mcq') {
      if (opts.some(o => !o)) { setError(ar ? 'لا يمكن أن يكون نص الخيار فارغاً.' : 'Option text cannot be empty.'); return; }
      const unique = new Set(opts.map(o => o.toLowerCase()));
      if (unique.size < opts.length) { setError(ar ? 'الخيارات المكررة غير مسموحة.' : 'Duplicate options are not allowed.'); return; }
    }
    if (manualCorrects.length === 0) {
      setError(ar ? 'يرجى تحديد إجابة صحيحة واحدة على الأقل.' : 'Please select at least one correct answer.'); return;
    }
    const selectedOpts = manualCorrects.map(i => opts[i]).filter(Boolean);
    if (selectedOpts.length === 0) {
      setError(ar ? 'الإجابة الصحيحة المحددة غير صالحة.' : 'Selected correct answer is invalid.'); return;
    }
    onAdd({
      id: -(questionCount + 1),
      questionText: manualQuestion.trim(),
      options: opts,
      correctAnswer: serializeCorrectAnswers(selectedOpts),
      explanation: manualExplanation.trim(),
      orderIndex: questionCount,
      imageUrl: manualImageUrl.trim() || null,
    });
    resetForm(); onClose();
  };

  const resetForm = () => {
    setManualQuestion(''); setManualOptions(['', '', '', '']); setManualCorrects([0]);
    setManualExplanation('');
    if (manualPreviewUrl) URL.revokeObjectURL(manualPreviewUrl);
    setManualImageUrl(''); setManualPreviewUrl(''); setManualImageFile(null);
    setManualImageUploading(false); setQType('mcq');
    setFileData(null); setFileExtractedText(null); setFileQuestions([]);
    setImageData(null); setImageExtractedText(null); setImageQuestions([]);
    setError(''); setTab('manual');
  };

  void manualImageFile;

  if (!isOpen) return null;

  return (
    <>
      <style>{`
        .aqm-ta { resize: vertical; min-height: 90px; width: 100%; box-sizing: border-box; direction: inherit; }
      `}</style>

      <div className="modal-overlay">
        <div
          className="modal-panel"
          style={{
            width: '100%', maxWidth: 600,
            margin: 'auto', flexShrink: 0,
            direction: isRtl ? 'rtl' : 'ltr',
            display: 'flex', flexDirection: 'column',
          }}
        >

          {/* Header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            padding: '1.25rem 1.5rem 1rem', borderBottom: '1px solid var(--border)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '.65rem' }}>
              <div className="icon-box-brand md">
                <FontAwesomeIcon icon={faWandMagicSparkles} />
              </div>
              <div>
                <h2 style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text)', margin: 0 }}>
                  {ar ? 'إضافة سؤال' : 'Add Question'}
                </h2>
                <p style={{ fontSize: '.72rem', color: 'var(--muted2)', margin: 0 }}>
                  {ar ? `السؤال رقم ${questionCount + 1}` : `Question #${questionCount + 1}`}
                </p>
              </div>
            </div>
            <button className="modal-close-btn" onClick={onClose}>
              <FontAwesomeIcon icon={faXmark} />
            </button>
          </div>

          {/* Tabs */}
          <div style={{ display: 'flex', borderBottom: '1px solid var(--border)',
            padding: '0 1.5rem', background: 'rgba(197,212,254,0.06)' }}>
            {(Object.keys(TAB_CONFIG) as Tab[]).map(t => {
              const c = TAB_CONFIG[t]; const active = tab === t;
              return (
                <button key={t} onClick={() => { setTab(t); setError(''); }} style={{
                  display: 'flex', alignItems: 'center', gap: '.35rem',
                  padding: '.75rem 1rem', background: 'none', border: 'none',
                  borderBottom: active ? `2.5px solid ${c.color}` : '2.5px solid transparent',
                  marginBottom: -1, color: active ? c.color : 'var(--muted)',
                  fontFamily: 'var(--font)', fontSize: '.85rem', fontWeight: active ? 700 : 500,
                  cursor: 'pointer', transition: 'all .18s', whiteSpace: 'nowrap',
                }}>
                  <FontAwesomeIcon icon={c.icon} />
                  {ar ? c.labelAr : c.labelEn}
                </button>
              );
            })}
          </div>

          {/* Body */}
          <div style={{ padding: '1.25rem 1.5rem', flex: 1 }}>
            {error && <div className="alert alert-error" style={{ marginBottom: '1rem' }}>{error}</div>}

            {/* MANUAL TAB */}
            {tab === 'manual' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '.9rem' }}>

                {/* ── Question Type Switcher ── */}
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="label" style={{ display: 'flex', alignItems: 'center', gap: '.35rem', marginBottom: '.5rem' }}>
                    <span style={{ color: 'var(--violet-500)' }}><FontAwesomeIcon icon={faGear} /></span>
                    {ar ? 'نوع السؤال' : 'Question Type'}
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '.5rem' }}>

                    {/* MCQ card */}
                    <button
                      type="button"
                      className={`aqm-type-card${qType === 'mcq' ? ' sel-violet' : ''}`}
                      onClick={() => handleTypeChange('mcq')}
                    >
                      <div style={{
                        width: 36, height: 36, borderRadius: 9, flexShrink: 0,
                        background: qType === 'mcq' ? 'var(--primary)' : 'var(--primary-subtle)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontSize: '.9rem', transition: 'all .18s',
                      }}>
                        <span style={{ color: qType === 'mcq' ? 'white' : 'var(--primary)', fontWeight: 800 }}>
                          <FontAwesomeIcon icon={qType === 'mcq' ? faCheck : faBars} />
                        </span>
                      </div>
                      <div style={{ textAlign: isRtl ? 'right' : 'left' }}>
                        <p style={{ margin: 0, fontWeight: 700, fontSize: '.85rem',
                          color: qType === 'mcq' ? 'var(--primary-active)' : 'var(--text)' }}>
                          {ar ? 'اختيار من متعدد' : 'Multiple Choice'}
                        </p>
                        <p style={{ margin: 0, fontSize: '.7rem', color: 'var(--muted2)' }}>
                          {ar ? '2-8 خيارات' : '2–8 options'}
                        </p>
                      </div>
                    </button>

                    {/* True/False card */}
                    <button
                      type="button"
                      className={`aqm-type-card${qType === 'truefalse' ? ' sel-sky' : ''}`}
                      onClick={() => handleTypeChange('truefalse')}
                    >
                      <div style={{
                        width: 36, height: 36, borderRadius: 9, flexShrink: 0,
                        background: qType === 'truefalse' ? 'var(--sky-600)' : 'var(--sky-100)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        transition: 'all .18s',
                      }}>
                        <span style={{ color: qType === 'truefalse' ? 'white' : 'var(--sky-600)',
                          fontWeight: 900, fontSize: '.75rem' }}>T/F</span>
                      </div>
                      <div style={{ textAlign: isRtl ? 'right' : 'left' }}>
                        <p style={{ margin: 0, fontWeight: 700, fontSize: '.85rem',
                          color: qType === 'truefalse' ? 'var(--sky-700)' : 'var(--text)' }}>
                          {ar ? 'صح أو خطأ' : 'True / False'}
                        </p>
                        <p style={{ margin: 0, fontSize: '.7rem', color: 'var(--muted2)' }}>
                          {ar ? 'خيارين فقط' : '2 options only'}
                        </p>
                      </div>
                    </button>
                  </div>
                </div>

                {/* Question text */}
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="label" style={{ display: 'flex', alignItems: 'center', gap: '.35rem' }}>
                    <span style={{ color: 'var(--violet-500)' }}><FontAwesomeIcon icon={faPen} /></span>
                    {ar ? 'نص السؤال' : 'Question Text'}
                  </label>
                  <textarea className="input aqm-ta"
                    value={manualQuestion}
                    onChange={e => setManualQuestion(e.target.value)}
                    placeholder={ar ? 'اكتب السؤال…' : 'Enter question…'} />
                </div>

                {/* Question image */}
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="label" style={{ display: 'flex', alignItems: 'center', gap: '.35rem' }}>
                    <span style={{ color: 'var(--sky-500)' }}><FontAwesomeIcon icon={faImage} /></span>
                    {ar ? 'صورة السؤال (اختياري)' : 'Question Image (optional)'}
                  </label>
                  <input id="manual-image-input" type="file" accept="image/png,image/jpeg,image/webp,image/gif" style={{ display: 'none' }}
                    onChange={async e => {
                      const f = e.target.files?.[0] ?? null;
                      e.target.value = '';
                      if (!f) return;
                      const ALLOWED = ['image/png','image/jpeg','image/webp','image/gif'];
                      if (!ALLOWED.includes(f.type)) {
                        setError(ar ? 'نوع الملف غير مدعوم. الأنواع المسموح بها: PNG، JPG، WEBP، GIF.' : 'Unsupported file type. Allowed: PNG, JPG, WEBP, GIF.');
                        return;
                      }
                      if (f.size > 10 * 1024 * 1024) {
                        setError(ar ? 'حجم الملف يتجاوز الحد الأقصى (10 ميغابايت).' : 'File too large. Maximum 10 MB.');
                        return;
                      }
                      // Show blob URL immediately — no network needed, 100% reliable
                      if (manualPreviewUrl) URL.revokeObjectURL(manualPreviewUrl);
                      const blobUrl = URL.createObjectURL(f);
                      setManualPreviewUrl(blobUrl);
                      setManualImageFile(f); setManualImageUploading(true); setError('');
                      try {
                        const res = await quizApi.uploadQuestionImage(f);
                        setManualImageUrl(res.url); // server URL for persistence
                      } catch (err: unknown) {
                        const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
                        setError(msg ?? (ar ? 'فشل رفع الصورة. حاول مرة أخرى.' : 'Image upload failed. Please try again.'));
                        URL.revokeObjectURL(blobUrl);
                        setManualPreviewUrl(''); setManualImageFile(null); setManualImageUrl('');
                      } finally { setManualImageUploading(false); }
                    }} />
                  {!manualPreviewUrl && !manualImageUrl ? (
                    <button type="button" className="btn btn-soft"
                      onClick={() => document.getElementById('manual-image-input')?.click()}
                      disabled={manualImageUploading}
                      style={{ fontSize: '.82rem', padding: '.45rem .9rem', width: '100%', justifyContent: 'center',
                        display: 'flex', alignItems: 'center', gap: '.4rem' }}>
                      {manualImageUploading
                        ? <><FontAwesomeIcon icon={faHourglassHalf} /> {ar ? 'جاري الرفع…' : 'Uploading…'}</>
                        : <><FontAwesomeIcon icon={faArrowUpFromBracket} /> {ar ? 'اختيار صورة' : 'Choose image'}</>}
                    </button>
                  ) : (
                    <div style={{ display: 'flex', gap: '.75rem', alignItems: 'flex-start' }}>
                      <div style={{ width: 120, height: 80, borderRadius: 10, overflow: 'hidden',
                        border: '1.5px solid var(--border2)', flexShrink: 0,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        background: 'var(--surface2)', position: 'relative' }}>
                        {/* Use blob URL first (100% reliable), fall back to normalized server URL */}
                        <img
                          src={manualPreviewUrl || normalizeImageUrl(manualImageUrl) || ''}
                          alt="preview"
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                          onError={e => {
                            const img = e.target as HTMLImageElement;
                            img.style.display = 'none';
                            const msg = img.nextElementSibling as HTMLElement | null;
                            if (msg) msg.style.display = 'flex';
                          }} />
                        <span style={{ display: 'none', fontSize: '.72rem', color: 'var(--muted2)',
                          fontStyle: 'italic', textAlign: 'center', padding: '.25rem',
                          alignItems: 'center', justifyContent: 'center', position: 'absolute', inset: 0 }}>
                          {ar ? 'تعذّر تحميل الصورة.' : 'Unable to preview image.'}
                        </span>
                        {manualImageUploading && (
                          <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,.35)',
                            display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 10 }}>
                            <FontAwesomeIcon icon={faHourglassHalf} style={{ color: 'white', fontSize: '1.2rem' }} />
                          </div>
                        )}
                      </div>
                      <button onClick={() => {
                        if (manualPreviewUrl) URL.revokeObjectURL(manualPreviewUrl);
                        setManualPreviewUrl(''); setManualImageUrl(''); setManualImageFile(null);
                      }}
                        style={{ background: 'var(--blush-100,#ffeef2)', border: '1px solid rgba(240,124,160,.3)',
                          borderRadius: 8, padding: '.35rem .7rem', color: 'var(--blush-600,#c03060)',
                          fontSize: '.78rem', cursor: 'pointer', fontFamily: 'var(--font)', fontWeight: 500,
                          display: 'inline-flex', alignItems: 'center', gap: '.3rem' }}>
                        <FontAwesomeIcon icon={faXmark} /> {ar ? 'إزالة' : 'Remove'}
                      </button>
                    </div>
                  )}
                </div>

                {/* Options */}
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="label" style={{ display: 'flex', alignItems: 'center', gap: '.35rem' }}>
                    <span style={{ color: 'var(--sky-500)' }}>≡</span>
                    {ar ? 'الخيارات' : 'Options'}
                  </label>

                  {/* TRUE / FALSE big click buttons */}
                  {qType === 'truefalse' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '.5rem' }}>
                      {tfOpts.map((opt, i) => {
                        const sel = manualCorrects.includes(i);
                        return (
                          <button
                            key={i}
                            type="button"
                            className={`tf-answer-btn${sel ? (i === 0 ? ' sel-true' : ' sel-false') : ''}`}
                            onClick={() => setManualCorrects([i])}
                            style={{ flexDirection: isRtl ? 'row-reverse' : 'row' }}
                          >
                            <div className="tf-disc">
                              <span style={{ color: 'white', fontWeight: 900, fontSize: '1.15rem' }}>
                                <FontAwesomeIcon icon={i === 0 ? faCheck : faXmark} />
                              </span>
                            </div>
                            <span style={{
                              fontWeight: 700, fontSize: '1rem', flex: 1,
                              color: sel ? (i === 0 ? 'var(--tf-true)' : 'var(--tf-false)') : 'var(--text)',
                              textAlign: isRtl ? 'right' : 'left',
                            }}>
                              {opt}
                            </span>
                            {sel && <span className="tf-badge">{ar ? 'الإجابة الصحيحة' : 'Correct Answer'}</span>}
                          </button>
                        );
                      })}
                      <p style={{ fontSize: '.72rem', color: 'var(--muted2)', marginTop: '.15rem',
                        textAlign: isRtl ? 'right' : 'left' }}>
                        {ar ? 'انقر على الخيار لتحديد الإجابة الصحيحة' : 'Click an option to mark it as correct'}
                      </p>
                    </div>
                  )}

                  {/* MCQ — dynamic options, multi-correct checkboxes */}
                  {qType === 'mcq' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '.45rem' }}>
                      {manualOptions.map((opt, i) => {
                        const isCorrect = manualCorrects.includes(i);
                        return (
                          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '.5rem' }}>
                            {/* Toggle-correct badge */}
                            <div
                              title={ar ? 'انقر للتبديل كإجابة صحيحة' : 'Click to toggle as correct'}
                              style={{
                                width: 28, height: 28, borderRadius: 8, flexShrink: 0,
                                background: isCorrect ? 'var(--violet-500)' : 'var(--violet-100)',
                                color: isCorrect ? 'white' : 'var(--violet-600)',
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                fontSize: '.75rem', fontWeight: 700, cursor: 'pointer',
                                border: `1.5px solid ${isCorrect ? 'var(--violet-500)' : 'var(--border)'}`,
                                transition: 'all .15s', userSelect: 'none',
                              }}
                              onClick={() => toggleCorrect(i)}>
                              {isCorrect ? <FontAwesomeIcon icon={faCheck} /> : String.fromCharCode(65 + i)}
                            </div>

                            {/* Option text input */}
                            <input className="input" type="text" value={opt}
                              onChange={e => { const n = [...manualOptions]; n[i] = e.target.value; setManualOptions(n); }}
                              placeholder={`${ar ? 'خيار' : 'Option'} ${i + 1}`}
                              style={{ marginBottom: 0, flex: 1 }} />

                            {/* ✓ label */}
                            {isCorrect && (
                              <span style={{ fontSize: '.7rem', color: 'var(--success)', fontWeight: 700,
                                whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: '.2rem' }}>
                                <FontAwesomeIcon icon={faCheck} /> {ar ? 'صحيح' : 'Correct'}
                              </span>
                            )}

                            {/* Remove button — only when above minimum */}
                            {manualOptions.length > MIN_OPTIONS && (
                              <button
                                type="button"
                                title={ar ? 'حذف الخيار' : 'Remove option'}
                                onClick={() => removeOption(i)}
                                style={{
                                  background: 'none', border: 'none', cursor: 'pointer',
                                  color: 'var(--text-muted, var(--muted2))', padding: '.2rem',
                                  display: 'flex', alignItems: 'center', flexShrink: 0,
                                }}>
                                <FontAwesomeIcon icon={faTrash} style={{ fontSize: '.75rem' }} />
                              </button>
                            )}
                          </div>
                        );
                      })}

                      {/* Add option button */}
                      {manualOptions.length < MAX_OPTIONS && (
                        <button
                          type="button"
                          onClick={addOption}
                          style={{
                            marginTop: '.2rem', background: 'none',
                            border: '1.5px dashed var(--border)', borderRadius: 8,
                            padding: '.4rem .75rem', cursor: 'pointer', color: 'var(--primary)',
                            fontSize: '.8rem', fontFamily: 'var(--font)', fontWeight: 600,
                            display: 'inline-flex', alignItems: 'center', gap: '.35rem',
                            transition: 'all .15s',
                          }}>
                          <FontAwesomeIcon icon={faPlus} /> {ar ? 'إضافة خيار' : 'Add Option'}
                        </button>
                      )}
                      {manualOptions.length >= MAX_OPTIONS && (
                        <p style={{ fontSize: '.72rem', color: 'var(--muted2)', margin: 0 }}>
                          {ar ? 'وصلت للحد الأقصى للخيارات.' : 'You have reached the maximum number of allowed options.'}
                        </p>
                      )}

                      <p style={{ fontSize: '.72rem', color: 'var(--muted2)', marginTop: '.2rem',
                        textAlign: isRtl ? 'right' : 'left' }}>
                        {ar
                          ? 'انقر على الحرف لتحديد / إلغاء تحديد الإجابة الصحيحة. يمكن اختيار إجابات متعددة.'
                          : 'Click a letter to toggle correct answer. Multiple selections allowed.'}
                      </p>
                    </div>
                  )}
                </div>

                {/* Explanation */}
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="label" style={{ display: 'flex', alignItems: 'center', gap: '.35rem' }}>
                    <span style={{ color: 'var(--blush-400,#f07ca0)' }}><FontAwesomeIcon icon={faLightbulb} /></span>
                    {ar ? 'التوضيح (اختياري)' : 'Explanation (optional)'}
                  </label>
                  <input className="input" type="text"
                    value={manualExplanation}
                    onChange={e => setManualExplanation(e.target.value)}
                    placeholder={ar ? 'شرح الإجابة…' : 'Explain the answer…'} />
                </div>
              </div>
            )}

            {/* FILE TAB */}
            {tab === 'file' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <input ref={fileInputRef} type="file" accept=".pdf,.doc,.docx,.txt"
                  onChange={handleFileSelect} style={{ display: 'none' }} />
                {!fileData ? (
                  <div onDragOver={e => { e.preventDefault(); setFileDragOver(true); }}
                    onDragLeave={() => setFileDragOver(false)} onDrop={handleFileDrop}
                    onClick={() => fileInputRef.current?.click()} style={{
                      border: `2px dashed ${fileDragOver ? 'var(--sky-500)' : 'var(--border2)'}`,
                      borderRadius: 'var(--radius-lg)', padding: '2.5rem 1.5rem',
                      textAlign: 'center', cursor: 'pointer',
                      background: fileDragOver ? 'var(--sky-50)' : 'var(--bg-primary)',
                      transition: 'all .2s',
                    }}>
                    <div style={{ fontSize: '2.2rem', marginBottom: '.6rem' }}>
                      <FontAwesomeIcon icon={fileDragOver ? faFolderOpen : faFileLines} />
                    </div>
                    <p style={{ fontWeight: 600, color: 'var(--text)', marginBottom: '.25rem', fontSize: '.9rem' }}>
                      {ar ? 'اسحب الملف أو انقر للاختيار' : 'Drag & drop or click to browse'}
                    </p>
                    <p style={{ fontSize: '.78rem', color: 'var(--muted2)' }}>PDF · DOCX · TXT</p>
                  </div>
                ) : (
                  <>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '.6rem',
                      background: 'var(--sky-50)', border: '1.5px solid var(--sky-200)',
                      borderRadius: 'var(--radius)', padding: '.7rem 1rem' }}>
                      <span style={{ fontSize: '1.3rem' }}><FontAwesomeIcon icon={faFileLines} /></span>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <p style={{ fontWeight: 600, fontSize: '.85rem', color: 'var(--text)', margin: 0,
                          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{fileData.name}</p>
                        <p style={{ fontSize: '.72rem', color: 'var(--muted2)', margin: 0 }}>
                          {(fileData.size / 1024).toFixed(0)} KB
                          {fileExtracting && <span style={{ marginInlineStart: '.4rem', color: 'var(--muted)' }}>· {ar ? 'جارٍ الاستخراج…' : 'extracting…'}</span>}
                          {fileExtractedText && !fileExtracting && <span style={{ marginInlineStart: '.4rem', color: 'var(--success)' }}>· {ar ? 'جاهز' : 'ready'} ✓</span>}
                        </p>
                      </div>
                      <button onClick={() => { setFileData(null); setFileExtractedText(null); setFileQuestions([]); }}
                        style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted)', fontSize: '.9rem' }}>
                        <FontAwesomeIcon icon={faXmark} />
                      </button>
                    </div>
                    {fileExtractedText && !fileExtracting && (
                      <div>
                        <label className="label" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span>{ar ? 'النص المستخرج' : 'Extracted Text'}</span>
                          <button onClick={() => regenerate('file')} disabled={loading} style={{
                            background: 'var(--violet-100)', border: '1px solid var(--violet-300)',
                            borderRadius: 8, padding: '.25rem .65rem', color: 'var(--violet-700)',
                            fontSize: '.72rem', fontWeight: 600, cursor: 'pointer', fontFamily: 'var(--font)',
                            display: 'flex', alignItems: 'center', gap: '.3rem',
                          }}>
                            <FontAwesomeIcon icon={loading ? faHourglassHalf : faWandMagicSparkles} />
                            {ar ? 'توليد بالذكاء الاصطناعي' : 'Generate with AI'}
                          </button>
                        </label>
                        <textarea className="input" rows={5} value={fileExtractedText}
                          onChange={e => setFileExtractedText(e.target.value)}
                          style={{ resize: 'vertical', fontSize: '.82rem' }} />
                      </div>
                    )}
                  </>
                )}
                {fileQuestions.length > 0 && (
                  <div style={{ background: 'var(--primary-subtle)', border: '1.5px solid var(--border)',
                    borderRadius: 'var(--radius)', padding: '1rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '.75rem' }}>
                      <p style={{ fontWeight: 700, fontSize: '.88rem', color: 'var(--text)', margin: 0 }}>
                        {ar ? `${fileQuestions.length} سؤال مستخرج` : `${fileQuestions.length} questions extracted`}
                      </p>
                      <span style={{ background: 'var(--violet-100)', color: 'var(--violet-700)',
                        borderRadius: 99, padding: '.18rem .6rem', fontSize: '.7rem', fontWeight: 600,
                        display: 'inline-flex', alignItems: 'center', gap: '.25rem' }}>
                        <FontAwesomeIcon icon={faCheck} /> {ar ? 'جاهز للإضافة' : 'Ready to add'}
                      </span>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '.5rem', maxHeight: 220, overflowY: 'auto' }}>
                      {fileQuestions.map((q, i) => (
                        <div key={q.id} style={{ background: 'var(--bg-surface)', borderRadius: 10,
                          padding: '.6rem .8rem', border: '1px solid var(--border)' }}>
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
                      style={{ width: '100%', marginTop: '.75rem', justifyContent: 'center',
                        display: 'flex', alignItems: 'center', gap: '.4rem' }}>
                      <FontAwesomeIcon icon={faCheck} /> {ar ? 'إضافة جميع الأسئلة' : 'Add All Questions'}
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* IMAGE TAB */}
            {tab === 'image' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <input ref={imageInputRef} type="file" accept="image/*"
                  onChange={handleImageSelect} style={{ display: 'none' }} />
                {!imageData ? (
                  <div onClick={() => imageInputRef.current?.click()} style={{
                    border: '2px dashed var(--border2)', borderRadius: 'var(--radius-lg)',
                    padding: '2.5rem 1.5rem', textAlign: 'center', cursor: 'pointer',
                    background: 'var(--bg-primary)', transition: 'all .2s',
                  }}>
                    <div style={{ fontSize: '2.2rem', marginBottom: '.6rem' }}>
                      <FontAwesomeIcon icon={faImage} />
                    </div>
                    <p style={{ fontWeight: 600, color: 'var(--text)', marginBottom: '.25rem', fontSize: '.9rem' }}>
                      {ar ? 'انقر لرفع صورة' : 'Click to upload an image'}
                    </p>
                    <p style={{ fontSize: '.78rem', color: 'var(--muted2)' }}>PNG · JPG · WEBP</p>
                  </div>
                ) : (
                  <>
                    <div style={{ position: 'relative' }}>
                      <img src={URL.createObjectURL(imageData)} alt="preview" style={{
                        width: '100%', maxHeight: 200, objectFit: 'contain',
                        borderRadius: 'var(--radius)', border: '1.5px solid var(--border)' }} />
                      <button onClick={() => { setImageData(null); setImageExtractedText(null); setImageQuestions([]); }}
                        style={{ position: 'absolute', top: 8, right: 8, background: 'var(--bg-surface)',
                          border: '1px solid var(--border)', borderRadius: 8, width: 28, height: 28, cursor: 'pointer',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          color: 'var(--muted)', fontSize: '.8rem' }}>
                        <FontAwesomeIcon icon={faXmark} />
                      </button>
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
                          <button onClick={() => regenerate('image')} disabled={loading} style={{
                            background: 'var(--violet-100)', border: '1px solid var(--violet-300)',
                            borderRadius: 8, padding: '.25rem .65rem', color: 'var(--violet-700)',
                            fontSize: '.72rem', fontWeight: 600, cursor: 'pointer', fontFamily: 'var(--font)',
                            display: 'flex', alignItems: 'center', gap: '.3rem',
                          }}>
                            <FontAwesomeIcon icon={loading ? faHourglassHalf : faWandMagicSparkles} />
                            {ar ? 'توليد بالذكاء الاصطناعي' : 'Generate with AI'}
                          </button>
                        </label>
                        <textarea className="input" rows={4} value={imageExtractedText}
                          onChange={e => setImageExtractedText(e.target.value)}
                          style={{ resize: 'vertical', fontSize: '.82rem' }} />
                      </div>
                    )}
                  </>
                )}
                {imageQuestions.length > 0 && (
                  <div style={{ background: 'var(--blush-50, rgba(255,245,247,0.5))', border: '1.5px solid var(--blush-200, rgba(240,124,160,.25))',
                    borderRadius: 'var(--radius)', padding: '1rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '.75rem' }}>
                      <p style={{ fontWeight: 700, fontSize: '.88rem', color: 'var(--text)', margin: 0 }}>
                        {ar ? `${imageQuestions.length} سؤال مستخرج` : `${imageQuestions.length} questions extracted`}
                      </p>
                      <span style={{ background: 'var(--blush-100,#ffeef2)', color: 'var(--blush-600,#c03060)',
                        borderRadius: 99, padding: '.18rem .6rem', fontSize: '.7rem', fontWeight: 600,
                        display: 'inline-flex', alignItems: 'center', gap: '.25rem' }}>
                        <FontAwesomeIcon icon={faCheck} /> {ar ? 'جاهز' : 'Ready'}
                      </span>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '.5rem', maxHeight: 200, overflowY: 'auto' }}>
                      {imageQuestions.map((q, i) => (
                        <div key={q.id} style={{ background: 'var(--bg-surface)', borderRadius: 10,
                          padding: '.6rem .8rem', border: '1px solid var(--border)' }}>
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
                      style={{ width: '100%', marginTop: '.75rem', justifyContent: 'center',
                        display: 'flex', alignItems: 'center', gap: '.4rem' }}>
                      <FontAwesomeIcon icon={faCheck} /> {ar ? 'إضافة جميع الأسئلة' : 'Add All Questions'}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Footer */}
          <div style={{ display: 'flex', gap: '.6rem', justifyContent: 'flex-end',
            padding: '1rem 1.5rem', borderTop: '1px solid var(--border)',
            background: 'var(--primary-subtle)' }}>
            <button className="btn btn-ghost" onClick={() => { resetForm(); onClose(); }}>
              {ar ? 'إلغاء' : 'Cancel'}
            </button>
            {tab === 'manual' && (
              <button className="btn btn-primary" onClick={addManualQuestion}
                disabled={loading || manualImageUploading}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '.4rem' }}>
                {manualImageUploading
                  ? <><FontAwesomeIcon icon={faHourglassHalf} /> {ar ? 'يرفع الصورة…' : 'Uploading image…'}</>
                  : <><FontAwesomeIcon icon={faWandMagicSparkles} /> {ar ? 'إضافة السؤال' : 'Add Question'}</>}
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
