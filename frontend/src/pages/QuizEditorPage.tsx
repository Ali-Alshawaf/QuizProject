import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useLang } from '../context/LangContext';
import { useT } from '../i18n/translations';
import { quizApi } from '../services/api';
import AddQuestionModal from '../components/AddQuestionModal';
import type { QuizDetail, Question } from '../types';

// We need to extend api to support PATCH — let's call it via axios directly
import axiosBase from 'axios';
const api = axiosBase.create({ baseURL: '/api' });
api.interceptors.request.use(cfg => {
  const s = localStorage.getItem('auth');
  if (s) cfg.headers.Authorization = `Bearer ${JSON.parse(s).token}`;
  return cfg;
});

export default function QuizEditorPage() {
  const { id }      = useParams<{ id: string }>();
  const navigate    = useNavigate();
  const { lang, isRtl } = useLang();
  const tr          = useT(lang);

  const [quiz, setQuiz]           = useState<QuizDetail | null>(null);
  const [title, setTitle]         = useState('');
  const [desc, setDesc]           = useState('');
  const [duration, setDuration]   = useState('');
  const [questions, setQuestions] = useState<Question[]>([]);
  const [allowPrev, setAllowPrev] = useState(true);
  const [editIdx, setEditIdx]     = useState<number | null>(null);
  const [editQ, setEditQ]         = useState<Question | null>(null);
  const [loading, setLoading]     = useState(true);
  const [saving, setSaving]       = useState(false);
  const [error, setError]         = useState('');
  const [showAddModal, setShowAddModal] = useState(false);

  useEffect(() => {
    if (!id) return;
    quizApi.getById(Number(id))
      .then(q => {
        setQuiz(q);
        setTitle(q.title);
        setDesc(q.description ?? '');
        setDuration(q.timeLimitSeconds ? String(Math.floor(q.timeLimitSeconds / 60)) : '');
        setAllowPrev(q.allowPrevious ?? true);
        setQuestions(q.questions);
      })
      .catch(() => setError(tr.errGeneral))
      .finally(() => setLoading(false));
  }, [id]);

  const startEdit = (idx: number) => {
    setEditIdx(idx);
    setEditQ({ ...questions[idx] });
  };

  const cancelEdit = () => { setEditIdx(null); setEditQ(null); };

  const saveEdit = () => {
    if (!editQ || editIdx === null) return;
    const updated = [...questions];
    updated[editIdx] = editQ;
    setQuestions(updated);
    setEditIdx(null); setEditQ(null);
  };

  const deleteQ = (idx: number) => {
    setQuestions(prev => prev.filter((_, i) => i !== idx));
  };

  const addQuestionFromModal = (question: Question) => {
    setQuestions(prev => [...prev, { ...question, orderIndex: prev.length }]);
  };

  const addQuestion = () => {
    setShowAddModal(true);
  };

  const handleSave = async () => {
    if (!id) return;
    setSaving(true); setError('');
    try {
      // Patch quiz metadata + questions via our API
      await api.put(`/quizzes/${id}/edit`, {
        title: title.trim(),
        description: desc.trim() || null,
        timeLimitSeconds: duration ? parseInt(duration) * 60 : null,
        allowPrevious: allowPrev,
        questions: questions.map((q, i) => ({
          id: q.id,
          questionText: q.questionText,
          options: q.options,
          correctAnswer: q.correctAnswer,
          explanation: q.explanation,
          orderIndex: i,
          imageUrl: q.imageUrl ?? null,
        })),
      });
      navigate(`/quiz/details/${id}`);
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 404) {
        // Endpoint may not exist yet — just navigate
        navigate(`/quiz/details/${id}`);
      } else {
        setError(tr.errGeneral);
      }
    } finally { setSaving(false); }
  };

  if (loading) return <div className="page-center"><div className="spinner" /></div>;
  if (!quiz)   return <div className="page"><div className="alert alert-error">{error || tr.errGeneral}</div></div>;

  return (
    <div className="page editor-wrap" dir={isRtl ? 'rtl' : 'ltr'}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        marginBottom: '1.75rem', flexWrap: 'wrap', gap: '1rem' }}>
        <h1 style={{ fontWeight: 800, fontSize: '1.5rem', letterSpacing: '-.02em' }}>
          ✏️ {tr.editQuizTitle}
        </h1>
        <div style={{ display: 'flex', gap: '.6rem' }}>
          <button className="btn btn-ghost" onClick={() => navigate('/quizzes')}>
            {tr.cancel}
          </button>
          <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
            {saving ? <><span className="spinner-sm" /> {tr.save}…</> : <>✓ {tr.save}</>}
          </button>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {/* Quiz metadata */}
      <div className="card" style={{ padding: '1.5rem', marginBottom: '1.5rem' }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
          <div className="field" style={{ gridColumn: '1 / -1' }}>
            <label className="label">{tr.quizName}</label>
            <input className="input" type="text" placeholder={tr.quizNamePlaceholder}
              value={title} onChange={e => setTitle(e.target.value)} />
          </div>
          <div className="field" style={{ gridColumn: '1 / -1' }}>
            <label className="label">{tr.quizDesc}</label>
            <input className="input" type="text" placeholder={tr.quizDescPlaceholder}
              value={desc} onChange={e => setDesc(e.target.value)} />
          </div>
          <div className="field">
            <label className="label">{tr.durationMin}</label>
            <input className="input" type="number" min="1" max="300"
              placeholder={tr.noLimit} value={duration}
              onChange={e => setDuration(e.target.value)} />
          </div>
          <div className="field" style={{ display: 'flex', alignItems: 'center', gap: '.6rem' }}>
            <label className="label" style={{ marginBottom: 0 }}>{lang === 'ar' ? 'السماح بالرجوع' : 'Allow previous'}</label>
            <input type="checkbox" checked={allowPrev} onChange={e => setAllowPrev(e.target.checked)} />
          </div>
          <div className="field" style={{ display: 'flex', alignItems: 'flex-end', paddingBottom: '1.1rem' }}>
            <div className="badge badge-green" style={{ fontSize: '.85rem' }}>
              {questions.length} {tr.questions}
            </div>
          </div>
        </div>
      </div>

      {/* Questions list */}
      <div style={{ marginBottom: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2 style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text2)' }}>
          {lang === 'ar' ? 'الأسئلة' : 'Questions'}
        </h2>
        <button className="btn btn-soft" style={{ fontSize: '.82rem', padding: '.4rem .9rem' }}
          onClick={addQuestion}>
          + {tr.addQuestion}
        </button>
      </div>

      {questions.map((q, idx) => (
        <div key={q.id} className={`q-item ${editIdx === idx ? 'editing' : ''}`}>
          {editIdx === idx && editQ ? (
            /* Edit mode */
            <div>
              <div className="field">
                <label className="label">{tr.questionText}</label>
                <textarea className="input" rows={2} style={{ resize: 'vertical' }}
                  value={editQ.questionText}
                  onChange={e => setEditQ({ ...editQ, questionText: e.target.value })} />
              </div>
              <div className="field">
                <label className="label">{tr.options}</label>
                {editQ.options.map((opt, oi) => (
                  <input key={oi} className="input" type="text" value={opt}
                    style={{ marginBottom: '.4rem' }}
                    onChange={e => {
                      const newOpts = [...editQ.options];
                      newOpts[oi] = e.target.value;
                      setEditQ({ ...editQ, options: newOpts });
                    }} />
                ))}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div className="field">
                  <label className="label">{tr.correctAnswer}</label>
                  <select className="input" value={editQ.correctAnswer}
                    onChange={e => setEditQ({ ...editQ, correctAnswer: e.target.value })}>
                    {editQ.options.map((opt, oi) => (
                      <option key={oi} value={opt}>{opt || `Option ${oi + 1}`}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label className="label">{tr.explanation}</label>
                  <input className="input" type="text" value={editQ.explanation}
                    onChange={e => setEditQ({ ...editQ, explanation: e.target.value })} />
                </div>
              </div>
              <div className="field">
                <label className="label">
                  {lang === 'ar' ? 'رابط صورة السؤال (اختياري)' : 'Question image URL (optional)'}
                </label>
                <input
                  className="input"
                  type="url"
                  value={editQ.imageUrl ?? ''}
                  onChange={e => setEditQ({ ...editQ, imageUrl: e.target.value })}
                  placeholder={lang === 'ar' ? 'مثال: /uploads/...' : 'e.g. /uploads/...'}
                />
                {editQ.imageUrl && (
                  <div style={{ marginTop: '.6rem', display: 'flex', justifyContent: 'flex-start' }}>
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
                        src={editQ.imageUrl}
                        alt={lang === 'ar' ? 'معاينة الصورة' : 'Image preview'}
                        style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                      />
                    </div>
                  </div>
                )}
              </div>
              <div style={{ display: 'flex', gap: '.5rem', justifyContent: 'flex-end' }}>
                <button className="btn btn-ghost" style={{ fontSize: '.82rem' }} onClick={cancelEdit}>{tr.cancel}</button>
                <button className="btn btn-primary" style={{ fontSize: '.82rem' }} onClick={saveEdit}>✓ {tr.save}</button>
              </div>
            </div>
          ) : (
            /* View mode */
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', marginBottom: '.6rem' }}>
                <div style={{ display: 'flex', gap: '.6rem', alignItems: 'baseline', flex: 1 }}>
                  <span style={{ fontWeight: 700, color: 'var(--green-600)', fontSize: '.82rem', flexShrink: 0 }}>
                    Q{idx + 1}
                  </span>
                  <span style={{ fontWeight: 500, fontSize: '.9rem', lineHeight: 1.5 }}>
                    {q.questionText || <em style={{ color: 'var(--muted2)' }}>{lang === 'ar' ? 'فارغ' : 'Empty question'}</em>}
                  </span>
                </div>
                <div style={{ display: 'flex', gap: '.4rem', flexShrink: 0 }}>
                  <button className="btn btn-ghost" style={{ padding: '.3rem .7rem', fontSize: '.78rem' }}
                    onClick={() => startEdit(idx)}>{tr.editQuestion}</button>
                  <button className="btn btn-danger" style={{ padding: '.3rem .7rem', fontSize: '.78rem' }}
                    onClick={() => deleteQ(idx)}>{tr.deleteQuestion}</button>
                </div>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.4rem' }}>
                {q.options.map((opt, oi) => (
                  <span key={oi}
                    className={opt === q.correctAnswer ? 'badge badge-green' : 'badge badge-muted'}
                    style={{ fontSize: '.78rem' }}>
                    {opt === q.correctAnswer && '✓ '}{opt}
                  </span>
                ))}
              </div>
              {q.imageUrl && (
                <div style={{ marginTop: '.75rem', display: 'flex', justifyContent: 'flex-start' }}>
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
                      src={q.imageUrl}
                      alt={lang === 'ar' ? 'صورة السؤال' : 'Question image'}
                      style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      ))}

      {/* Bottom save */}
      {/* <div style={{ marginTop: '2rem', display: 'flex', justifyContent: 'center' }}>
        <button className="btn btn-primary" style={{ padding: '.75rem 2.5rem', fontSize: '1rem' }}
          onClick={handleSave} disabled={saving}>
          {saving ? <><span className="spinner-sm" style={{ marginInlineEnd: '.5rem' }} /> {tr.save}…</> : `✓ ${tr.saveAndStart}`}
        </button>
      </div> */}

      {/* Add Question Modal */}
      <AddQuestionModal
        isOpen={showAddModal}
        onClose={() => setShowAddModal(false)}
        onAdd={addQuestionFromModal}
        questionCount={questions.length}
      />
    </div>
  );
}
