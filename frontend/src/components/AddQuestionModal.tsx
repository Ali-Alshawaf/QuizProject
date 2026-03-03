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

export default function AddQuestionModal({ isOpen, onClose, onAdd, questionCount }: AddQuestionModalProps) {
  const { lang, isRtl } = useLang();
  const tr = useT(lang);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  const [tab, setTab] = useState<Tab>('manual');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Manual mode state
  const [manualQuestion, setManualQuestion] = useState('');
  const [manualOptions, setManualOptions] = useState(['', '', '', '']);
  const [manualCorrect, setManualCorrect] = useState(0);
  const [manualExplanation, setManualExplanation] = useState('');
  const [manualImageUrl, setManualImageUrl] = useState('');
  const [manualImageUploading, setManualImageUploading] = useState(false);
  const [manualImageFile, setManualImageFile] = useState<File | null>(null);

  // File mode state
  const [fileData, setFileData] = useState<File | null>(null);
  const [fileExtractedText, setFileExtractedText] = useState<string | null>(null);
  const [fileExtracting, setFileExtracting] = useState(false);
  const [fileQuestions, setFileQuestions] = useState<Question[]>([]);

  // Image mode state
  const [imageData, setImageData] = useState<File | null>(null);
  const [imageExtractedText, setImageExtractedText] = useState<string | null>(null);
  const [imageExtracting, setImageExtracting] = useState(false);
  const [imageQuestions, setImageQuestions] = useState<Question[]>([]);


  const handleFileSelect = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] ?? null;
    // reset input so user can pick same file again later
    if (e.target) e.target.value = '';
    setFileData(f);
    setFileExtractedText(null);
    setFileQuestions([]);
    setError('');

    if (f) {
      setFileExtracting(true);
      try {
        // try local extraction first
        const { extractTextFromFile } = await import('../utils/extraction');
        const { text } = await extractTextFromFile(f);
        setFileExtractedText(text);
        // immediately parse questions from the extracted text
        const response = await quizApi.extractQuestions({ content: text });
        const newQs: Question[] = response.questions.map((q, i) => ({
          id: -(questionCount + i + 1),
          questionText: q.questionText,
          options: q.options,
          correctAnswer: q.correctAnswer,
          explanation: q.explanation,
          orderIndex: questionCount + i,
        }));
        setFileQuestions(newQs);
      } catch (err) {
        console.warn('client extraction failed, falling back to server', err);
        // fallback to old behavior
        try {
          const fd = new FormData();
          fd.append('file', f);
          const res = await quizApi.extractFromFile(fd);
          if (res.extractedText) setFileExtractedText(res.extractedText);
          const newQs: Question[] = res.questions.map((q, i) => ({
            id: -(questionCount + i + 1),
            questionText: q.questionText,
            options: q.options,
            correctAnswer: q.correctAnswer,
            explanation: q.explanation,
            orderIndex: questionCount + i,
          }));
          setFileQuestions(newQs);
        } catch (inner) {
          setError(
            axios.isAxiosError(inner)
              ? inner.response?.data?.message || 'Error extracting questions from file'
              : (lang === 'ar' ? 'حدث خطأ' : 'An error occurred')
          );
        }
      } finally {
        setFileExtracting(false);
      }
    }
  };

  const handleImageSelect = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] ?? null;
    if (e.target) e.target.value = '';
    setImageData(f);
    setImageExtractedText(null);
    setImageQuestions([]);
    setError('');

    if (f) {
      setImageExtracting(true);
      try {
        const { extractTextFromFile } = await import('../utils/extraction');
        const { text } = await extractTextFromFile(f);
        setImageExtractedText(text);
        const response = await quizApi.extractQuestions({ content: text });
        const newQs: Question[] = response.questions.map((q, i) => ({
          id: -(questionCount + i + 1),
          questionText: q.questionText,
          options: q.options,
          correctAnswer: q.correctAnswer,
          explanation: q.explanation,
          orderIndex: questionCount + i,
        }));
        setImageQuestions(newQs);
      } catch (err) {
        console.warn('client image extraction failed, falling back to server', err);
        try {
          const fd = new FormData();
          fd.append('file', f);
          const res = await quizApi.extractFromFile(fd);
          if (res.extractedText) setImageExtractedText(res.extractedText);
          const newQs: Question[] = res.questions.map((q, i) => ({
            id: -(questionCount + i + 1),
            questionText: q.questionText,
            options: q.options,
            correctAnswer: q.correctAnswer,
            explanation: q.explanation,
            orderIndex: questionCount + i,
          }));
          setImageQuestions(newQs);
        } catch (inner) {
          setError(
            axios.isAxiosError(inner)
              ? inner.response?.data?.message || 'Error extracting questions from content'
              : (lang === 'ar' ? 'حدث خطأ' : 'An error occurred')
          );
        }
      } finally {
        setImageExtracting(false);
      }
    }
  };

  const sendExtractedToAI = async (mode: 'file' | 'image') => {
    const extractedText = mode === 'file' ? fileExtractedText : imageExtractedText;
    if (!extractedText) return;
    
    setLoading(true);
    setError('');

    try {
      const response = await quizApi.extractQuestions({
        content: extractedText,
      });

      const newQuestions: Question[] = response.questions.map((q, i) => ({
        id: -(questionCount + i + 1),
        questionText: q.questionText,
        options: q.options,
        correctAnswer: q.correctAnswer,
        explanation: q.explanation,
        orderIndex: questionCount + i,
      }));

      if (mode === 'file') {
        setFileQuestions(newQuestions);
      } else {
        setImageQuestions(newQuestions);
      }
    } catch (err) {
      setError(
        axios.isAxiosError(err)
          ? err.response?.data?.message || 'Error extracting questions from content'
          : (lang === 'ar' ? 'حدث خطأ' : 'An error occurred')
      );
    } finally {
      setLoading(false);
    }
  };

  const addMultipleQuestions = (mode: 'file' | 'image') => {
    const questions = mode === 'file' ? fileQuestions : imageQuestions;
    if (questions.length === 0) return;

    questions.forEach(q => onAdd(q));
    resetForm();
    onClose();
  };

  const addManualQuestion = () => {
    if (!manualQuestion.trim()) {
      setError(lang === 'ar' ? 'أدخل نص السؤال' : 'Enter question text');
      return;
    }

    if (manualOptions.some(o => !o.trim())) {
      setError(lang === 'ar' ? 'أكمل جميع الخيارات' : 'Complete all options');
      return;
    }

    const newQuestion: Question = {
      id: -(questionCount + 1),
      questionText: manualQuestion.trim(),
      options: manualOptions.map(o => o.trim()),
      correctAnswer: manualOptions[manualCorrect].trim(),
      explanation: manualExplanation.trim(),
      orderIndex: questionCount,
      imageUrl: manualImageUrl.trim() || null,
    };

    onAdd(newQuestion);
    resetForm();
    onClose();
  };

  const resetForm = () => {
    setManualQuestion('');
    setManualOptions(['', '', '', '']);
    setManualCorrect(0);
    setManualExplanation('');
    setManualImageUrl('');
    setFileData(null);
    setFileExtractedText(null);
    setFileQuestions([]);
    setImageData(null);
    setImageExtractedText(null);
    setImageQuestions([]);
    setError('');
    setTab('manual');
    setManualImageUploading(false);
    setManualImageFile(null);
  };

  if (!isOpen) return null;

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(0,0,0,0.5)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 1000,
    }}>
      <div className="card" style={{
        width: '90%',
        maxWidth: '600px',
        maxHeight: '90vh',
        overflowY: 'auto',
        padding: '1.5rem',
        direction: isRtl ? 'rtl' : 'ltr',
      }}>
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
          <h2>{lang === 'ar' ? 'إضافة سؤال' : 'Add Question'}</h2>
          <button
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              fontSize: '1.5rem',
              cursor: 'pointer',
              padding: 0,
            }}
          >
            ✕
          </button>
        </div>

        {/* Tabs */}
        <div style={{
          display: 'flex',
          gap: '0.5rem',
          marginBottom: '1.5rem',
          borderBottom: '1px solid var(--border)',
        }}>
          {(['manual', 'file', 'image'] as Tab[]).map(t => (
            <button
              key={t}
              onClick={() => { setTab(t); setError(''); }}
              style={{
                padding: '0.5rem 1rem',
                background: t === tab ? 'var(--bg-hover)' : 'transparent',
                border: t === tab ? '2px solid var(--primary)' : 'none',
                borderRadius: '4px 4px 0 0',
                cursor: 'pointer',
                fontWeight: t === tab ? 600 : 400,
              }}
            >
              {t === 'manual' && (lang === 'ar' ? 'يدوي' : 'Manual')}
              {t === 'file' && (lang === 'ar' ? 'ملف' : 'File')}
              {t === 'image' && (lang === 'ar' ? 'صورة' : 'Image')}
            </button>
          ))}
        </div>

        {error && <div className="alert alert-error" style={{ marginBottom: '1rem' }}>{error}</div>}

        {/* Manual Tab */}
        {tab === 'manual' && (
          <div>
            <div className="field" style={{ marginBottom: '1rem' }}>
              <label className="label">{lang === 'ar' ? 'نص السؤال' : 'Question Text'}</label>
              <textarea
                className="input"
                rows={3}
                style={{ resize: 'vertical' }}
                value={manualQuestion}
                onChange={e => setManualQuestion(e.target.value)}
                placeholder={lang === 'ar' ? 'اكتب السؤال...' : 'Enter question...'}
              />
            </div>

            <div className="field" style={{ marginBottom: '1rem' }}>
              <label className="label">
                {lang === 'ar' ? 'صورة السؤال (اختياري)' : 'Question image (optional)'}
              </label>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '.6rem' }}>
                <div>
                  <input
                    id="manual-image-input"
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={async e => {
                      const file = e.target.files?.[0] ?? null;
                      if (!file) return;
                      setManualImageFile(file);
                      setManualImageUploading(true);
                      try {
                        const res = await quizApi.uploadQuestionImage(file);
                        setManualImageUrl(res.url);
                      } catch (err) {
                        console.error(err);
                        setError(lang === 'ar' ? 'فشل رفع الصورة' : 'Failed to upload image');
                        setManualImageFile(null);
                        setManualImageUrl('');
                      } finally {
                        setManualImageUploading(false);
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="btn btn-soft"
                    onClick={() => document.getElementById('manual-image-input')?.click()}
                    disabled={manualImageUploading}
                    style={{ fontSize: '.85rem', padding: '.45rem .9rem' }}
                  >
                    {manualImageUploading
                      ? (lang === 'ar' ? 'جاري رفع الصورة...' : 'Uploading image...')
                      : (lang === 'ar' ? 'اختيار صورة من الجهاز' : 'Choose image from device')}
                  </button>
                </div>
                {manualImageUrl && !manualImageUploading && (
                  <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
                    <div style={{
                      width: 200,
                      height: 130,
                      borderRadius: 10,
                      overflow: 'hidden',
                      border: '1px solid var(--border2)',
                      background: 'var(--surface2)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}>
                      <img
                        src={manualImageUrl}
                        alt={lang === 'ar' ? 'معاينة الصورة' : 'Image preview'}
                        style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="field" style={{ marginBottom: '1rem' }}>
              <label className="label">{lang === 'ar' ? 'الخيارات' : 'Options'}</label>
              {manualOptions.map((opt, i) => (
                <input
                  key={i}
                  className="input"
                  type="text"
                  value={opt}
                  onChange={e => {
                    const newOpts = [...manualOptions];
                    newOpts[i] = e.target.value;
                    setManualOptions(newOpts);
                  }}
                  placeholder={`${lang === 'ar' ? 'خيار' : 'Option'} ${i + 1}`}
                  style={{ marginBottom: '0.5rem' }}
                />
              ))}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
              <div className="field">
                <label className="label">{lang === 'ar' ? 'الإجابة الصحيحة' : 'Correct Answer'}</label>
                <select
                  className="input"
                  value={manualCorrect}
                  onChange={e => setManualCorrect(Number(e.target.value))}
                >
                  {manualOptions.map((opt, i) => (
                    <option key={i} value={i}>
                      {opt || `Option ${i + 1}`}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label className="label">{lang === 'ar' ? 'التوضيح' : 'Explanation'}</label>
                <input
                  className="input"
                  type="text"
                  value={manualExplanation}
                  onChange={e => setManualExplanation(e.target.value)}
                  placeholder={lang === 'ar' ? 'شرح الإجابة...' : 'Explain the answer...'}
                />
              </div>
            </div>
          </div>
        )}

        {/* File Tab */}
        {tab === 'file' && (
          <div>
            <div style={{ marginBottom: '1.5rem' }}>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.doc,.docx,.txt"
                onChange={handleFileSelect}
                style={{ display: 'none' }}
              />
              <button
                className="btn btn-soft"
                onClick={() => fileInputRef.current?.click()}
                style={{ width: '100%' }}
                disabled={fileExtracting}
              >
                {fileExtracting ? '⏳ Extracting...' : '📄 Upload File (PDF, DOC, TXT)'}
              </button>
            </div>

            {fileData && (
              <div style={{ marginBottom: '1rem', padding: '1rem', backgroundColor: 'var(--bg-alt)', borderRadius: '4px' }}>
                <p style={{ margin: 0, fontSize: '0.9rem', fontWeight: 600 }}>
                  {lang === 'ar' ? 'الملف:' : 'File:'} {fileData.name}
                </p>
              </div>
            )}

            {fileExtractedText && (
              <div style={{ marginBottom: '1.5rem' }}>
                <label className="label">{lang === 'ar' ? 'النص المستخرج' : 'Extracted Text'}</label>
                <textarea
                  className="input"
                  rows={6}
                  value={fileExtractedText}
                  onChange={e => setFileExtractedText(e.target.value)}
                  style={{ resize: 'vertical', marginBottom: '1rem' }}
                />
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button
                    className="btn btn-primary"
                    onClick={() => sendExtractedToAI('file')}
                    disabled={loading}
                    style={{ flex: 1 }}
                  >
                    {loading ? '⏳ Generating...' : '🤖 Generate Questions with AI'}
                  </button>
                </div>
              </div>
            )}

            {fileQuestions.length > 0 && (
              <div style={{ marginBottom: '1.5rem', padding: '1rem', backgroundColor: 'var(--bg-alt)', borderRadius: '4px' }}>
                <p style={{ margin: '0 0 1rem 0', fontWeight: 600 }}>
                  {lang === 'ar' ? `عدد الأسئلة المستخرجة: ${fileQuestions.length}` : `${fileQuestions.length} questions extracted`}
                </p>
                {fileQuestions.map((q, i) => (
                  <div key={q.id} style={{ marginBottom: '0.75rem', paddingBottom: '0.75rem', borderBottom: '1px solid var(--border)' }}>
                    <p style={{ margin: '0 0 0.25rem 0', fontSize: '0.9rem', fontWeight: 600 }}>Q{i + 1}: {q.questionText}</p>
                    <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text2)' }}>
                      {q.options.join(' | ')}
                    </p>
                  </div>
                ))}
                <button
                  className="btn btn-primary"
                  onClick={() => addMultipleQuestions('file')}
                  style={{ width: '100%', marginTop: '1rem' }}
                >
                  ✓ {lang === 'ar' ? 'إضافة جميع الأسئلة' : 'Add All Questions'}
                </button>
              </div>
            )}
          </div>
        )}

        {/* Image Tab */}
        {tab === 'image' && (
          <div>
            <div style={{ marginBottom: '1.5rem' }}>
              <input
                ref={imageInputRef}
                type="file"
                accept="image/*"
                onChange={handleImageSelect}
                style={{ display: 'none' }}
              />
              <button
                className="btn btn-soft"
                onClick={() => imageInputRef.current?.click()}
                style={{ width: '100%' }}
                disabled={imageExtracting}
              >
                {imageExtracting ? '⏳ Extracting...' : '🖼️ Upload Image (PNG, JPG, etc.)'}
              </button>
            </div>

            {imageData && (
              <div style={{ marginBottom: '1rem' }}>
                <img
                  src={URL.createObjectURL(imageData)}
                  alt="preview"
                  style={{ maxWidth: '100%', maxHeight: '300px', borderRadius: '4px', marginBottom: '1rem' }}
                />
                <p style={{ margin: 0, fontSize: '0.9rem', fontWeight: 600 }}>
                  {lang === 'ar' ? 'الملف:' : 'File:'} {imageData.name}
                </p>
              </div>
            )}

            {imageExtractedText && (
              <div style={{ marginBottom: '1.5rem' }}>
                <label className="label">{lang === 'ar' ? 'النص المستخرج' : 'Extracted Text'}</label>
                <textarea
                  className="input"
                  rows={6}
                  value={imageExtractedText}
                  onChange={e => setImageExtractedText(e.target.value)}
                  style={{ resize: 'vertical', marginBottom: '1rem' }}
                />
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button
                    className="btn btn-primary"
                    onClick={() => sendExtractedToAI('image')}
                    disabled={loading}
                    style={{ flex: 1 }}
                  >
                    {loading ? '⏳ Generating...' : '🤖 Generate Questions with AI'}
                  </button>
                </div>
              </div>
            )}

            {imageQuestions.length > 0 && (
              <div style={{ marginBottom: '1.5rem', padding: '1rem', backgroundColor: 'var(--bg-alt)', borderRadius: '4px' }}>
                <p style={{ margin: '0 0 1rem 0', fontWeight: 600 }}>
                  {lang === 'ar' ? `عدد الأسئلة المستخرجة: ${imageQuestions.length}` : `${imageQuestions.length} questions extracted`}
                </p>
                {imageQuestions.map((q, i) => (
                  <div key={q.id} style={{ marginBottom: '0.75rem', paddingBottom: '0.75rem', borderBottom: '1px solid var(--border)' }}>
                    <p style={{ margin: '0 0 0.25rem 0', fontSize: '0.9rem', fontWeight: 600 }}>Q{i + 1}: {q.questionText}</p>
                    <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text2)' }}>
                      {q.options.join(' | ')}
                    </p>
                  </div>
                ))}
                <button
                  className="btn btn-primary"
                  onClick={() => addMultipleQuestions('image')}
                  style={{ width: '100%', marginTop: '1rem' }}
                >
                  ✓ {lang === 'ar' ? 'إضافة جميع الأسئلة' : 'Add All Questions'}
                </button>
              </div>
            )}
          </div>
        )}

        {/* Footer */}
        <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end', marginTop: '1.5rem' }}>
          <button
            className="btn btn-ghost"
            onClick={onClose}
            disabled={loading}
          >
            {lang === 'ar' ? 'إلغاء' : 'Cancel'}
          </button>
          {tab === 'manual' && (
            <button
              className="btn btn-primary"
              onClick={addManualQuestion}
              disabled={loading}
            >
              {lang === 'ar' ? 'إضافة' : 'Add'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
