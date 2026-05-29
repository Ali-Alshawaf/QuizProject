import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useLang } from '../context/LangContext';
import { useT } from '../i18n/translations';
import { useAuth } from '../context/AuthContext';
import { quizApi, apiError } from '../services/api';
import AddQuestionModal from '../components/AddQuestionModal';
import type { QuizDetail, Question } from '../types';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPenToSquare, faCheck, faClock, faRotate, faNoteSticky, faXmark, faGripVertical, faPlus, faTrash, faArrowUpFromBracket, faHourglassHalf } from '@fortawesome/free-solid-svg-icons';
import { parseCorrectAnswers, serializeCorrectAnswers, isOptionCorrect, normalizeImageUrl } from '../utils/answers';

import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
  arrayMove,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

import axiosBase from 'axios';
const api = axiosBase.create({ baseURL: '/api' });
api.interceptors.request.use(cfg => {
  const s = localStorage.getItem('auth');
  if (s) cfg.headers.Authorization = `Bearer ${JSON.parse(s).token}`;
  return cfg;
});

// ── Sortable card wrapper ────────────────────────────────────────────────────
interface SortableCardProps {
  id: string;
  children: (dragHandleProps: React.HTMLAttributes<HTMLButtonElement>) => React.ReactNode;
  isDragging?: boolean;
}

function SortableCard({ id, children }: SortableCardProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 10 : undefined,
    opacity: isDragging ? 0.5 : 1,
    position: 'relative',
  };

  return (
    <div ref={setNodeRef} style={style}>
      {children({ ...attributes, ...listeners } as React.HTMLAttributes<HTMLButtonElement>)}
    </div>
  );
}

// ── Main component ───────────────────────────────────────────────────────────
export default function QuizEditorPage() {
  const { id }      = useParams<{ id: string }>();
  const navigate    = useNavigate();
  const { lang, isRtl } = useLang();
  const tr          = useT(lang);
  const { userId }  = useAuth();
  const ar          = lang === 'ar';

  const [quiz, setQuiz]           = useState<QuizDetail | null>(null);
  const [title, setTitle]         = useState('');
  const [desc, setDesc]           = useState('');
  const [duration, setDuration]   = useState('');
  const [maxAttempts, setMaxAttempts] = useState('');
  const [questions, setQuestions] = useState<Question[]>([]);
  const [allowPrev, setAllowPrev]         = useState(true);
  const [showAnswers, setShowAnswers]     = useState(true);
  const [allowDownload, setAllowDownload] = useState(true);
  const [showPreview, setShowPreview]     = useState(true);
  // Community metadata
  const [tags, setTags]           = useState<string[]>([]);
  const [tagInput, setTagInput]   = useState('');
  const [difficulty, setDifficulty] = useState('');
  const [domain, setDomain]       = useState('');
  const [editIdx, setEditIdx]     = useState<number | null>(null);
  const [editQ, setEditQ]         = useState<Question | null>(null);
  const [loading, setLoading]     = useState(true);
  const [saving, setSaving]       = useState(false);
  const [error, setError]         = useState('');
  const [forbidden, setForbidden] = useState(false);
  const [showAddModal, setShowAddModal]           = useState(false);
  const [editImageUploading, setEditImageUploading] = useState(false);
  const [editImageError,     setEditImageError]     = useState('');
  const [editPreviewUrl,     setEditPreviewUrl]     = useState(''); // blob URL for instant preview

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  useEffect(() => {
    if (!id) return;
    quizApi.getById(Number(id))
      .then(q => {
        if (userId !== null && q.ownerId !== userId) {
          setForbidden(true);
          return;
        }
        setQuiz(q);
        setTitle(q.title);
        setDesc(q.description ?? '');
        setDuration(q.timeLimitSeconds ? String(Math.floor(q.timeLimitSeconds / 60)) : '');
        setMaxAttempts(q.maxAttempts ? String(q.maxAttempts) : '');
        setAllowPrev(q.allowPrevious ?? true);
        setShowAnswers(q.showAnswers !== false);
        setAllowDownload(q.allowDownload !== false);
        setShowPreview(q.showPreview !== false);
        setQuestions(q.questions);
        // Community metadata
        setTags(q.tags ? q.tags.split(',').map((t: string) => t.trim()).filter(Boolean) : []);
        setDifficulty(q.difficulty ?? '');
        setDomain(q.domain ?? '');
      })
      .catch(() => setError(tr.errGeneral))
      .finally(() => setLoading(false));
  }, [id, userId]);

  const startEdit = (idx: number) => {
    if (editIdx !== null) return;
    if (editPreviewUrl) URL.revokeObjectURL(editPreviewUrl);
    setEditPreviewUrl('');
    setEditIdx(idx);
    setEditQ({ ...questions[idx] });
  };
  const cancelEdit = () => {
    if (editPreviewUrl) URL.revokeObjectURL(editPreviewUrl);
    setEditPreviewUrl('');
    setEditIdx(null); setEditQ(null);
  };

  const saveEdit = () => {
    if (!editQ || editIdx === null) return;
    const updated = [...questions];
    updated[editIdx] = editQ;
    setQuestions(updated);
    if (editPreviewUrl) URL.revokeObjectURL(editPreviewUrl);
    setEditPreviewUrl('');
    setEditIdx(null); setEditQ(null);
  };

  const deleteQ = (idx: number) => setQuestions(prev => prev.filter((_, i) => i !== idx));

  const addQuestionFromModal = (question: Question) => {
    setQuestions(prev => [...prev, { ...question, orderIndex: prev.length }]);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setQuestions(prev => {
      const oldIdx = prev.findIndex(q => String(q.id ?? q.orderIndex) === active.id);
      const newIdx = prev.findIndex(q => String(q.id ?? q.orderIndex) === over.id);
      if (oldIdx === -1 || newIdx === -1) return prev;
      return arrayMove(prev, oldIdx, newIdx);
    });
    // Close any open edit form when reordering
    setEditIdx(null);
    setEditQ(null);
  };

  const ALLOWED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
  const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB

  const handleEditImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    // Client-side validation
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setEditImageError(lang === 'ar' ? 'نوع الملف غير مدعوم. الأنواع المسموح بها: PNG، JPG، WEBP، GIF.' : 'Unsupported file type. Allowed: PNG, JPG, WEBP, GIF.');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setEditImageError(lang === 'ar' ? 'حجم الملف يتجاوز الحد الأقصى (10 ميغابايت).' : 'File too large. Maximum size is 10 MB.');
      return;
    }

    // Show blob URL immediately — bypasses all network issues for preview
    if (editPreviewUrl) URL.revokeObjectURL(editPreviewUrl);
    const blobUrl = URL.createObjectURL(file);
    setEditPreviewUrl(blobUrl);

    setEditImageUploading(true); setEditImageError('');
    try {
      const result = await quizApi.uploadQuestionImage(file);
      // Use functional update to avoid stale-closure overwriting concurrent edits
      setEditQ(prev => prev ? { ...prev, imageUrl: result.url } : prev);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setEditImageError(msg ?? (lang === 'ar' ? 'فشل رفع الصورة. حاول مرة أخرى.' : 'Image upload failed. Please try again.'));
      URL.revokeObjectURL(blobUrl);
      setEditPreviewUrl('');
    } finally {
      setEditImageUploading(false);
    }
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
        showAnswers,
        allowDownload,
        showPreview,
        // Community metadata
        tags: tags.join(', '),
        difficulty: difficulty || null,
        domain: domain.trim() || null,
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
        setError(apiError(err, lang));
      }
    } finally { setSaving(false); }
  };

  if (loading) return <div className="page-center"><div className="spinner" /></div>;

  if (forbidden) return (
    <div className="page-center" style={{ flexDirection: 'column', gap: '1rem', textAlign: 'center' }}>
      <div className="alert alert-error" style={{ maxWidth: '420px' }}>
        {ar ? 'ليس لديك صلاحية تعديل هذا الاختبار.' : "You don't have permission to edit this quiz."}
      </div>
      <button className="btn btn-ghost" onClick={() => navigate('/quizzes')}>
        {ar ? '← العودة للاختبارات' : '← Back to Quizzes'}
      </button>
    </div>
  );

  if (!quiz)   return <div className="page-center"><div className="alert alert-error">{error || tr.errGeneral}</div></div>;

  const sortableIds = questions.map(q => String(q.id ?? q.orderIndex));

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
          background: var(--bg-surface);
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
          background: var(--bg-surface);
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
          background: white;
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
          background: var(--bg-surface);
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
          background: var(--bg-surface);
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

        /* Drag handle */
        .drag-handle {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 28px;
          height: 28px;
          border-radius: 8px;
          border: 1.5px solid var(--border);
          background: var(--bg-surface);
          color: var(--muted);
          cursor: grab;
          flex-shrink: 0;
          transition: border-color .15s, color .15s, background .15s;
          touch-action: none;
          font-size: .78rem;
        }
        .drag-handle:active { cursor: grabbing; }
        .drag-handle:hover {
          border-color: var(--violet-300);
          color: var(--violet-600);
          background: var(--violet-50);
        }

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
          color: white;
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
          background: var(--bg-surface); color: var(--text2);
          transition: all .15s; font-family: var(--font);
        }
        .q-btn:hover { border-color: var(--violet-300); color: var(--violet-700); background: var(--violet-50); }
        .q-btn.danger { color: var(--danger); border-color: var(--rose-300); background: var(--rose-50); }
        .q-btn.danger:hover { background: var(--rose-100, color-mix(in srgb, var(--rose-50) 50%, var(--rose-200) 50%)); border-color: var(--danger); }
        .q-options { display: flex; flex-wrap: wrap; gap: .4rem; }
        .q-opt {
          display: inline-flex; align-items: center; gap: .3rem;
          padding: .25rem .7rem; border-radius: 999px; font-size: .75rem; font-weight: 500;
          border: 1.5px solid var(--border);
          background: var(--bg-primary);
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
          background: var(--primary-subtle);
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

        /* Drag hint */
        .drag-hint {
          font-size: .72rem;
          color: var(--muted2);
          display: flex;
          align-items: center;
          gap: .35rem;
          margin-bottom: .75rem;
          padding: .35rem .75rem;
          background: var(--violet-50);
          border: 1px solid var(--border);
          border-radius: 999px;
          width: fit-content;
        }

        @media (max-width: 600px) {
          .editor-page { padding: 1.25rem 1rem 5rem; }
          .meta-grid { grid-template-columns: 1fr; }
          .meta-grid .field.full { grid-column: 1; }
          .edit-grid { grid-template-columns: 1fr; }
          .edit-grid .full { grid-column: 1; }
          .editor-topbar { border-radius: 12px; padding: .75rem 1rem; }
          .meta-card { padding: 1.25rem; }
          .q-view { padding: 1rem 1rem; }
        }
        @media (max-width: 480px) {
          .editor-page { padding: 1rem .85rem 4.5rem; }
          .editor-topbar { padding: .65rem .85rem; border-radius: 10px; }
          .editor-topbar-title { font-size: 1rem; }
          .meta-card { padding: 1rem; }
          .q-view { padding: .85rem; }
        }
      `}</style>

      <div className="editor-page" dir={isRtl ? 'rtl' : 'ltr'}>

        {/* ── Sticky top bar ── */}
        <div className="editor-topbar">
          <div className="editor-topbar-title">
            <span className="icon"><FontAwesomeIcon icon={faPenToSquare} /></span>
            {tr.editQuizTitle}
          </div>
          <div className="editor-topbar-actions">
            <button className="btn btn-ghost" onClick={() => navigate('/quizzes')}>
              {tr.cancel}
            </button>
            <button className="btn btn-primary" onClick={handleSave}
              disabled={saving || editImageUploading}
              title={editImageUploading ? (ar ? 'يرجى الانتظار حتى يكتمل رفع الصورة' : 'Wait for image upload to finish') : undefined}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '.4rem' }}>
              {saving
                ? <><span className="spinner-sm" /> {tr.save}…</>
                : editImageUploading
                  ? <><FontAwesomeIcon icon={faHourglassHalf} /> {ar ? 'يرفع الصورة…' : 'Uploading image…'}</>
                  : <><FontAwesomeIcon icon={faCheck} /> {tr.save}</>}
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

            <div className="field">
              <label className="label" style={{ marginBottom: '.5rem' }}>
                {lang === 'ar' ? 'عرض الإجابات' : 'Include Answers'}
              </label>
              <div
                className="toggle-row"
                onClick={() => setShowAnswers(p => !p)}
                role="checkbox"
                aria-checked={showAnswers}
                tabIndex={0}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setShowAnswers(p => !p); }}
              >
                <span className="toggle-switch">
                  <input
                    type="checkbox"
                    checked={showAnswers}
                    onChange={(e) => setShowAnswers(e.target.checked)}
                    onClick={(e) => e.stopPropagation()}
                    style={{ pointerEvents: 'none' }}
                  />
                  <span className="toggle-track" />
                </span>
                <span className="toggle-label">
                  {showAnswers
                    ? (lang === 'ar' ? 'تظهر الإجابات' : 'Answers shown')
                    : (lang === 'ar' ? 'الإجابات مخفية' : 'Answers hidden')}
                </span>
              </div>
            </div>

            <div className="field">
              <label className="label" style={{ marginBottom: '.5rem' }}>
                {lang === 'ar' ? 'السماح بتحميل PDF' : 'Allow PDF Download'}
              </label>
              <div
                className="toggle-row"
                onClick={() => setAllowDownload(p => !p)}
                role="checkbox"
                aria-checked={allowDownload}
                tabIndex={0}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setAllowDownload(p => !p); }}
              >
                <span className="toggle-switch">
                  <input
                    type="checkbox"
                    checked={allowDownload}
                    onChange={(e) => setAllowDownload(e.target.checked)}
                    onClick={(e) => e.stopPropagation()}
                    style={{ pointerEvents: 'none' }}
                  />
                  <span className="toggle-track" />
                </span>
                <span className="toggle-label">
                  {allowDownload
                    ? (lang === 'ar' ? 'التحميل مسموح' : 'Download allowed')
                    : (lang === 'ar' ? 'التحميل محظور' : 'Download blocked')}
                </span>
              </div>
            </div>

            <div className="field">
              <label className="label" style={{ marginBottom: '.5rem' }}>
                {lang === 'ar' ? 'معاينة الأسئلة قبل البدء' : 'Show Questions Preview'}
              </label>
              <div
                className="toggle-row"
                onClick={() => setShowPreview(p => !p)}
                role="checkbox"
                aria-checked={showPreview}
                tabIndex={0}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setShowPreview(p => !p); }}
              >
                <span className="toggle-switch">
                  <input
                    type="checkbox"
                    checked={showPreview}
                    onChange={(e) => setShowPreview(e.target.checked)}
                    onClick={(e) => e.stopPropagation()}
                    style={{ pointerEvents: 'none' }}
                  />
                  <span className="toggle-track" />
                </span>
                <span className="toggle-label">
                  {showPreview
                    ? (lang === 'ar' ? 'الأسئلة مرئية' : 'Questions visible')
                    : (lang === 'ar' ? 'الأسئلة مخفية حتى البدء' : 'Hidden until start')}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* ── Community / Publishing metadata ── */}
        <div className="section-heading" style={{ marginTop: '2rem' }}>
          {ar ? 'النشر والمجتمع' : 'Publishing & Community'}
        </div>
        <div className="meta-card">
          <p style={{ fontSize: '.82rem', color: 'var(--muted)', marginBottom: '1rem' }}>
            {ar
              ? 'هذه البيانات تُستخدم عند نشر الاختبار في قسم المجتمع. الوسوم مطلوبة للنشر.'
              : 'This info is used when you publish to the Community. Tags are required to publish.'}
          </p>
          <div className="meta-grid">
            {/* Domain */}
            <div className="field">
              <label className="label">{ar ? 'المجال / الفئة' : 'Domain / Category'}</label>
              <input
                className="input"
                type="text"
                placeholder={ar ? 'مثال: اختبار API، قواعد النحو…' : 'e.g. Grammar, API Testing…'}
                value={domain}
                onChange={e => setDomain(e.target.value)}
                maxLength={80}
              />
            </div>
            {/* Difficulty */}
            <div className="field">
              <label className="label">{ar ? 'مستوى الصعوبة' : 'Difficulty'}</label>
              <select
                className="input"
                value={difficulty}
                onChange={e => setDifficulty(e.target.value)}
                style={{ cursor: 'pointer' }}
              >
                <option value="">{ar ? 'غير محدد' : 'Not specified'}</option>
                <option value="easy">{ar ? 'سهل' : 'Easy'}</option>
                <option value="medium">{ar ? 'متوسط' : 'Medium'}</option>
                <option value="hard">{ar ? 'صعب' : 'Hard'}</option>
              </select>
            </div>
            {/* Tags */}
            <div className="field full">
              <label className="label">
                {ar ? 'الوسوم (مطلوبة للنشر)' : 'Tags (required to publish)'}
              </label>
              {/* Tag chips */}
              <div style={{
                display: 'flex', flexWrap: 'wrap', gap: '.35rem',
                padding: '.4rem .6rem', border: '1.5px solid var(--border)',
                borderRadius: 8, background: 'var(--bg)', minHeight: 40,
                cursor: 'text', alignItems: 'center',
              }}
                onClick={() => document.getElementById('tag-input-field')?.focus()}
              >
                {tags.map(tag => (
                  <span key={tag} style={{
                    display: 'inline-flex', alignItems: 'center', gap: '.25rem',
                    background: 'var(--indigo-100, #e0e7ff)', color: 'var(--indigo-700, #4338ca)',
                    borderRadius: 99, padding: '.15rem .55rem', fontSize: '.78rem', fontWeight: 600,
                  }}>
                    #{tag}
                    <button
                      onClick={() => setTags(prev => prev.filter(t => t !== tag))}
                      aria-label={ar ? `حذف وسم ${tag}` : `Remove tag ${tag}`}
                      style={{
                        background: 'none', border: 'none', cursor: 'pointer',
                        color: 'inherit', padding: 0, lineHeight: 1, opacity: .7,
                        display: 'inline-flex', fontSize: '.72rem',
                      }}
                    >
                      ×
                    </button>
                  </span>
                ))}
                <input
                  id="tag-input-field"
                  type="text"
                  value={tagInput}
                  onChange={e => setTagInput(e.target.value)}
                  onKeyDown={e => {
                    if ((e.key === 'Enter' || e.key === ',') && tagInput.trim()) {
                      e.preventDefault();
                      const newTag = tagInput.trim().replace(/,/g, '').slice(0, 40);
                      if (newTag && !tags.includes(newTag)) setTags(prev => [...prev, newTag]);
                      setTagInput('');
                    } else if (e.key === 'Backspace' && !tagInput && tags.length > 0) {
                      setTags(prev => prev.slice(0, -1));
                    }
                  }}
                  onBlur={() => {
                    if (tagInput.trim()) {
                      const newTag = tagInput.trim().replace(/,/g, '').slice(0, 40);
                      if (newTag && !tags.includes(newTag)) setTags(prev => [...prev, newTag]);
                      setTagInput('');
                    }
                  }}
                  placeholder={tags.length === 0
                    ? (ar ? 'أضف وسوماً… (اضغط Enter أو فاصلة)' : 'Add tags… (Enter or comma)')
                    : ''}
                  style={{
                    border: 'none', outline: 'none', background: 'transparent',
                    color: 'var(--text)', fontFamily: 'inherit', fontSize: '.85rem',
                    minWidth: 140, flex: 1,
                  }}
                />
              </div>
              <p style={{ fontSize: '.74rem', color: 'var(--muted)', marginTop: '.35rem' }}>
                {ar
                  ? 'مثال: STEP، Grammar، Vocabulary، API Testing'
                  : 'e.g. STEP, Grammar, Vocabulary, API Testing — required before you can publish'}
              </p>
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
              <FontAwesomeIcon icon={faClock} /> {duration} {lang === 'ar' ? 'دقيقة' : 'min'}
            </div>
          )}
          {maxAttempts && (
            <div className="stat-chip" style={{ borderColor: 'var(--orange-300)', background: 'rgba(251,146,60,.1)' }}>
              <span className="dot" style={{ background: 'var(--orange-500)' }} />
              <FontAwesomeIcon icon={faRotate} /> {maxAttempts} {lang === 'ar' ? 'محاولة كحد أقصى' : 'max attempts'}
            </div>
          )}
          <div className="stat-chip prev">
            <span className="dot" />
            {allowPrev
              ? (lang === 'ar' ? 'يسمح بالرجوع' : 'Can go back')
              : (lang === 'ar' ? 'لا رجوع' : 'No going back')}
          </div>
        </div>

        {/* ── Questions header ── */}
        <div className="questions-header">
          <div className="section-heading" style={{ margin: 0, flex: 1 }}>
            {lang === 'ar' ? 'الأسئلة' : 'Questions'}
          </div>
          <button className="btn btn-soft" style={{ fontSize: '.82rem', padding: '.4rem 1rem', marginInlineStart: '1rem' }}
            onClick={() => setShowAddModal(true)}>
            + {tr.addQuestion}
          </button>
        </div>

        {/* Drag hint (only when 2+ questions) */}
        {questions.length >= 2 && (
          <div className="drag-hint">
            <FontAwesomeIcon icon={faGripVertical} />
            {tr.dragToReorder}
          </div>
        )}

        {/* Empty state */}
        {questions.length === 0 && (
          <div className="empty-state">
            <div className="empty-icon"><FontAwesomeIcon icon={faNoteSticky} /></div>
            <p>{lang === 'ar' ? 'لا توجد أسئلة بعد، أضف سؤالاً للبدء' : 'No questions yet — add one to get started'}</p>
            <button className="btn btn-primary" onClick={() => setShowAddModal(true)}>
              + {tr.addQuestion}
            </button>
          </div>
        )}

        {/* ── Sortable question list ── */}
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
        >
          <SortableContext items={sortableIds} strategy={verticalListSortingStrategy}>
            {questions.map((q, idx) => (
              <SortableCard key={String(q.id ?? q.orderIndex)} id={String(q.id ?? q.orderIndex)}>
                {(dragHandleProps) => (
                  <div className={`q-card ${editIdx === idx ? 'editing' : ''}`}>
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

                          {/* Options — dynamic add/remove */}
                          <div className="field full">
                            <label className="label">{tr.options}</label>
                            <div className="options-group">
                              {editQ.options.map((opt, oi) => {
                                const isCorrect = isOptionCorrect(opt, editQ.correctAnswer);
                                return (
                                  <div key={oi} className="option-input-wrap" style={{ alignItems: 'center' }}>
                                    {/* Toggle-correct badge */}
                                    <div
                                      title={ar ? 'انقر للتبديل كإجابة صحيحة' : 'Toggle correct answer'}
                                      style={{
                                        width: 28, height: 28, borderRadius: 8, flexShrink: 0,
                                        background: isCorrect ? 'var(--violet-500)' : 'var(--violet-100)',
                                        color: isCorrect ? 'white' : 'var(--violet-600)',
                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        fontSize: '.75rem', fontWeight: 700, cursor: 'pointer',
                                        border: `1.5px solid ${isCorrect ? 'var(--violet-500)' : 'var(--border)'}`,
                                        transition: 'all .15s', userSelect: 'none',
                                      }}
                                      onClick={() => {
                                        const current = parseCorrectAnswers(editQ.correctAnswer);
                                        const optTrimmed = opt.trim();
                                        const newCorrects = current.some(c => c.toLowerCase() === optTrimmed.toLowerCase())
                                          ? current.filter(c => c.toLowerCase() !== optTrimmed.toLowerCase())
                                          : [...current, optTrimmed];
                                        setEditQ({ ...editQ, correctAnswer: serializeCorrectAnswers(newCorrects) });
                                      }}>
                                      {isCorrect ? <FontAwesomeIcon icon={faCheck} /> : String.fromCharCode(65 + oi)}
                                    </div>

                                    <input className="input" type="text" value={opt}
                                      style={{ flex: 1 }}
                                      onChange={e => {
                                        const newOpts = [...editQ.options];
                                        const oldVal = newOpts[oi];
                                        newOpts[oi] = e.target.value;
                                        // keep correctAnswer in sync when single-correct matches this option
                                        const corrects = parseCorrectAnswers(editQ.correctAnswer);
                                        const updatedCorrects = corrects.map(c =>
                                          c.toLowerCase() === oldVal.toLowerCase() ? e.target.value : c
                                        );
                                        setEditQ({ ...editQ, options: newOpts, correctAnswer: serializeCorrectAnswers(updatedCorrects) });
                                      }} />

                                    {/* Remove — only when more than 2 options */}
                                    {editQ.options.length > 2 && (
                                      <button
                                        type="button"
                                        title={ar ? 'حذف الخيار' : 'Remove option'}
                                        onClick={() => {
                                          const newOpts = editQ.options.filter((_, j) => j !== oi);
                                          const optTrimmed = opt.trim();
                                          const corrects = parseCorrectAnswers(editQ.correctAnswer)
                                            .filter(c => c.toLowerCase() !== optTrimmed.toLowerCase());
                                          setEditQ({ ...editQ, options: newOpts, correctAnswer: serializeCorrectAnswers(corrects) });
                                        }}
                                        style={{
                                          background: 'none', border: 'none', cursor: 'pointer',
                                          color: 'var(--muted2)', padding: '.2rem', flexShrink: 0,
                                          display: 'flex', alignItems: 'center',
                                        }}>
                                        <FontAwesomeIcon icon={faTrash} style={{ fontSize: '.75rem' }} />
                                      </button>
                                    )}
                                  </div>
                                );
                              })}
                            </div>

                            {/* Add option */}
                            {editQ.options.length < 8 && (
                              <button
                                type="button"
                                onClick={() => setEditQ({ ...editQ, options: [...editQ.options, ''] })}
                                style={{
                                  marginTop: '.4rem', background: 'none',
                                  border: '1.5px dashed var(--border)', borderRadius: 8,
                                  padding: '.35rem .75rem', cursor: 'pointer', color: 'var(--primary)',
                                  fontSize: '.8rem', fontFamily: 'var(--font)', fontWeight: 600,
                                  display: 'inline-flex', alignItems: 'center', gap: '.35rem',
                                }}>
                                <FontAwesomeIcon icon={faPlus} /> {ar ? 'إضافة خيار' : 'Add Option'}
                              </button>
                            )}
                            <p style={{ fontSize: '.72rem', color: 'var(--muted2)', marginTop: '.3rem', marginBottom: 0 }}>
                              {ar
                                ? 'انقر على الحرف لتحديد / إلغاء تحديد الإجابات الصحيحة. يمكن اختيار إجابات متعددة.'
                                : 'Click a letter to toggle correct answers. Multiple selections allowed.'}
                            </p>
                          </div>

                          <div className="field">
                            <label className="label">{tr.explanation}</label>
                            <input className="input" type="text" value={editQ.explanation}
                              onChange={e => setEditQ({ ...editQ, explanation: e.target.value })} />
                          </div>

                          {/* Image upload */}
                          <div className="field full">
                            <label className="label">
                              {ar ? 'صورة السؤال (اختياري)' : 'Question Image (optional)'}
                            </label>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '.6rem', flexWrap: 'wrap' }}>
                              <label style={{
                                display: 'inline-flex', alignItems: 'center', gap: '.4rem',
                                cursor: editImageUploading ? 'wait' : 'pointer',
                                background: 'var(--violet-100)', color: 'var(--violet-700)',
                                border: '1.5px solid var(--border)', borderRadius: 8,
                                padding: '.35rem .8rem', fontSize: '.82rem', fontWeight: 600,
                                fontFamily: 'var(--font)',
                              }}>
                                <FontAwesomeIcon icon={faArrowUpFromBracket} />
                                {editImageUploading
                                  ? (ar ? 'جارٍ الرفع…' : 'Uploading…')
                                  : (ar ? 'رفع صورة' : 'Upload Image')}
                                <input
                                  type="file" accept="image/*" style={{ display: 'none' }}
                                  disabled={editImageUploading}
                                  onChange={handleEditImageUpload} />
                              </label>
                              {(editPreviewUrl || editQ.imageUrl) && (
                                <button type="button" onClick={() => {
                                    if (editPreviewUrl) URL.revokeObjectURL(editPreviewUrl);
                                    setEditPreviewUrl('');
                                    setEditQ({ ...editQ, imageUrl: null });
                                  }}
                                  style={{
                                    background: 'none', border: 'none', cursor: 'pointer',
                                    color: 'var(--danger, #ef4444)', fontSize: '.8rem', fontWeight: 600,
                                    display: 'inline-flex', alignItems: 'center', gap: '.3rem',
                                    fontFamily: 'var(--font)',
                                  }}>
                                  <FontAwesomeIcon icon={faXmark} /> {ar ? 'إزالة الصورة' : 'Remove Image'}
                                </button>
                              )}
                            </div>
                            {editImageError && (
                              <p style={{ fontSize: '.75rem', color: 'var(--danger, #ef4444)', marginTop: '.3rem' }}>
                                {editImageError}
                              </p>
                            )}
                            {(editPreviewUrl || editQ.imageUrl) && (
                              <div className="img-preview" style={{ marginTop: '.5rem', position: 'relative' }}>
                                {/* Use blob URL first (100% reliable), fall back to normalized server URL */}
                                <img
                                  src={editPreviewUrl || normalizeImageUrl(editQ.imageUrl) || ''}
                                  alt="preview"
                                  onError={e => {
                                    const img = e.target as HTMLImageElement;
                                    img.style.display = 'none';
                                    const msg = img.nextElementSibling as HTMLElement | null;
                                    if (msg) msg.style.display = 'block';
                                  }} />
                                <span style={{ display: 'none', fontSize: '.78rem', color: 'var(--muted2)', fontStyle: 'italic' }}>
                                  {ar ? 'تعذّر تحميل الصورة.' : 'Unable to preview image.'}
                                </span>
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="edit-actions">
                          <button className="btn btn-ghost" style={{ fontSize: '.82rem' }} onClick={cancelEdit}>{tr.cancel}</button>
                          {/* Disabled while image upload is in progress — imageUrl not yet set */}
                          <button className="btn btn-primary"
                            style={{ fontSize: '.82rem', display: 'inline-flex', alignItems: 'center', gap: '.35rem' }}
                            onClick={saveEdit}
                            disabled={editImageUploading}
                            title={editImageUploading ? (ar ? 'يرجى الانتظار حتى يكتمل رفع الصورة' : 'Wait for image upload to finish') : undefined}>
                            {editImageUploading
                              ? <><FontAwesomeIcon icon={faHourglassHalf} /> {ar ? 'يرفع الصورة…' : 'Uploading…'}</>
                              : <><FontAwesomeIcon icon={faCheck} /> {tr.save}</>}
                          </button>
                        </div>
                      </div>
                    ) : (
                      /* ── View mode ── */
                      <div className="q-view">
                        <div className="q-view-top">
                          <div style={{ display: 'flex', gap: '.65rem', flex: 1, minWidth: 0, alignItems: 'flex-start' }}>
                            {/* Drag handle */}
                            <button
                              className="drag-handle"
                              title={tr.dragToReorder}
                              {...dragHandleProps}
                            >
                              <FontAwesomeIcon icon={faGripVertical} />
                            </button>
                            <span className="q-number">{idx + 1}</span>
                            <span className="q-text">
                              {q.questionText || <em style={{ color: 'var(--muted2)', fontStyle: 'italic' }}>{lang === 'ar' ? 'فارغ' : 'Empty question'}</em>}
                            </span>
                          </div>
                          <div className="q-actions">
                            <button className="q-btn" onClick={() => startEdit(idx)}
                              style={{ display: 'inline-flex', alignItems: 'center', gap: '.3rem' }}>
                              <FontAwesomeIcon icon={faPenToSquare} /> {tr.editQuestion}
                            </button>
                            <button className="q-btn danger" onClick={() => deleteQ(idx)}
                              style={{ display: 'inline-flex', alignItems: 'center', gap: '.3rem' }}>
                              <FontAwesomeIcon icon={faXmark} /> {tr.deleteQuestion}
                            </button>
                          </div>
                        </div>

                        <div className="q-options">
                          {q.options.map((opt, oi) => (
                            <span key={oi} className={`q-opt ${isOptionCorrect(opt, q.correctAnswer) ? 'correct' : ''}`}>
                              {opt}
                            </span>
                          ))}
                        </div>

                        {q.imageUrl && (
                          <div className="img-preview" style={{ marginTop: '.85rem' }}>
                            <img
                              src={normalizeImageUrl(q.imageUrl) ?? ''}
                              alt={lang === 'ar' ? 'صورة السؤال' : 'Question image'}
                              onError={e => {
                                const img = e.target as HTMLImageElement;
                                img.style.display = 'none';
                                const msg = img.nextElementSibling as HTMLElement | null;
                                if (msg) msg.style.display = 'block';
                              }}
                            />
                            <span style={{ display: 'none', fontSize: '.78rem', color: 'var(--muted2)', fontStyle: 'italic' }}>
                              {lang === 'ar' ? 'تعذّر تحميل الصورة.' : 'Unable to preview image.'}
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </SortableCard>
            ))}
          </SortableContext>
        </DndContext>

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
