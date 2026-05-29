import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLang } from '../context/LangContext';
import { useT } from '../i18n/translations';
import { useAuth } from '../context/AuthContext';
import { groupApi, quizApi } from '../services/api';
import type { QuizGroup, QuizSummary } from '../types';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faCircleQuestion, faClock, faCalendarDays,
  faPlay, faPenToSquare, faTrash,
  faClipboardList, faWandMagicSparkles, faBookOpen, faFolderOpen,
  faEye, faLock, faGraduationCap, faFolderPlus, faCheck, faXmark, faPlus,
  faFolder, faPencil, faMagnifyingGlass, faArrowUpWideShort,
  faSliders,
} from '@fortawesome/free-solid-svg-icons';
import { swalConfirm, swalError } from '../utils/swal';

type FilterType = 'all' | 'step' | 'normal';
type SortBy = 'newest' | 'oldest' | 'az' | 'za' | 'most' | 'least';
type VisibilityFilter = 'all' | 'public' | 'private';

export default function QuizzesPage() {
  const { lang, isRtl } = useLang();
  const tr              = useT(lang);
  const navigate        = useNavigate();
  const { userId }      = useAuth();
  const ar = lang === 'ar';

  const [quizzes, setQuizzes] = useState<QuizSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState('');

  // ── Group state ────────────────────────────────────────────────────────────
  const [groups,           setGroups]          = useState<QuizGroup[]>([]);
  const [selectedGroupId,  setSelectedGroupId] = useState<number | null>(null);
  const [openFolderMenuId, setOpenFolderMenuId] = useState<number | null>(null);
  const [renamingGroup,    setRenamingGroup]   = useState<{ id: number; name: string } | null>(null);
  const [newGroupName,     setNewGroupName]    = useState('');
  const [showNewGroup,     setShowNewGroup]    = useState(false);
  const renameInputRef = useRef<HTMLInputElement>(null);

  // ── Search / Filter / Sort state ───────────────────────────────────────────
  const [searchRaw,       setSearchRaw]       = useState('');
  const [searchQuery,     setSearchQuery]     = useState('');
  const [filterType,      setFilterType]      = useState<FilterType>('all');
  const [visibilityFilter, setVisibilityFilter] = useState<VisibilityFilter>('all');
  const [sortBy,          setSortBy]          = useState<SortBy>('newest');
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleSearchChange = useCallback((val: string) => {
    // Sanitise: strip leading/trailing control chars but keep letters, numbers, spaces
    const safe = val.replace(/[^\p{L}\p{N}\s.,!?'-]/gu, '').slice(0, 200);
    setSearchRaw(safe);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => setSearchQuery(safe.trim()), 300);
  }, []);

  useEffect(() => () => { if (debounceRef.current) clearTimeout(debounceRef.current); }, []);

  const hasActiveFilters = searchQuery !== '' || filterType !== 'all' || visibilityFilter !== 'all' || sortBy !== 'newest';

  const clearFilters = () => {
    setSearchRaw('');
    setSearchQuery('');
    setFilterType('all');
    setVisibilityFilter('all');
    setSortBy('newest');
  };

  // ── Load quizzes ───────────────────────────────────────────────────────────
  useEffect(() => {
    quizApi.getAll()
      .then(data => setQuizzes(data.filter(q => q.ownerId === userId)))
      .catch(() => setError(tr.errGeneral))
      .finally(() => setLoading(false));
  }, [userId]);

  // ── Load groups ───────────────────────────────────────────────────────────
  useEffect(() => {
    if (userId) groupApi.getAll()
      .then(data => setGroups(Array.isArray(data) ? data : []))
      .catch(() => {});
  }, [userId]);

  // ── Close folder menu on outside click ────────────────────────────────────
  useEffect(() => {
    if (openFolderMenuId === null) return;
    const handler = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest('[data-folder-menu]')) {
        setOpenFolderMenuId(null);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [openFolderMenuId]);

  // Focus rename input when it appears
  useEffect(() => {
    if (renamingGroup) setTimeout(() => renameInputRef.current?.focus(), 50);
  }, [renamingGroup]);

  // ── Derived: group-filtered list ───────────────────────────────────────────
  const safeGroups = Array.isArray(groups) ? groups : [];
  const selectedGroup = safeGroups.find(g => g.id === selectedGroupId) ?? null;
  const groupFilteredQuizzes = selectedGroupId === null
    ? quizzes
    : quizzes.filter(q => selectedGroup?.quizIds.includes(q.id));

  // ── Derived: search + type + sort applied ─────────────────────────────────
  const finalQuizzes = useMemo(() => {
    let list = groupFilteredQuizzes;

    // Search
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      list = list.filter(quiz =>
        quiz.title.toLowerCase().includes(q) ||
        (quiz.description ?? '').toLowerCase().includes(q) ||
        (quiz.examMode ?? '').toLowerCase().includes(q)
      );
    }

    // Type filter
    if (filterType === 'step')   list = list.filter(q => q.examMode === 'step');
    if (filterType === 'normal') list = list.filter(q => q.examMode !== 'step');

    // Visibility filter
    if (visibilityFilter === 'public')  list = list.filter(q => q.isPublic);
    if (visibilityFilter === 'private') list = list.filter(q => !q.isPublic);

    // Sort
    const sorted = [...list];
    switch (sortBy) {
      case 'newest': sorted.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()); break;
      case 'oldest': sorted.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()); break;
      case 'az':     sorted.sort((a, b) => a.title.localeCompare(b.title)); break;
      case 'za':     sorted.sort((a, b) => b.title.localeCompare(a.title)); break;
      case 'most':   sorted.sort((a, b) => b.questionCount - a.questionCount); break;
      case 'least':  sorted.sort((a, b) => a.questionCount - b.questionCount); break;
    }
    return sorted;
  }, [groupFilteredQuizzes, searchQuery, filterType, visibilityFilter, sortBy]);

  // ── Handlers ───────────────────────────────────────────────────────────────
  const handleDelete = async (id: number) => {
    const confirmed = await swalConfirm({
      title:       ar ? 'حذف الاختبار؟' : 'Delete Quiz?',
      text:        ar ? 'لا يمكن التراجع عن هذا الإجراء.' : 'This action cannot be undone.',
      confirmText: ar ? 'حذف' : 'Delete',
      cancelText:  ar ? 'إلغاء' : 'Cancel',
      danger: true,
    });
    if (!confirmed) return;
    try {
      await quizApi.delete(id);
      setQuizzes(prev => prev.filter(q => q.id !== id));
    } catch {
      await swalError(
        ar ? 'فشل في حذف الاختبار. يرجى المحاولة مرة أخرى.' : 'Failed to delete quiz. Please try again.',
        ar ? 'خطأ' : 'Error',
      );
    }
  };

  const handleCreateGroup = async () => {
    const name = newGroupName.trim();
    if (!name) return;
    try {
      const g = await groupApi.create(name);
      setGroups(prev => [...prev, g]);
      setNewGroupName('');
      setShowNewGroup(false);
      setSelectedGroupId(g.id);
    } catch {
      await swalError(ar ? 'فشل في إنشاء المجموعة.' : 'Failed to create collection.');
    }
  };

  const handleDeleteGroup = async (id: number) => {
    const confirmed = await swalConfirm({
      title:       ar ? 'حذف المجموعة؟' : 'Delete Collection?',
      text:        ar ? 'لن يتأثر أي اختبار، فقط المجموعة ستُحذف.' : "Your quizzes won't be affected — only the collection will be removed.",
      confirmText: ar ? 'حذف' : 'Delete',
      cancelText:  ar ? 'إلغاء' : 'Cancel',
      danger: true,
    });
    if (!confirmed) return;
    try {
      await groupApi.delete(id);
      setGroups(prev => prev.filter(g => g.id !== id));
      if (selectedGroupId === id) setSelectedGroupId(null);
    } catch {
      await swalError(ar ? 'فشل في حذف المجموعة.' : 'Failed to delete collection.');
    }
  };

  const handleRenameGroup = async () => {
    if (!renamingGroup) return;
    const name = renamingGroup.name.trim();
    if (!name) { setRenamingGroup(null); return; }
    try {
      const updated = await groupApi.rename(renamingGroup.id, name);
      setGroups(prev => prev.map(g => g.id === updated.id ? { ...g, name: updated.name } : g));
    } catch {
      await swalError(ar ? 'فشل في إعادة التسمية.' : 'Failed to rename collection.');
    } finally {
      setRenamingGroup(null);
    }
  };

  const handleToggleQuizInGroup = async (groupId: number, quizId: number) => {
    const group = safeGroups.find(g => g.id === groupId);
    if (!group) return;
    const inGroup = group.quizIds.includes(quizId);
    try {
      if (inGroup) {
        await groupApi.removeQuiz(groupId, quizId);
        setGroups(prev => prev.map(g =>
          g.id === groupId ? { ...g, quizIds: g.quizIds.filter(id => id !== quizId) } : g
        ));
      } else {
        await groupApi.addQuiz(groupId, quizId);
        setGroups(prev => prev.map(g =>
          g.id === groupId ? { ...g, quizIds: [...g.quizIds, quizId] } : g
        ));
      }
    } catch { /* silent */ }
  };

  const fmt = (iso: string) =>
    new Date(iso).toLocaleDateString(ar ? 'ar-SA' : 'en-US',
      { month: 'short', day: 'numeric', year: 'numeric' });

  const CARD_ACCENTS = [
    'linear-gradient(90deg, var(--indigo-400), var(--sky-400))',
    'linear-gradient(90deg, var(--sky-400), var(--indigo-500))',
    'linear-gradient(90deg, var(--indigo-500), var(--rose-400))',
    'linear-gradient(90deg, var(--rose-300), var(--indigo-400))',
    'linear-gradient(90deg, var(--sky-300), var(--indigo-400))',
  ];

  const selectStyle: React.CSSProperties = {
    padding: '.32rem .65rem', borderRadius: 8, fontSize: '.82rem',
    border: '1.5px solid var(--border)', background: 'var(--bg-surface)',
    color: 'var(--text)', cursor: 'pointer', fontFamily: 'inherit',
    outline: 'none',
  };

  return (
    <div className="page" dir={isRtl ? 'rtl' : 'ltr'}>
      <div className="container-wide">

        {/* ── Page header ── */}
        <div className="page-header" style={{
          display: 'flex', justifyContent: 'space-between',
          alignItems: 'flex-start', marginBottom: '2rem',
          flexWrap: 'wrap', gap: '1rem',
        }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '.65rem', marginBottom: '.4rem' }}>
              <div style={{
                width: 38, height: 38, borderRadius: 10, flexShrink: 0,
                background: 'linear-gradient(135deg, var(--indigo-500), var(--sky-500))',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                color: 'white', fontSize: '1rem',
              }}>
                <FontAwesomeIcon icon={faBookOpen} />
              </div>
              <h1 style={{ fontWeight: 800, fontSize: '1.65rem', letterSpacing: '-.03em' }}>
                {tr.myQuizzesTitle}
              </h1>
            </div>
            <div style={{ display: 'flex', gap: '.5rem', flexWrap: 'wrap' }}>
              <span className="stat-chip">
                <FontAwesomeIcon icon={faClipboardList} />
                {quizzes.length} {ar ? 'اختبار' : quizzes.length === 1 ? 'quiz' : 'quizzes'}
              </span>
              {quizzes.length > 0 && (
                <span className="stat-chip" style={{ background: 'var(--sky-50)', borderColor: 'var(--sky-100)', color: 'var(--sky-700)' }}>
                  <FontAwesomeIcon icon={faCircleQuestion} />
                  {quizzes.reduce((s, q) => s + q.questionCount, 0)} {ar ? 'سؤال إجمالاً' : 'total questions'}
                </span>
              )}
            </div>
          </div>

          <Link to="/" className="btn btn-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: '.4rem' }}>
            <FontAwesomeIcon icon={faWandMagicSparkles} />
            {tr.createQuiz}
          </Link>
        </div>

        {loading && <div className="spinner" />}
        {error   && <div className="alert alert-error">{error}</div>}

        {/* ── Collections bar ── */}
        {!loading && quizzes.length > 0 && (
          <div style={{
            marginBottom: '1.25rem',
            background: 'var(--bg-surface)',
            border: '1.5px solid var(--border)',
            borderRadius: 'var(--radius-xl)',
            padding: '1rem 1.25rem',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '.5rem', marginBottom: '.75rem' }}>
              <FontAwesomeIcon icon={faFolder} style={{ color: 'var(--indigo-500)', fontSize: '.85rem' }} />
              <span style={{ fontWeight: 700, fontSize: '.88rem', color: 'var(--text)' }}>
                {ar ? 'المجموعات' : 'Collections'}
              </span>
            </div>

            <div style={{
              display: 'flex', gap: '.5rem', alignItems: 'center',
              overflowX: 'auto', paddingBottom: '.25rem',
              scrollbarWidth: 'none',
              msOverflowStyle: 'none',
            } as React.CSSProperties}>
              {/* "All" chip */}
              <button
                onClick={() => setSelectedGroupId(null)}
                aria-pressed={selectedGroupId === null}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: '.35rem',
                  padding: '.35rem .85rem', borderRadius: 99, fontSize: '.82rem',
                  fontWeight: 600, cursor: 'pointer', border: '1.5px solid',
                  fontFamily: 'inherit',
                  background: selectedGroupId === null ? 'var(--indigo-500)' : 'transparent',
                  color:      selectedGroupId === null ? 'white' : 'var(--text)',
                  borderColor: selectedGroupId === null ? 'var(--indigo-500)' : 'var(--border)',
                  transition: 'all .15s',
                }}
              >
                <FontAwesomeIcon icon={faClipboardList} style={{ fontSize: '.75rem' }} />
                {ar ? 'الكل' : 'All'}
                <span style={{
                  background: selectedGroupId === null ? 'rgba(255,255,255,.25)' : 'var(--slate-100)',
                  color: selectedGroupId === null ? 'white' : 'var(--muted)',
                  borderRadius: 99, padding: '0 .4rem', fontSize: '.72rem', fontWeight: 700,
                }}>
                  {quizzes.length}
                </span>
              </button>

              {/* Group chips */}
              {safeGroups.map(group => (
                <div key={group.id} style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
                  {renamingGroup?.id === group.id ? (
                    <input
                      ref={renameInputRef}
                      value={renamingGroup.name}
                      aria-label={ar ? 'اسم المجموعة' : 'Collection name'}
                      onChange={e => setRenamingGroup({ ...renamingGroup, name: e.target.value })}
                      onBlur={handleRenameGroup}
                      onKeyDown={e => {
                        if (e.key === 'Enter') handleRenameGroup();
                        if (e.key === 'Escape') setRenamingGroup(null);
                      }}
                      style={{
                        padding: '.3rem .6rem', borderRadius: 8, fontSize: '.82rem',
                        border: '1.5px solid var(--indigo-400)',
                        outline: 'none', fontFamily: 'inherit', minWidth: 80, maxWidth: 160,
                        background: 'var(--bg)', color: 'var(--text)',
                      }}
                    />
                  ) : (
                    <div style={{
                      display: 'inline-flex', alignItems: 'center', gap: '.3rem',
                      padding: '.35rem .85rem', borderRadius: 99, fontSize: '.82rem',
                      fontWeight: 600, border: '1.5px solid',
                      background: selectedGroupId === group.id ? 'var(--indigo-500)' : 'transparent',
                      color:      selectedGroupId === group.id ? 'white' : 'var(--text)',
                      borderColor: selectedGroupId === group.id ? 'var(--indigo-500)' : 'var(--border)',
                      transition: 'all .15s',
                    }}>
                      <button
                        onClick={() => setSelectedGroupId(group.id === selectedGroupId ? null : group.id)}
                        aria-pressed={selectedGroupId === group.id}
                        style={{
                          background: 'none', border: 'none', cursor: 'pointer',
                          display: 'inline-flex', alignItems: 'center', gap: '.3rem',
                          color: 'inherit', padding: 0, fontFamily: 'inherit',
                          fontSize: 'inherit', fontWeight: 'inherit',
                        }}
                      >
                        <FontAwesomeIcon icon={faFolder} style={{ fontSize: '.72rem' }} />
                        {group.name}
                        <span style={{
                          background: selectedGroupId === group.id ? 'rgba(255,255,255,.25)' : 'var(--slate-100)',
                          color: selectedGroupId === group.id ? 'white' : 'var(--muted)',
                          borderRadius: 99, padding: '0 .4rem', fontSize: '.72rem', fontWeight: 700,
                        }}>
                          {group.quizIds.length}
                        </span>
                      </button>
                      <button
                        onClick={() => setRenamingGroup({ id: group.id, name: group.name })}
                        title={ar ? 'إعادة تسمية' : 'Rename'}
                        aria-label={ar ? `إعادة تسمية ${group.name}` : `Rename ${group.name}`}
                        style={{
                          background: 'none', border: 'none', cursor: 'pointer',
                          color: selectedGroupId === group.id ? 'rgba(255,255,255,.7)' : 'var(--muted)',
                          padding: '0 .1rem', fontSize: '.7rem', lineHeight: 1,
                          display: 'inline-flex', alignItems: 'center',
                        }}
                      >
                        <FontAwesomeIcon icon={faPencil} />
                      </button>
                      <button
                        onClick={() => handleDeleteGroup(group.id)}
                        title={ar ? 'حذف' : 'Delete'}
                        aria-label={ar ? `حذف ${group.name}` : `Delete ${group.name}`}
                        style={{
                          background: 'none', border: 'none', cursor: 'pointer',
                          color: selectedGroupId === group.id ? 'rgba(255,255,255,.7)' : 'var(--muted)',
                          padding: '0 .1rem', fontSize: '.7rem', lineHeight: 1,
                          display: 'inline-flex', alignItems: 'center',
                        }}
                      >
                        <FontAwesomeIcon icon={faXmark} />
                      </button>
                    </div>
                  )}
                </div>
              ))}

              {/* New collection */}
              {showNewGroup ? (
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '.35rem' }}>
                  <input
                    autoFocus
                    value={newGroupName}
                    aria-label={ar ? 'اسم المجموعة الجديدة' : 'New collection name'}
                    onChange={e => setNewGroupName(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') handleCreateGroup();
                      if (e.key === 'Escape') { setShowNewGroup(false); setNewGroupName(''); }
                    }}
                    placeholder={ar ? 'اسم المجموعة…' : 'Collection name…'}
                    style={{
                      padding: '.3rem .65rem', borderRadius: 8, fontSize: '.82rem',
                      border: '1.5px solid var(--indigo-400)',
                      outline: 'none', fontFamily: 'inherit', minWidth: 140,
                      background: 'var(--bg)', color: 'var(--text)',
                    }}
                  />
                  <button onClick={handleCreateGroup} className="btn btn-primary"
                    style={{ padding: '.3rem .7rem', fontSize: '.8rem' }}>
                    {ar ? 'إنشاء' : 'Create'}
                  </button>
                  <button onClick={() => { setShowNewGroup(false); setNewGroupName(''); }}
                    className="btn btn-ghost" aria-label={ar ? 'إلغاء' : 'Cancel'}
                    style={{ padding: '.3rem .6rem', fontSize: '.8rem' }}>
                    <FontAwesomeIcon icon={faXmark} />
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => setShowNewGroup(true)}
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: '.35rem',
                    padding: '.35rem .8rem', borderRadius: 99, fontSize: '.82rem',
                    fontWeight: 600, cursor: 'pointer',
                    border: '1.5px dashed var(--border)',
                    background: 'transparent', color: 'var(--muted)',
                    fontFamily: 'inherit', transition: 'all .15s',
                  }}
                >
                  <FontAwesomeIcon icon={faPlus} style={{ fontSize: '.72rem' }} />
                  {ar ? 'مجموعة جديدة' : 'New Collection'}
                </button>
              )}
            </div>

            {selectedGroupId !== null && groupFilteredQuizzes.length === 0 && !loading && (
              <p style={{ color: 'var(--muted)', fontSize: '.83rem', marginTop: '.75rem' }}>
                {ar
                  ? 'لا توجد اختبارات في هذه المجموعة. أضف اختبارات باستخدام زر المجلد على بطاقة الاختبار.'
                  : 'No quizzes in this collection yet. Add quizzes using the folder icon on any quiz card.'}
              </p>
            )}
          </div>
        )}

        {/* ── Search + Filter + Sort bar ── */}
        {!loading && quizzes.length > 0 && (
          <div style={{ marginBottom: '1.25rem' }}>

            {/* Search input */}
            <div style={{ position: 'relative', marginBottom: '.65rem' }}>
              <FontAwesomeIcon
                icon={faMagnifyingGlass}
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  [isRtl ? 'right' : 'left']: '.85rem',
                  top: '50%', transform: 'translateY(-50%)',
                  color: 'var(--muted)', fontSize: '.85rem', pointerEvents: 'none',
                }}
              />
              <input
                type="search"
                value={searchRaw}
                onChange={e => handleSearchChange(e.target.value)}
                placeholder={ar ? 'ابحث باسم الاختبار أو الوصف أو النوع…' : 'Search by title, description, or type…'}
                aria-label={ar ? 'البحث في الاختبارات' : 'Search quizzes'}
                style={{
                  width: '100%', boxSizing: 'border-box',
                  padding: isRtl ? '.65rem .85rem .65rem 2.4rem' : '.65rem 2.4rem .65rem 2.4rem',
                  border: '1.5px solid var(--border)', borderRadius: 'var(--radius-lg)',
                  background: 'var(--bg-surface)', color: 'var(--text)', fontSize: '.9rem',
                  fontFamily: 'inherit', outline: 'none', transition: 'border-color .15s',
                }}
                onFocus={e => { e.currentTarget.style.borderColor = 'var(--indigo-400)'; }}
                onBlur={e  => { e.currentTarget.style.borderColor = 'var(--border)'; }}
              />
              {searchRaw && (
                <button
                  onClick={() => { setSearchRaw(''); setSearchQuery(''); }}
                  aria-label={ar ? 'مسح البحث' : 'Clear search'}
                  style={{
                    position: 'absolute',
                    [isRtl ? 'left' : 'right']: '.75rem',
                    top: '50%', transform: 'translateY(-50%)',
                    background: 'none', border: 'none', cursor: 'pointer',
                    color: 'var(--muted)', padding: '.2rem', lineHeight: 1,
                  }}
                >
                  <FontAwesomeIcon icon={faXmark} />
                </button>
              )}
            </div>

            {/* Filter + Sort row */}
            <div style={{
              display: 'flex', gap: '.6rem', alignItems: 'center',
              overflowX: 'auto', paddingBottom: '.15rem',
              scrollbarWidth: 'none',
            } as React.CSSProperties}>

              {/* Type filter — pills */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '.3rem', flexShrink: 0 }}>
                <FontAwesomeIcon icon={faSliders} style={{ color: 'var(--muted)', fontSize: '.78rem' }} aria-hidden="true" />
                <span style={{ fontSize: '.8rem', color: 'var(--muted)', fontWeight: 600, whiteSpace: 'nowrap', marginRight: '.1rem' }}>
                  {ar ? 'النوع' : 'Type'}
                </span>
                {([['all', ar ? 'الكل' : 'All'], ['step', 'STEP'], ['normal', ar ? 'عادي' : 'Normal']] as [FilterType, string][]).map(([val, label]) => (
                  <button
                    key={val}
                    onClick={() => setFilterType(val)}
                    aria-pressed={filterType === val}
                    style={{
                      padding: '.28rem .65rem', borderRadius: 99, fontSize: '.78rem',
                      fontWeight: 600, cursor: 'pointer', border: '1.5px solid', fontFamily: 'inherit',
                      whiteSpace: 'nowrap', transition: 'all .15s',
                      background: filterType === val
                        ? (val === 'step' ? 'linear-gradient(135deg,#6366f1,#8b5cf6)' : 'var(--indigo-500)')
                        : 'transparent',
                      color:      filterType === val ? 'white' : 'var(--text2)',
                      borderColor: filterType === val
                        ? (val === 'step' ? '#8b5cf6' : 'var(--indigo-500)')
                        : 'var(--border)',
                    }}
                  >{label}</button>
                ))}
              </div>

              {/* Divider */}
              <div style={{ width: 1, height: 22, background: 'var(--border)', flexShrink: 0 }} />

              {/* Visibility filter — pills */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '.3rem', flexShrink: 0 }}>
                <FontAwesomeIcon icon={faEye} style={{ color: 'var(--muted)', fontSize: '.78rem' }} aria-hidden="true" />
                <span style={{ fontSize: '.8rem', color: 'var(--muted)', fontWeight: 600, whiteSpace: 'nowrap', marginRight: '.1rem' }}>
                  {ar ? 'الظهور' : 'Visibility'}
                </span>
                {([
                  ['all', ar ? 'الكل' : 'All', null],
                  ['public', ar ? 'عام' : 'Public', '#10b981'],
                  ['private', ar ? 'خاص' : 'Private', '#f43f5e'],
                ] as [VisibilityFilter, string, string | null][]).map(([val, label, accent]) => (
                  <button
                    key={val}
                    onClick={() => setVisibilityFilter(val)}
                    aria-pressed={visibilityFilter === val}
                    style={{
                      padding: '.28rem .65rem', borderRadius: 99, fontSize: '.78rem',
                      fontWeight: 600, cursor: 'pointer', border: '1.5px solid', fontFamily: 'inherit',
                      whiteSpace: 'nowrap', transition: 'all .15s',
                      background: visibilityFilter === val ? (accent ?? 'var(--indigo-500)') : 'transparent',
                      color:      visibilityFilter === val ? 'white' : 'var(--text2)',
                      borderColor: visibilityFilter === val ? (accent ?? 'var(--indigo-500)') : 'var(--border)',
                    }}
                  >{label}</button>
                ))}
              </div>

              {/* Sort */}
              <label style={{ display: 'flex', alignItems: 'center', gap: '.4rem' }}>
                <FontAwesomeIcon icon={faArrowUpWideShort} style={{ color: 'var(--muted)', fontSize: '.78rem' }} aria-hidden="true" />
                <span style={{ fontSize: '.8rem', color: 'var(--muted)', fontWeight: 600, whiteSpace: 'nowrap' }}>
                  {ar ? 'ترتيب' : 'Sort'}
                </span>
                <select
                  value={sortBy}
                  onChange={e => setSortBy(e.target.value as SortBy)}
                  aria-label={ar ? 'ترتيب الاختبارات' : 'Sort quizzes'}
                  style={selectStyle}
                >
                  <option value="newest">{ar ? 'الأحدث أولاً' : 'Newest first'}</option>
                  <option value="oldest">{ar ? 'الأقدم أولاً' : 'Oldest first'}</option>
                  <option value="az">A → Z</option>
                  <option value="za">Z → A</option>
                  <option value="most">{ar ? 'الأكثر أسئلة' : 'Most questions'}</option>
                  <option value="least">{ar ? 'الأقل أسئلة' : 'Least questions'}</option>
                </select>
              </label>

              {/* Spacer + result count */}
              <span
                aria-live="polite"
                aria-atomic="true"
                style={{ fontSize: '.8rem', color: 'var(--muted)', marginInlineStart: 'auto', whiteSpace: 'nowrap' }}
              >
                {ar
                  ? `عرض ${finalQuizzes.length} من ${groupFilteredQuizzes.length}`
                  : `Showing ${finalQuizzes.length} of ${groupFilteredQuizzes.length} quiz${groupFilteredQuizzes.length !== 1 ? 'zes' : ''}`}
              </span>

              {/* Clear filters */}
              {hasActiveFilters && (
                <button
                  onClick={clearFilters}
                  className="btn btn-ghost"
                  style={{
                    fontSize: '.8rem', padding: '.32rem .7rem',
                    color: 'var(--rose-500)', borderColor: 'var(--rose-200)',
                    display: 'inline-flex', alignItems: 'center', gap: '.35rem',
                  }}
                >
                  <FontAwesomeIcon icon={faXmark} />
                  {ar ? 'مسح الفلاتر' : 'Clear Filters'}
                </button>
              )}
            </div>

            {/* Active filter pills */}
            {hasActiveFilters && (
              <div style={{ display: 'flex', gap: '.4rem', flexWrap: 'wrap', marginTop: '.55rem' }}>
                {searchQuery && (
                  <span style={{
                    display: 'inline-flex', alignItems: 'center', gap: '.3rem',
                    background: 'var(--indigo-50)', color: 'var(--indigo-700)',
                    border: '1px solid var(--indigo-200)',
                    borderRadius: 99, padding: '.18rem .65rem', fontSize: '.75rem', fontWeight: 600,
                  }}>
                    <FontAwesomeIcon icon={faMagnifyingGlass} style={{ fontSize: '.65rem' }} />
                    "{searchQuery}"
                    <button
                      onClick={() => { setSearchRaw(''); setSearchQuery(''); }}
                      aria-label={ar ? 'إزالة البحث' : 'Remove search'}
                      style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit', padding: 0, lineHeight: 1, display: 'inline-flex' }}
                    >
                      <FontAwesomeIcon icon={faXmark} style={{ fontSize: '.65rem' }} />
                    </button>
                  </span>
                )}
                {filterType !== 'all' && (
                  <span style={{
                    display: 'inline-flex', alignItems: 'center', gap: '.3rem',
                    background: 'var(--sky-50)', color: 'var(--sky-700)',
                    border: '1px solid var(--sky-200)',
                    borderRadius: 99, padding: '.18rem .65rem', fontSize: '.75rem', fontWeight: 600,
                  }}>
                    <FontAwesomeIcon icon={faSliders} style={{ fontSize: '.65rem' }} />
                    {filterType === 'step' ? 'STEP' : (ar ? 'عادي' : 'Normal')}
                    <button
                      onClick={() => setFilterType('all')}
                      aria-label={ar ? 'إزالة فلتر النوع' : 'Remove type filter'}
                      style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit', padding: 0, lineHeight: 1, display: 'inline-flex' }}
                    >
                      <FontAwesomeIcon icon={faXmark} style={{ fontSize: '.65rem' }} />
                    </button>
                  </span>
                )}
                {visibilityFilter !== 'all' && (
                  <span style={{
                    display: 'inline-flex', alignItems: 'center', gap: '.3rem',
                    background: visibilityFilter === 'public' ? 'var(--emerald-50,#ecfdf5)' : 'var(--rose-50,#fff1f2)',
                    color:      visibilityFilter === 'public' ? 'var(--emerald-700,#047857)' : 'var(--rose-700,#be123c)',
                    border:     `1px solid ${visibilityFilter === 'public' ? 'var(--emerald-200,#a7f3d0)' : 'var(--rose-200,#fecdd3)'}`,
                    borderRadius: 99, padding: '.18rem .65rem', fontSize: '.75rem', fontWeight: 600,
                  }}>
                    <FontAwesomeIcon icon={visibilityFilter === 'public' ? faEye : faLock} style={{ fontSize: '.65rem' }} />
                    {visibilityFilter === 'public' ? (ar ? 'عام' : 'Public') : (ar ? 'خاص' : 'Private')}
                    <button
                      onClick={() => setVisibilityFilter('all')}
                      aria-label={ar ? 'إزالة فلتر الظهور' : 'Remove visibility filter'}
                      style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit', padding: 0, lineHeight: 1, display: 'inline-flex' }}
                    >
                      <FontAwesomeIcon icon={faXmark} style={{ fontSize: '.65rem' }} />
                    </button>
                  </span>
                )}
                {sortBy !== 'newest' && (
                  <span style={{
                    display: 'inline-flex', alignItems: 'center', gap: '.3rem',
                    background: 'var(--slate-50)', color: 'var(--slate-600)',
                    border: '1px solid var(--slate-200)',
                    borderRadius: 99, padding: '.18rem .65rem', fontSize: '.75rem', fontWeight: 600,
                  }}>
                    <FontAwesomeIcon icon={faArrowUpWideShort} style={{ fontSize: '.65rem' }} />
                    {{ oldest: ar ? 'الأقدم' : 'Oldest', az: 'A→Z', za: 'Z→A', most: ar ? 'أكثر أسئلة' : 'Most Qs', least: ar ? 'أقل أسئلة' : 'Least Qs' }[sortBy]}
                    <button
                      onClick={() => setSortBy('newest')}
                      aria-label={ar ? 'إعادة الترتيب الافتراضي' : 'Reset sort'}
                      style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit', padding: 0, lineHeight: 1, display: 'inline-flex' }}
                    >
                      <FontAwesomeIcon icon={faXmark} style={{ fontSize: '.65rem' }} />
                    </button>
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        {/* ── Empty state (no quizzes at all) ── */}
        {!loading && quizzes.length === 0 && (
          <div style={{
            textAlign: 'center', padding: '5rem 2rem',
            background: 'var(--bg-surface)', borderRadius: 'var(--radius-xl)',
            border: '1.5px dashed var(--slate-200)',
          }}>
            <div style={{
              width: 72, height: 72, borderRadius: '50%', margin: '0 auto 1.25rem',
              background: 'var(--indigo-50)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '2rem', color: 'var(--indigo-300)',
            }}>
              <FontAwesomeIcon icon={faFolderOpen} />
            </div>
            <h3 style={{ fontWeight: 700, marginBottom: '.5rem', fontSize: '1.15rem' }}>
              {tr.noQuizzes}
            </h3>
            <p style={{ color: 'var(--muted)', marginBottom: '1.75rem', maxWidth: 320, margin: '0 auto 1.5rem' }}>
              {tr.noQuizzesHint}
            </p>
            <Link to="/" className="btn btn-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: '.4rem' }}>
              <FontAwesomeIcon icon={faWandMagicSparkles} /> {tr.goToChat}
            </Link>
          </div>
        )}

        {/* ── Empty state (filtered — no matches) ── */}
        {!loading && quizzes.length > 0 && finalQuizzes.length === 0 && (
          <div style={{
            textAlign: 'center', padding: '3.5rem 2rem',
            background: 'var(--bg-surface)', borderRadius: 'var(--radius-xl)',
            border: '1.5px dashed var(--slate-200)',
          }}>
            <div style={{
              width: 60, height: 60, borderRadius: '50%', margin: '0 auto 1rem',
              background: 'var(--slate-100)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '1.6rem', color: 'var(--muted)',
            }}>
              <FontAwesomeIcon icon={faMagnifyingGlass} />
            </div>
            <h3 style={{ fontWeight: 700, marginBottom: '.4rem', fontSize: '1.05rem' }}>
              {ar ? 'لا توجد نتائج' : 'No results found'}
            </h3>
            <p style={{ color: 'var(--muted)', fontSize: '.88rem', marginBottom: '1.25rem' }}>
              {ar
                ? 'لا يوجد اختبار يطابق بحثك أو الفلاتر المحددة.'
                : 'No quizzes match your search or filters.'}
            </p>
            <button onClick={clearFilters} className="btn btn-ghost"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '.4rem' }}>
              <FontAwesomeIcon icon={faXmark} />
              {ar ? 'مسح الفلاتر' : 'Clear Filters'}
            </button>
          </div>
        )}

        {/* ── Quiz grid ── */}
        <div className="quiz-grid">
          {finalQuizzes.map((quiz, idx) => (
            <div
              key={quiz.id}
              className="quiz-card"
              style={{ '--card-accent': CARD_ACCENTS[idx % CARD_ACCENTS.length] } as React.CSSProperties}
            >
              {/* Title + badges */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '.5rem' }}>
                <h3 style={{
                  fontWeight: 700, fontSize: '.975rem', lineHeight: 1.4, flex: 1,
                  wordBreak: 'break-word', overflowWrap: 'anywhere', minWidth: 0,
                }}>
                  {quiz.title}
                </h3>
                <div style={{ display: 'flex', gap: '.3rem', flexShrink: 0, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                  {quiz.examMode === 'step' && (
                    <span style={{
                      display: 'inline-flex', alignItems: 'center', gap: '.3rem',
                      background: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
                      color: 'white', borderRadius: 99,
                      padding: '.18rem .6rem', fontSize: '.65rem',
                      fontWeight: 800, letterSpacing: '.07em', textTransform: 'uppercase',
                    }}>
                      <FontAwesomeIcon icon={faGraduationCap} />
                      STEP
                    </span>
                  )}
                  {quiz.isPublic ? (
                    <span style={{
                      display: 'inline-flex', alignItems: 'center', gap: '.25rem',
                      background: 'rgba(16,185,129,.12)', color: '#059669',
                      border: '1px solid rgba(16,185,129,.3)',
                      borderRadius: 99, padding: '.15rem .55rem', fontSize: '.65rem', fontWeight: 700,
                    }}>
                      <FontAwesomeIcon icon={faEye} style={{ fontSize: '.6rem' }} />
                      {ar ? 'عام' : 'Public'}
                    </span>
                  ) : (
                    <span style={{
                      display: 'inline-flex', alignItems: 'center', gap: '.25rem',
                      background: 'rgba(100,116,139,.1)', color: 'var(--muted)',
                      border: '1px solid rgba(100,116,139,.2)',
                      borderRadius: 99, padding: '.15rem .55rem', fontSize: '.65rem', fontWeight: 700,
                    }}>
                      <FontAwesomeIcon icon={faLock} style={{ fontSize: '.6rem' }} />
                      {ar ? 'خاص' : 'Private'}
                    </span>
                  )}
                </div>
              </div>

              {/* Description */}
              {quiz.description && (
                <p style={{ color: 'var(--muted)', fontSize: '.82rem', lineHeight: 1.55 }}>
                  {quiz.description}
                </p>
              )}

              {/* Metadata badges */}
              <div style={{ display: 'flex', gap: '.35rem', flexWrap: 'wrap' }}>
                <span className="badge badge-violet">
                  <FontAwesomeIcon icon={faCircleQuestion} />
                  {quiz.questionCount} {tr.questions}
                </span>
                {quiz.timeLimitSeconds && (
                  <span className="badge badge-warn">
                    <FontAwesomeIcon icon={faClock} />
                    {Math.floor(quiz.timeLimitSeconds / 60)}{ar ? ' دق' : ' min'}
                  </span>
                )}
              </div>

              {/* Date */}
              <p style={{
                color: 'var(--muted2)', fontSize: '.74rem', marginTop: 'auto',
                display: 'flex', alignItems: 'center', gap: '.3rem',
              }}>
                <FontAwesomeIcon icon={faCalendarDays} />
                {tr.created}: {fmt(quiz.createdAt)}
              </p>

              {/* Action buttons — owner vs viewer */}
              {quiz.ownerId === userId ? (
                <div style={{ display: 'flex', gap: '.4rem', marginTop: '.1rem' }}>
                  <button
                    className="btn btn-primary"
                    style={{ flex: 1, fontSize: '.84rem', padding: '.5rem', justifyContent: 'center' }}
                    onClick={() => navigate(
                      quiz.examMode === 'step'
                        ? `/step/exam/${quiz.id}`
                        : `/quiz/details/${quiz.id}`
                    )}
                  >
                    <FontAwesomeIcon icon={quiz.examMode === 'step' ? faGraduationCap : faPlay} />
                    {quiz.examMode === 'step'
                      ? (ar ? 'ابدأ محاكاة STEP' : 'Start STEP Exam')
                      : tr.takeQuiz}
                  </button>

                  {/* Folder / Add-to-collection */}
                  <div style={{ position: 'relative' }} data-folder-menu>
                    <button
                      className="btn btn-ghost"
                      title={ar ? 'أضف إلى مجموعة' : 'Add to collection'}
                      aria-label={ar ? 'أضف إلى مجموعة' : 'Add to collection'}
                      aria-expanded={openFolderMenuId === quiz.id}
                      style={{ fontSize: '.82rem', padding: '.5rem .7rem' }}
                      onClick={() => setOpenFolderMenuId(prev => prev === quiz.id ? null : quiz.id)}
                    >
                      <FontAwesomeIcon icon={faFolderPlus} />
                    </button>
                    {openFolderMenuId === quiz.id && (
                      <div
                        role="menu"
                        aria-label={ar ? 'المجموعات' : 'Collections'}
                        style={{
                          position: 'absolute', bottom: 'calc(100% + .4rem)',
                          [isRtl ? 'right' : 'left']: 0,
                          background: 'var(--bg-surface)',
                          border: '1.5px solid var(--border)',
                          borderRadius: 'var(--radius-lg)',
                          boxShadow: '0 8px 24px rgba(0,0,0,.12)',
                          minWidth: 190, zIndex: 100,
                          padding: '.35rem 0',
                        }}
                      >
                        {safeGroups.length === 0 ? (
                          <div style={{ padding: '.6rem 1rem', color: 'var(--muted)', fontSize: '.8rem' }}>
                            {ar ? 'لا توجد مجموعات. أنشئ واحدة أولاً.' : 'No collections yet. Create one first.'}
                          </div>
                        ) : safeGroups.map(group => {
                          const inGroup = group.quizIds.includes(quiz.id);
                          return (
                            <button
                              key={group.id}
                              role="menuitemcheckbox"
                              aria-checked={inGroup}
                              onClick={() => handleToggleQuizInGroup(group.id, quiz.id)}
                              style={{
                                width: '100%', textAlign: isRtl ? 'right' : 'left',
                                padding: '.5rem 1rem', background: 'none', border: 'none',
                                cursor: 'pointer', display: 'flex', alignItems: 'center',
                                gap: '.6rem', fontSize: '.83rem', color: 'var(--text)',
                                fontFamily: 'inherit',
                              }}
                              onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-hover, var(--slate-50))')}
                              onMouseLeave={e => (e.currentTarget.style.background = 'none')}
                            >
                              <span style={{
                                width: 15, height: 15, borderRadius: 4, flexShrink: 0,
                                border: '1.5px solid var(--border)',
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                background: inGroup ? 'var(--indigo-500)' : 'transparent',
                                color: 'white', fontSize: '.6rem',
                              }}>
                                {inGroup && <FontAwesomeIcon icon={faCheck} />}
                              </span>
                              <FontAwesomeIcon icon={faFolder} style={{ color: 'var(--indigo-400)', fontSize: '.78rem' }} />
                              <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {group.name}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <button
                    className="btn btn-ghost"
                    title={ar ? 'تعديل' : 'Edit'}
                    aria-label={ar ? `تعديل ${quiz.title}` : `Edit ${quiz.title}`}
                    style={{ fontSize: '.82rem', padding: '.5rem .7rem' }}
                    onClick={() => navigate(`/quiz/edit/${quiz.id}`)}
                  >
                    <FontAwesomeIcon icon={faPenToSquare} />
                  </button>
                  <button
                    className="btn btn-ghost"
                    title={ar ? 'حذف' : 'Delete'}
                    aria-label={ar ? `حذف ${quiz.title}` : `Delete ${quiz.title}`}
                    style={{
                      fontSize: '.82rem', padding: '.5rem .7rem',
                      color: 'var(--rose-500)', borderColor: 'var(--rose-200)',
                    }}
                    onClick={() => handleDelete(quiz.id)}
                  >
                    <FontAwesomeIcon icon={faTrash} />
                  </button>
                </div>
              ) : (
                <div style={{ display: 'flex', gap: '.4rem', marginTop: '.1rem' }}>
                  <button
                    className="btn btn-primary"
                    style={{ flex: 1, fontSize: '.84rem', padding: '.5rem', justifyContent: 'center' }}
                    onClick={() => navigate(
                      quiz.examMode === 'step'
                        ? `/step/exam/${quiz.id}`
                        : `/quiz/details/${quiz.id}`
                    )}
                  >
                    <FontAwesomeIcon icon={quiz.examMode === 'step' ? faGraduationCap : faPlay} />
                    {quiz.examMode === 'step'
                      ? (ar ? 'ابدأ محاكاة STEP' : 'Start STEP Exam')
                      : tr.takeQuiz}
                  </button>
                  {quiz.examMode !== 'step' && (
                    <button
                      className="btn btn-ghost"
                      title={ar ? 'عرض التفاصيل' : 'View details'}
                      aria-label={ar ? `عرض تفاصيل ${quiz.title}` : `View details of ${quiz.title}`}
                      style={{ fontSize: '.82rem', padding: '.5rem .7rem' }}
                      onClick={() => navigate(`/quiz/details/${quiz.id}`)}
                    >
                      <FontAwesomeIcon icon={faEye} />
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>

      </div>
    </div>
  );
}
