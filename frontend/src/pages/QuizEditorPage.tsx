import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useLang } from '../context/LangContext';
import { useT } from '../i18n/translations';
import { quizApi } from '../services/api';
import AddQuestionModal from '../components/AddQuestionModal';
import type { QuizDetail, Question } from '../types';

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
  const [maxAttempts, setMaxAttempts] = useState('');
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
        setMaxAttempts(q.maxAttempts ? String(q.maxAttempts) : '');
        setAllowPrev(q.allowPrevious ?? true);
        setQuestions(q.questions);
      })
      .catch(() => setError(tr.errGeneral))
      .finally(() => setLoading(false));
  }, [id]);

  const startEdit = (idx: number) => { setEditIdx(idx); setEditQ({ ...questions[idx] }); };
  const cancelEdit = () => { setEditIdx(null); setEditQ(null); };

  const saveEdit = () => {
    if (!editQ || editIdx === null) return;
    const updated = [...questions];
    updated[editIdx] = editQ;
    setQuestions(updated);
    setEditIdx(null); setEditQ(null);
  };

  const deleteQ = (idx: number) => setQuestions(prev => prev.filter((_, i) => i !== idx));

  const addQuestionFromModal = (question: Question) => {
    setQuestions(prev => [...prev, { ...question, orderIndex: prev.length }]);
  };

  const handleSave = async () => {
    if (!id) return;
    setSaving(true); setError('');
    try {
      await api.put(`/quizzes/${id}/edit`, {
        title: title.trim(),
        description: desc.trim() || null,
        timeLimitSeconds: duration ? parseInt(duration) * 60 : null,
        maxAttempts: maxAttempts ? parseInt(maxAttempts) : null,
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
        navigate(`/quiz/details/${id}`);
      } else {
        setError(tr.errGeneral);
      }
    } finally { setSaving(false); }
  };

  if (loading) return <div className="page-center"><div className="spinner" /></div>;
  if (!quiz)   return <div className="page-center"><div className="alert alert-error">{error || tr.errGeneral}</div></div>;

  return (
    <>
      <style>{`
        .editor-page {
          width: 100%;
          max-width: 860px;
          margin: 0 auto;
          padding: 2.5rem 1.5rem 6rem;
        }

        /* ── Sticky top bar ── */
        .editor-topbar {
          position: sticky;
          top: 0;
          z-index: 100;
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 1rem;
          flex-wrap: wrap;
          margin-bottom: 2rem;
          padding: .9rem 1.25rem;
          background: rgba(255,255,255,0.85);
          backdrop-filter: blur(18px);
          -webkit-backdrop-filter: blur(18px);
          border: 1px solid var(--border);
          border-radius: 16px;
          box-shadow: 0 4px 24px rgba(100,130,230,.10);
        }
        .editor-topbar-title {
          font-weight: 800;
          font-size: 1.2rem;
          letter-spacing: -.03em;
          color: var(--text);
          display: flex;
          align-items: center;
          gap: .5rem;
        }
        .editor-topbar-title span.icon {
          width: 34px; height: 34px;
          background: linear-gradient(135deg, var(--sky-400), var(--violet-600));
          border-radius: 10px;
          display: flex; align-items: center; justify-content: center;
          font-size: .95rem;
          box-shadow: 0 2px 10px var(--accentGlow);
          flex-shrink: 0;
        }
        .editor-topbar-actions { display: flex; gap: .6rem; }

        /* ── Section heading ── */
        .section-heading {
          display: flex;
          align-items: center;
          gap: .6rem;
          margin-bottom: 1rem;
          font-weight: 700;
          font-size: .8rem;
          text-transform: uppercase;
          letter-spacing: .1em;
          color: var(--muted);
        }
        .section-heading::after {
          content: '';
          flex: 1;
          height: 1px;
          background: var(--border);
        }

        /* ── Metadata card ── */
        .meta-card {
          background: rgba(255,255,255,0.8);
          border: 1.5px solid var(--border);
          border-radius: 20px;
          padding: 1.75rem;
          margin-bottom: 2rem;
          backdrop-filter: blur(12px);
          box-shadow: 0 2px 16px rgba(100,130,230,.07);
        }
        .meta-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 1.1rem;
        }
        .meta-grid .field { margin-bottom: 0; }
        .meta-grid .field.full { grid-column: 1 / -1; }

        /* ── Toggle (allow prev) ── */
        .toggle-row {
          display: flex;
          align-items: center;
          gap: .75rem;
          padding: .65rem 1rem;
          background: var(--violet-50);
          border: 1.5px solid var(--border);
          border-radius: var(--radius);
          cursor: pointer;
          transition: border-color .18s;
          user-select: none;
        }
        .toggle-row:hover { border-color: var(--violet-300); }
        .toggle-switch {
          position: relative;
          width: 38px; height: 22px; flex-shrink: 0;
        }
        .toggle-switch input { opacity: 0; width: 0; height: 0; }
        .toggle-track {
          position: absolute; inset: 0;
          background: var(--border2);
          border-radius: 999px;
          transition: background .2s;
          cursor: pointer;
        }
        .toggle-track::after {
          content: '';
          position: absolute;
          left: 3px; top: 3px;
          width: 16px; height: 16px;
          border-radius: 50%;
          background: #fff;
          box-shadow: 0 1px 4px rgba(0,0,0,.2);
          transition: transform .2s;
        }
        input:checked + .toggle-track { background: var(--violet-500); }
        input:checked + .toggle-track::after { transform: translateX(16px); }
        .toggle-label {
          font-size: .85rem;
          font-weight: 600;
          color: var(--text2);
        }

        /* ── Stats row ── */
        .stats-row {
          display: flex;
          gap: .75rem;
          flex-wrap: wrap;
          margin-bottom: 2rem;
        }
        .stat-chip {
          display: flex;
          align-items: center;
          gap: .45rem;
          padding: .5rem 1rem;
          border-radius: 999px;
          font-size: .8rem;
          font-weight: 600;
          border: 1.5px solid var(--border);
          background: rgba(255,255,255,0.8);
          color: var(--text2);
          backdrop-filter: blur(8px);
        }
        .stat-chip .dot {
          width: 8px; height: 8px; border-radius: 50%;
        }
        .stat-chip.questions .dot { background: var(--violet-400); }
        .stat-chip.duration .dot  { background: var(--sky-500); }
        .stat-chip.prev .dot      { background: var(--success); }

        /* ── Questions section header ── */
        .questions-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 1rem;
        }

        /* ── Question card ── */
        .q-card {
          background: rgba(255,255,255,0.82);
          border: 1.5px solid var(--border);
          border-radius: 18px;
          margin-bottom: 1rem;
          overflow: hidden;
          backdrop-filter: blur(10px);
          transition: border-color .2s, box-shadow .2s, transform .15s;
          box-shadow: 0 2px 10px rgba(100,130,230,.06);
        }
        .q-card:hover { border-color: var(--violet-300); box-shadow: 0 4px 20px rgba(100,130,230,.12); transform: translateY(-1px); }
        .q-card.editing { border-color: var(--violet-400); box-shadow: 0 0 0 3px var(--accentGlow), 0 4px 20px rgba(100,130,230,.12); transform: none; }

        /* View mode */
        .q-view { padding: 1.25rem 1.4rem; }
        .q-view-top {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 1rem;
          margin-bottom: .8rem;
        }
        .q-number {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 26px; height: 26px;
          border-radius: 8px;
          background: linear-gradient(135deg, var(--sky-400), var(--violet-500));
          color: #fff;
          font-size: .72rem;
          font-weight: 800;
          flex-shrink: 0;
          margin-top: 2px;
        }
        .q-text {
          flex: 1;
          font-weight: 600;
          font-size: .92rem;
          line-height: 1.55;
          color: var(--text);
        }
        .q-actions { display: flex; gap: .35rem; flex-shrink: 0; }
        .q-btn {
          display: inline-flex; align-items: center; gap: .3rem;
          padding: .3rem .7rem; border-radius: 8px; border: 1.5px solid var(--border);
          font-size: .75rem; font-weight: 600; cursor: pointer;
          background: rgba(255,255,255,0.7); color: var(--text2);
          transition: all .15s; font-family: var(--font);
        }
        .q-btn:hover { border-color: var(--violet-300); color: var(--violet-700); background: var(--violet-50); }
        .q-btn.danger { color: var(--danger); border-color: #fca5a5; background: #fff5f5; }
        .q-btn.danger:hover { background: #fee2e2; border-color: var(--danger); }
        .q-options { display: flex; flex-wrap: wrap; gap: .4rem; }
        .q-opt {
          display: inline-flex; align-items: center; gap: .3rem;
          padding: .25rem .7rem; border-radius: 999px; font-size: .75rem; font-weight: 500;
          border: 1.5px solid var(--border);
          background: rgba(255,255,255,0.6);
          color: var(--muted);
          transition: all .15s;
        }
        .q-opt.correct {
          background: linear-gradient(135deg, rgba(91,180,245,.12), rgba(94,120,244,.12));
          border-color: var(--sky-300);
          color: var(--sky-700);
          font-weight: 700;
        }
        .q-opt.correct::before { content: '✓ '; }

        /* Edit mode */
        .q-edit {
          padding: 1.5rem 1.4rem;
          background: linear-gradient(160deg, rgba(240,249,255,.6), rgba(244,246,255,.6));
          border-top: 1px solid var(--border);
        }
        .edit-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; }
        .edit-grid .full { grid-column: 1 / -1; }

        /* Options input group */
        .options-group { display: flex; flex-direction: column; gap: .45rem; }
        .option-input-wrap {
          display: flex; align-items: center; gap: .5rem;
        }
        .option-badge {
          width: 24px; height: 24px; border-radius: 7px; flex-shrink: 0;
          background: var(--violet-100); color: var(--violet-600);
          font-size: .7rem; font-weight: 700;
          display: flex; align-items: center; justify-content: center;
        }

        /* Image preview */
        .img-preview {
          margin-top: .6rem;
          width: 180px; height: 120px;
          border-radius: 12px; overflow: hidden;
          border: 1.5px solid var(--border2);
          background: var(--surface2);
          display: flex; align-items: center; justify-content: center;
        }
        .img-preview img { width: 100%; height: 100%; object-fit: contain; }

        /* Edit actions */
        .edit-actions {
          display: flex; gap: .5rem; justify-content: flex-end;
          padding-top: 1rem;
          border-top: 1px solid var(--border);
          margin-top: 1rem;
        }

        /* Empty state */
        .empty-state {
          text-align: center;
          padding: 3rem 2rem;
          border: 2px dashed var(--border2);
          border-radius: 20px;
          color: var(--muted);
        }
        .empty-state .empty-icon { font-size: 2.5rem; margin-bottom: .75rem; }
        .empty-state p { font-size: .9rem; margin-bottom: 1.25rem; }

        @media (max-width: 600px) {
          .editor-page { padding: 1.25rem 1rem 5rem; }
          .meta-grid { grid-template-columns: 1fr; }
          .meta-grid .field.full { grid-column: 1; }
          .edit-grid { grid-template-columns: 1fr; }
          .edit-grid .full { grid-column: 1; }
          .editor-topbar { border-radius: 12px; }
        }
      `}</style>

      <div className="editor-page" dir={isRtl ? 'rtl' : 'ltr'}>

        {/* ── Sticky top bar ── */}
        <div className="editor-topbar">
          <div className="editor-topbar-title">
            <span className="icon">✏️</span>
            {tr.editQuizTitle}
          </div>
          <div className="editor-topbar-actions">
            <button className="btn btn-ghost" onClick={() => navigate('/quizzes')}>
              {tr.cancel}
            </button>
            <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
              {saving
                ? <><span className="spinner-sm" /> {tr.save}…</>
                : <>✓ {tr.save}</>}
            </button>
          </div>
        </div>

        {error && <div className="alert alert-error" style={{ marginBottom: '1.5rem' }}>{error}</div>}

        {/* ── Metadata ── */}
        <div className="section-heading">
          {lang === 'ar' ? 'معلومات الاختبار' : 'Quiz Info'}
        </div>

        <div className="meta-card">
          <div className="meta-grid">
            <div className="field full">
              <label className="label">{tr.quizName}</label>
              <input className="input" type="text" placeholder={tr.quizNamePlaceholder}
                value={title} onChange={e => setTitle(e.target.value)} />
            </div>
            <div className="field full">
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
            <div className="field">
              <label className="label">{lang === 'ar' ? 'الحد الأقصى للمحاولات' : 'Max Attempts'}</label>
              <input className="input" type="number" min="1"
                placeholder={lang === 'ar' ? 'غير محدود' : 'Unlimited'} value={maxAttempts}
                onChange={e => setMaxAttempts(e.target.value)} />
            </div>
            <div className="field">
              <label className="label" style={{ marginBottom: '.5rem' }}>
                {lang === 'ar' ? 'السماح بالرجوع' : 'Allow Previous'}
              </label>
              <div 
                className="toggle-row" 
                onClick={() => setAllowPrev(p => !p)}
                role="checkbox"
                aria-checked={allowPrev}
                tabIndex={0}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setAllowPrev(p => !p); }}
              >
                <span className="toggle-switch">
                  <input 
                    type="checkbox" 
                    checked={allowPrev} 
                    onChange={(e) => setAllowPrev(e.target.checked)}
                    onClick={(e) => e.stopPropagation()}
                    style={{ pointerEvents: 'none' }}
                  />
                  <span className="toggle-track" />
                </span>
                <span className="toggle-label">
                  {allowPrev
                    ? (lang === 'ar' ? 'مفعّل' : 'Enabled')
                    : (lang === 'ar' ? 'معطّل' : 'Disabled')}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* ── Stats row ── */}
        <div className="stats-row">
          <div className="stat-chip questions">
            <span className="dot" />
            {questions.length} {tr.questions}
          </div>
          {duration && (
            <div className="stat-chip duration">
              <span className="dot" />
              ⏱ {duration} {lang === 'ar' ? 'دقيقة' : 'min'}
            </div>
          )}
          {maxAttempts && (
            <div className="stat-chip" style={{ borderColor: 'var(--orange-300)', background: 'rgba(251,146,60,.1)' }}>
              <span className="dot" style={{ background: 'var(--orange-500)' }} />
              🔄 {maxAttempts} {lang === 'ar' ? 'محاولة كحد أقصى' : 'max attempts'}
            </div>
          )}
          <div className="stat-chip prev">
            <span className="dot" />
            {allowPrev
              ? (lang === 'ar' ? 'يسمح بالرجوع' : 'Can go back')
              : (lang === 'ar' ? 'لا رجوع' : 'No going back')}
          </div>
        </div>

        {/* ── Questions ── */}
        <div className="questions-header">
          <div className="section-heading" style={{ margin: 0, flex: 1 }}>
            {lang === 'ar' ? 'الأسئلة' : 'Questions'}
          </div>
          <button className="btn btn-soft" style={{ fontSize: '.82rem', padding: '.4rem 1rem', marginInlineStart: '1rem' }}
            onClick={() => setShowAddModal(true)}>
            + {tr.addQuestion}
          </button>
        </div>

        {/* Empty state */}
        {questions.length === 0 && (
          <div className="empty-state">
            <div className="empty-icon">🗒️</div>
            <p>{lang === 'ar' ? 'لا توجد أسئلة بعد، أضف سؤالاً للبدء' : 'No questions yet — add one to get started'}</p>
            <button className="btn btn-primary" onClick={() => setShowAddModal(true)}>
              + {tr.addQuestion}
            </button>
          </div>
        )}

        {/* Question cards */}
        {questions.map((q, idx) => (
          <div key={q.id ?? idx} className={`q-card ${editIdx === idx ? 'editing' : ''}`}>

            {editIdx === idx && editQ ? (
              /* ── Edit mode ── */
              <div className="q-edit">
                <div className="edit-grid">
                  <div className="field full">
                    <label className="label">{tr.questionText}</label>
                    <textarea className="input" rows={2} style={{ resize: 'vertical' }}
                      value={editQ.questionText}
                      onChange={e => setEditQ({ ...editQ, questionText: e.target.value })} />
                  </div>

                  <div className="field full">
                    <label className="label">{tr.options}</label>
                    <div className="options-group">
                      {editQ.options.map((opt, oi) => (
                        <div key={oi} className="option-input-wrap">
                          <span className="option-badge">{String.fromCharCode(65 + oi)}</span>
                          <input className="input" type="text" value={opt}
                            style={{ flex: 1 }}
                            onChange={e => {
                              const newOpts = [...editQ.options];
                              newOpts[oi] = e.target.value;
                              setEditQ({ ...editQ, options: newOpts });
                            }} />
                        </div>
                      ))}
                    </div>
                  </div>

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

                  <div className="field full">
                    <label className="label">
                      {lang === 'ar' ? 'رابط صورة السؤال (اختياري)' : 'Image URL (optional)'}
                    </label>
                    <input className="input" type="url" value={editQ.imageUrl ?? ''}
                      onChange={e => setEditQ({ ...editQ, imageUrl: e.target.value })}
                      placeholder={lang === 'ar' ? 'مثال: /uploads/...' : 'e.g. /uploads/...'} />
                    {editQ.imageUrl && (
                      <div className="img-preview">
                        <img src={editQ.imageUrl} alt="preview" />
                      </div>
                    )}
                  </div>
                </div>

                <div className="edit-actions">
                  <button className="btn btn-ghost" style={{ fontSize: '.82rem' }} onClick={cancelEdit}>{tr.cancel}</button>
                  <button className="btn btn-primary" style={{ fontSize: '.82rem' }} onClick={saveEdit}>✓ {tr.save}</button>
                </div>
              </div>
            ) : (
              /* ── View mode ── */
              <div className="q-view">
                <div className="q-view-top">
                  <div style={{ display: 'flex', gap: '.65rem', flex: 1, minWidth: 0 }}>
                    <span className="q-number">{idx + 1}</span>
                    <span className="q-text">
                      {q.questionText || <em style={{ color: 'var(--muted2)', fontStyle: 'italic' }}>{lang === 'ar' ? 'فارغ' : 'Empty question'}</em>}
                    </span>
                  </div>
                  <div className="q-actions">
                    <button className="q-btn" onClick={() => startEdit(idx)}>
                      ✎ {tr.editQuestion}
                    </button>
                    <button className="q-btn danger" onClick={() => deleteQ(idx)}>
                      ✕ {tr.deleteQuestion}
                    </button>
                  </div>
                </div>

                <div className="q-options">
                  {q.options.map((opt, oi) => (
                    <span key={oi} className={`q-opt ${opt === q.correctAnswer ? 'correct' : ''}`}>
                      {opt}
                    </span>
                  ))}
                </div>

                {q.imageUrl && (
                  <div className="img-preview" style={{ marginTop: '.85rem' }}>
                    <img src={q.imageUrl} alt={lang === 'ar' ? 'صورة السؤال' : 'Question image'} />
                  </div>
                )}
              </div>
            )}
          </div>
        ))}

        {/* Add Question Modal */}
        <AddQuestionModal
          isOpen={showAddModal}
          onClose={() => setShowAddModal(false)}
          onAdd={addQuestionFromModal}
          questionCount={questions.length}
        />
      </div>
    </>
  );
}
