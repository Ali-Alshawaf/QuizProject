import { useCallback, useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faGlobe, faSearch, faHeart, faUsers,
  faBookOpen, faCircleNotch, faRss, faChevronDown,
  faLayerGroup, faBrain, faTimes, faSortAmountDown,
} from '@fortawesome/free-solid-svg-icons';
import { faHeart as faHeartReg } from '@fortawesome/free-regular-svg-icons';
import { useLang } from '../context/LangContext';
import { useAuth } from '../context/AuthContext';
import { useCommunityFeed } from '../hooks/useCommunityFeed';
import { communityApi } from '../services/api';
import type { CommunityQuiz } from '../types';
import StarRating from '../components/StarRating';

const T = {
  en: {
    title: 'Community', subtitle: 'Discover and try quizzes shared by the community',
    searchPlaceholder: 'Search quizzes…', sortNewest: 'Newest', sortPopular: 'Most Attempted',
    sortRated: 'Top Rated', all: 'All', step: 'Step-based', normal: 'Standard',
    easy: 'Easy', medium: 'Medium', hard: 'Hard',
    type: 'Type', difficulty: 'Difficulty', sort: 'Sort by',
    takeQuiz: 'Take Quiz', questions: 'Questions', attempts: 'Attempts',
    loadMore: 'Load more', loading: 'Loading…', noResults: 'No quizzes found.',
    loginToRate: 'Log in to rate or like', by: 'by', tags: 'Tags',
    loginToLike: 'Log in to like',
  },
  ar: {
    title: 'المجتمع', subtitle: 'اكتشف اختبارات مشاركة من المجتمع وجرّبها',
    searchPlaceholder: 'ابحث عن اختبارات…', sortNewest: 'الأحدث', sortPopular: 'الأكثر محاولة',
    sortRated: 'الأعلى تقييمًا', all: 'الكل', step: 'تدريجي', normal: 'عادي',
    easy: 'سهل', medium: 'متوسط', hard: 'صعب',
    type: 'النوع', difficulty: 'الصعوبة', sort: 'الترتيب',
    takeQuiz: 'ابدأ الاختبار', questions: 'سؤال', attempts: 'محاولة',
    loadMore: 'تحميل المزيد', loading: 'جارٍ التحميل…', noResults: 'لا توجد اختبارات.',
    loginToRate: 'سجّل دخولك للتقييم أو الإعجاب', by: 'بواسطة', tags: 'الوسوم',
    loginToLike: 'سجّل دخولك للإعجاب',
  },
};

const DIFF_COLORS: Record<string, { bg: string; color: string; border: string }> = {
  easy:   { bg: 'var(--emerald-50,#ecfdf5)', color: 'var(--emerald-700,#047857)', border: 'var(--emerald-200,#a7f3d0)' },
  medium: { bg: 'var(--amber-50,#fffbeb)',   color: 'var(--amber-700,#b45309)',   border: 'var(--amber-200,#fde68a)'   },
  hard:   { bg: 'var(--rose-50,#fff1f2)',     color: 'var(--rose-700,#be123c)',     border: 'var(--rose-200,#fecdd3)'    },
};

const AVATAR_COLORS = [
  ['#6366f1','#8b5cf6'], ['#0ea5e9','#6366f1'], ['#f59e0b','#ef4444'],
  ['#10b981','#0ea5e9'], ['#ec4899','#f59e0b'], ['#14b8a6','#6366f1'],
];

function getAvatarGradient(name: string) {
  const idx = name.charCodeAt(0) % AVATAR_COLORS.length;
  const [a, b] = AVATAR_COLORS[idx];
  return `linear-gradient(135deg, ${a}, ${b})`;
}

function QuizCard({ quiz, ar, tr, isAuthenticated, onLike, onRate, onTake }: {
  quiz: CommunityQuiz;
  ar: boolean;
  tr: typeof T.en;
  isAuthenticated: boolean;
  onLike: (id: number) => void;
  onRate: (id: number, rating: number) => void;
  onTake: (quiz: CommunityQuiz) => void;
}) {
  const tags = quiz.tags ? quiz.tags.split(',').map(t => t.trim()).filter(Boolean) : [];
  const diff = quiz.difficulty?.toLowerCase();
  const diffStyle = diff && DIFF_COLORS[diff] ? DIFF_COLORS[diff] : null;

  const createdDate = new Date(quiz.createdAt).toLocaleDateString(ar ? 'ar-SA' : 'en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
  });

  const avatarGradient = getAvatarGradient(quiz.creatorName || 'U');
  const initial = (quiz.creatorName || 'U').charAt(0).toUpperCase();

  const accentColor = quiz.examMode === 'step'
    ? 'linear-gradient(90deg,#6366f1,#8b5cf6)'
    : 'linear-gradient(90deg,#0ea5e9,#6366f1)';

  return (
    <div style={{
      background: 'var(--bg-surface)',
      border: '1.5px solid var(--border)',
      borderRadius: '1rem',
      display: 'flex',
      flexDirection: 'column',
      overflow: 'hidden',
      transition: 'box-shadow .2s, border-color .2s, transform .2s',
    }}
      onMouseEnter={e => {
        const el = e.currentTarget as HTMLDivElement;
        el.style.boxShadow = '0 8px 32px rgba(99,102,241,.13)';
        el.style.borderColor = 'var(--indigo-300,#a5b4fc)';
        el.style.transform = 'translateY(-2px)';
      }}
      onMouseLeave={e => {
        const el = e.currentTarget as HTMLDivElement;
        el.style.boxShadow = '';
        el.style.borderColor = 'var(--border)';
        el.style.transform = '';
      }}
    >
      {/* Accent bar */}
      <div style={{ height: 4, background: accentColor, flexShrink: 0 }} />

      <div style={{ padding: '1.1rem 1.2rem', display: 'flex', flexDirection: 'column', gap: '.75rem', flex: 1 }}>

        {/* Header: creator + like */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '.55rem', minWidth: 0 }}>
            {/* Avatar */}
            <div style={{
              width: 32, height: 32, borderRadius: '50%',
              background: avatarGradient,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: '#fff', fontSize: '.8rem', fontWeight: 700, flexShrink: 0,
            }}>
              {initial}
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '.82rem', fontWeight: 700, color: 'var(--text)', lineHeight: 1.2 }}>
                {quiz.creatorName}
              </div>
              <div style={{ fontSize: '.73rem', color: 'var(--muted)' }}>{createdDate}</div>
            </div>
          </div>

          {/* Like button */}
          <button
            onClick={() => isAuthenticated ? onLike(quiz.id) : undefined}
            title={isAuthenticated ? undefined : tr.loginToLike}
            style={{
              background: quiz.userHasLiked ? 'var(--rose-50,#fff1f2)' : 'var(--bg)',
              border: `1.5px solid ${quiz.userHasLiked ? 'var(--rose-300,#fda4af)' : 'var(--border)'}`,
              borderRadius: 99,
              padding: '.28rem .65rem',
              display: 'flex', alignItems: 'center', gap: '.3rem',
              cursor: isAuthenticated ? 'pointer' : 'default',
              color: quiz.userHasLiked ? 'var(--rose-500,#f43f5e)' : 'var(--muted)',
              fontSize: '.8rem', fontWeight: 700,
              transition: 'all .15s',
              flexShrink: 0,
            }}
          >
            <FontAwesomeIcon icon={quiz.userHasLiked ? faHeart : faHeartReg} style={{ fontSize: '.75rem' }} />
            {quiz.likeCount}
          </button>
        </div>

        {/* Title */}
        <h3 style={{
          margin: 0, fontSize: '1rem', fontWeight: 700,
          color: 'var(--text)', lineHeight: 1.35,
          display: '-webkit-box', WebkitLineClamp: 2,
          WebkitBoxOrient: 'vertical', overflow: 'hidden',
          wordBreak: 'break-word', overflowWrap: 'break-word',
        }}>
          {quiz.title}
        </h3>

        {/* Description */}
        {quiz.description && (
          <p style={{
            margin: 0, fontSize: '.82rem', color: 'var(--muted)',
            lineHeight: 1.55, display: '-webkit-box',
            WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden',
          }}>
            {quiz.description}
          </p>
        )}

        {/* Badges */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.35rem', alignItems: 'center' }}>
          {quiz.examMode === 'step' && (
            <span style={{
              background: 'var(--indigo-50,#eef2ff)', color: 'var(--indigo-600,#4f46e5)',
              border: '1px solid var(--indigo-200,#c7d2fe)',
              borderRadius: 99, padding: '.2rem .6rem', fontSize: '.72rem', fontWeight: 700,
              display: 'inline-flex', alignItems: 'center', gap: '.25rem',
            }}>
              <FontAwesomeIcon icon={faLayerGroup} style={{ fontSize: '.62rem' }} />
              {tr.step}
            </span>
          )}
          {diffStyle && (
            <span style={{
              background: diffStyle.bg, color: diffStyle.color,
              border: `1px solid ${diffStyle.border}`,
              borderRadius: 99, padding: '.2rem .6rem', fontSize: '.72rem', fontWeight: 700,
              display: 'inline-flex', alignItems: 'center', gap: '.25rem',
            }}>
              <FontAwesomeIcon icon={faBrain} style={{ fontSize: '.62rem' }} />
              {diff === 'easy' ? tr.easy : diff === 'medium' ? tr.medium : tr.hard}
            </span>
          )}
          {quiz.domain && (
            <span style={{
              background: 'var(--sky-50,#f0f9ff)', color: 'var(--sky-700,#0369a1)',
              border: '1px solid var(--sky-200,#bae6fd)',
              borderRadius: 99, padding: '.2rem .6rem', fontSize: '.72rem', fontWeight: 600,
              display: 'inline-flex', alignItems: 'center', gap: '.25rem',
            }}>
              <FontAwesomeIcon icon={faGlobe} style={{ fontSize: '.62rem' }} />
              {quiz.domain}
            </span>
          )}
          {tags.slice(0, 3).map(tag => (
            <span key={tag} style={{
              background: 'var(--slate-100,#f1f5f9)', color: 'var(--slate-500,#64748b)',
              border: '1px solid var(--slate-200,#e2e8f0)',
              borderRadius: 99, padding: '.2rem .55rem', fontSize: '.72rem',
            }}>
              #{tag}
            </span>
          ))}
          {tags.length > 3 && (
            <span style={{ fontSize: '.72rem', color: 'var(--muted)', fontWeight: 600 }}>+{tags.length - 3}</span>
          )}
        </div>

        {/* Stats row */}
        <div style={{
          display: 'flex', alignItems: 'center',
          gap: '1rem', fontSize: '.8rem', color: 'var(--muted)',
          borderTop: '1px solid var(--border)', paddingTop: '.7rem',
          marginTop: 'auto',
        }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: '.3rem' }}>
            <FontAwesomeIcon icon={faBookOpen} style={{ fontSize: '.68rem', color: 'var(--indigo-400,#818cf8)' }} />
            <strong style={{ color: 'var(--text)', fontWeight: 600 }}>{quiz.questionCount}</strong> {tr.questions}
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: '.3rem' }}>
            <FontAwesomeIcon icon={faUsers} style={{ fontSize: '.68rem', color: 'var(--sky-400,#38bdf8)' }} />
            <strong style={{ color: 'var(--text)', fontWeight: 600 }}>{quiz.attemptCount}</strong> {tr.attempts}
          </span>
        </div>

        {/* Rating row */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          gap: '.5rem',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '.4rem' }}>
            <StarRating
              value={quiz.userRating ?? (quiz.averageRating > 0 ? quiz.averageRating : null)}
              onChange={isAuthenticated ? (r) => onRate(quiz.id, r) : undefined}
            />
            {quiz.ratingCount > 0 ? (
              <span style={{
                fontSize: '.78rem', color: 'var(--muted)',
                display: 'flex', alignItems: 'center', gap: '.25rem',
              }}>
                <strong style={{ color: 'var(--text)', fontWeight: 700 }}>{quiz.averageRating.toFixed(1)}</strong>
                <span style={{ opacity: .5 }}>·</span>
                {quiz.ratingCount} {quiz.ratingCount === 1 ? 'rating' : 'ratings'}
              </span>
            ) : (
              <span style={{ fontSize: '.75rem', color: 'var(--muted)', opacity: .7 }}>
                {isAuthenticated ? 'Rate this quiz' : 'No ratings yet'}
              </span>
            )}
          </div>
        </div>

        {/* Action button */}
        <button
          className="btn btn-primary"
          style={{
            width: '100%', justifyContent: 'center',
            display: 'flex', alignItems: 'center', gap: '.45rem',
            borderRadius: '.65rem', padding: '.6rem',
            fontSize: '.9rem', fontWeight: 700,
          }}
          onClick={() => onTake(quiz)}
        >
          <FontAwesomeIcon icon={faRss} style={{ fontSize: '.82rem' }} />
          {tr.takeQuiz}
        </button>
      </div>
    </div>
  );
}

export default function CommunityPage() {
  const { lang } = useLang();
  const ar = lang === 'ar';
  const tr = ar ? T.ar : T.en;
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();

  const {
    quizzes, setQuizzes, total, loading, loadingMore, error,
    search, setSearch, filterType, setFilterType,
    filterDiff, setFilterDiff, sortBy, setSortBy,
    loadMore,
  } = useCommunityFeed(ar);

  const [searchInput, setSearchInput] = useState('');

  // Live search with 350ms debounce
  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchInput), 350);
    return () => clearTimeout(timer);
  }, [searchInput, setSearch]);

  const handleLike = useCallback(async (id: number) => {
    try {
      const res = await communityApi.toggleLike(id);
      setQuizzes(prev =>
        prev.map(q => q.id === id
          ? { ...q, userHasLiked: res.liked, likeCount: res.likeCount }
          : q
        )
      );
    } catch { /* ignore */ }
  }, [setQuizzes]);

  const handleRate = useCallback(async (id: number, rating: number) => {
    try {
      const res = await communityApi.rate(id, rating);
      setQuizzes(prev =>
        prev.map(q => q.id === id
          ? { ...q, userRating: res.userRating, averageRating: res.averageRating, ratingCount: res.ratingCount }
          : q
        )
      );
    } catch { /* ignore */ }
  }, [setQuizzes]);

  const handleTake = useCallback(async (quiz: CommunityQuiz) => {
    try { await communityApi.incrementAttempt(quiz.id); } catch { /* ignore */ }
    if (quiz.examMode === 'step') {
      navigate(`/step/exam/${quiz.id}`);
    } else {
      navigate(`/quiz/${quiz.id}`);
    }
  }, [navigate]);

  const hasMore = quizzes.length < total;

  return (
    <div className="page" dir={ar ? 'rtl' : 'ltr'}>
      <div className="container-wide">

        {/* ── Page header ── */}
        <div className="page-header" style={{ marginBottom: '1.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '.75rem', marginBottom: '.4rem' }}>
            <span style={{
              width: 40, height: 40, borderRadius: 12,
              background: 'linear-gradient(135deg, var(--indigo-500), var(--sky-500))',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: '#fff', fontSize: '1.1rem', flexShrink: 0,
            }}>
              <FontAwesomeIcon icon={faGlobe} />
            </span>
            <div>
              <h1 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 800 }}>{tr.title}</h1>
              <p style={{ margin: 0, color: 'var(--muted)', fontSize: '.88rem' }}>{tr.subtitle}</p>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '.5rem', flexWrap: 'wrap', marginTop: '.75rem' }}>
            <span className="stat-chip">
              <FontAwesomeIcon icon={faBookOpen} style={{ fontSize: '.75rem' }} />
              {total} {ar ? 'اختبار' : 'quizzes'}
            </span>
          </div>
        </div>

        {/* ── Search + Filters ── */}
        <div style={{
          background: 'var(--bg-surface)', border: '1.5px solid var(--border)',
          borderRadius: 'var(--radius-xl)', padding: '1rem 1.25rem',
          marginBottom: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem',
        }}>
          {/* Search bar */}
          <div style={{ position: 'relative' }}>
            <FontAwesomeIcon icon={faSearch} style={{
              position: 'absolute',
              left: ar ? 'auto' : '1rem', right: ar ? '1rem' : 'auto',
              top: '50%', transform: 'translateY(-50%)',
              color: 'var(--muted)', fontSize: '.9rem', pointerEvents: 'none',
            }} />
            <input
              type="text"
              placeholder={tr.searchPlaceholder}
              value={searchInput}
              onChange={e => setSearchInput(e.target.value)}
              style={{
                width: '100%', padding: '.7rem 1rem',
                paddingLeft: ar ? '1rem' : '2.75rem',
                paddingRight: ar ? '2.75rem' : searchInput ? '2.75rem' : '1rem',
                borderRadius: 'var(--radius-xl)', border: '1.5px solid var(--border)',
                background: 'var(--bg)', color: 'var(--text)',
                fontSize: '.95rem', fontFamily: 'inherit', outline: 'none',
                boxSizing: 'border-box',
                transition: 'border-color .15s',
              }}
              onFocus={e => (e.target.style.borderColor = 'var(--indigo-400,#818cf8)')}
              onBlur={e => (e.target.style.borderColor = 'var(--border)')}
            />
            {searchInput && (
              <button
                onClick={() => setSearchInput('')}
                style={{
                  position: 'absolute',
                  right: ar ? 'auto' : '0.85rem', left: ar ? '0.85rem' : 'auto',
                  top: '50%', transform: 'translateY(-50%)',
                  background: 'none', border: 'none', cursor: 'pointer',
                  color: 'var(--muted)', fontSize: '.8rem', padding: '.2rem',
                  display: 'flex', alignItems: 'center',
                }}
              >
                <FontAwesomeIcon icon={faTimes} />
              </button>
            )}
          </div>

          {/* Filter rows */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '.6rem' }}>

            {/* Type + Difficulty on one row */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.75rem', alignItems: 'center' }}>
              {/* Type pills */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '.35rem', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '.75rem', color: 'var(--muted)', fontWeight: 600, whiteSpace: 'nowrap' }}>{tr.type}:</span>
                {([['', tr.all], ['step', tr.step], ['normal', tr.normal]] as [string, string][]).map(([val, label]) => (
                  <button key={val} onClick={() => setFilterType(val)} style={{
                    padding: '.25rem .75rem', borderRadius: 99, fontSize: '.78rem', fontWeight: 600,
                    border: `1.5px solid ${filterType === val ? 'var(--indigo-400,#818cf8)' : 'var(--border)'}`,
                    background: filterType === val ? 'var(--indigo-50,#eef2ff)' : 'var(--bg)',
                    color: filterType === val ? 'var(--indigo-600,#4f46e5)' : 'var(--muted)',
                    cursor: 'pointer', transition: 'all .15s', whiteSpace: 'nowrap',
                  }}>{label}</button>
                ))}
              </div>

              <div style={{ width: 1, height: 18, background: 'var(--border)', flexShrink: 0 }} />

              {/* Difficulty pills */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '.35rem', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '.75rem', color: 'var(--muted)', fontWeight: 600, whiteSpace: 'nowrap' }}>{tr.difficulty}:</span>
                {([
                  ['', tr.all, 'var(--border)', 'var(--bg)', 'var(--muted)'],
                  ['easy', tr.easy, '#a7f3d0', '#ecfdf5', '#047857'],
                  ['medium', tr.medium, '#fde68a', '#fffbeb', '#b45309'],
                  ['hard', tr.hard, '#fecdd3', '#fff1f2', '#be123c'],
                ] as [string, string, string, string, string][]).map(([val, label, border, bg, color]) => (
                  <button key={val} onClick={() => setFilterDiff(val)} style={{
                    padding: '.25rem .75rem', borderRadius: 99, fontSize: '.78rem', fontWeight: 600,
                    border: `1.5px solid ${filterDiff === val ? border : 'var(--border)'}`,
                    background: filterDiff === val ? bg : 'var(--bg)',
                    color: filterDiff === val ? color : 'var(--muted)',
                    cursor: 'pointer', transition: 'all .15s', whiteSpace: 'nowrap',
                  }}>{label}</button>
                ))}
              </div>
            </div>

            {/* Sort row */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '.35rem', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '.75rem', color: 'var(--muted)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '.3rem', whiteSpace: 'nowrap' }}>
                <FontAwesomeIcon icon={faSortAmountDown} style={{ fontSize: '.7rem' }} />
                {tr.sort}:
              </span>
              {([
                ['newest', tr.sortNewest],
                ['popular', tr.sortPopular],
                ['rated', tr.sortRated],
              ] as [string, string][]).map(([val, label]) => (
                <button key={val} onClick={() => setSortBy(val as 'newest' | 'popular' | 'rated')} style={{
                  padding: '.28rem .85rem', borderRadius: 99, fontSize: '.78rem', fontWeight: 700,
                  border: `1.5px solid ${sortBy === val ? 'var(--indigo-400,#818cf8)' : 'var(--border)'}`,
                  background: sortBy === val ? 'linear-gradient(135deg,var(--indigo-500,#6366f1),var(--sky-500,#0ea5e9))' : 'var(--bg)',
                  color: sortBy === val ? '#fff' : 'var(--muted)',
                  cursor: 'pointer', transition: 'all .15s', whiteSpace: 'nowrap',
                }}>{label}</button>
              ))}

              {/* Clear filters */}
              {(filterType || filterDiff || searchInput) && (
                <button
                  onClick={() => { setFilterType(''); setFilterDiff(''); setSearchInput(''); }}
                  style={{
                    marginLeft: 'auto', padding: '.28rem .75rem', borderRadius: 99,
                    fontSize: '.75rem', fontWeight: 600, border: '1.5px solid var(--border)',
                    background: 'var(--bg)', color: 'var(--muted)', cursor: 'pointer',
                    display: 'flex', alignItems: 'center', gap: '.3rem', transition: 'all .15s',
                  }}
                >
                  <FontAwesomeIcon icon={faTimes} style={{ fontSize: '.68rem' }} />
                  {ar ? 'مسح الفلاتر' : 'Clear filters'}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* ── States ── */}
        {loading && (
          <div style={{ display: 'flex', justifyContent: 'center', padding: '3rem 0' }}>
            <FontAwesomeIcon icon={faCircleNotch} spin style={{ fontSize: '1.8rem', color: 'var(--indigo-400)' }} />
          </div>
        )}
        {error && <div className="alert alert-error">{error}</div>}

        {!loading && quizzes.length === 0 && !error && (
          <div style={{ textAlign: 'center', padding: '3rem 0', color: 'var(--muted)' }}>
            <FontAwesomeIcon icon={faGlobe} style={{ fontSize: '2rem', marginBottom: '.75rem', opacity: .3 }} />
            <p style={{ margin: 0 }}>{tr.noResults}</p>
          </div>
        )}

        {/* ── Quiz grid ── */}
        {quizzes.length > 0 && (
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%,320px),1fr))',
            gap: '1rem',
          }}>
            {quizzes.map(quiz => (
              <QuizCard
                key={quiz.id}
                quiz={quiz}
                ar={ar}
                tr={tr}
                isAuthenticated={isAuthenticated}
                onLike={handleLike}
                onRate={handleRate}
                onTake={handleTake}
              />
            ))}
          </div>
        )}

        {/* ── Load more ── */}
        {hasMore && !loading && (
          <div style={{ display: 'flex', justifyContent: 'center', marginTop: '1.5rem' }}>
            <button
              className="btn btn-secondary"
              disabled={loadingMore}
              onClick={loadMore}
              style={{ display: 'flex', alignItems: 'center', gap: '.5rem' }}
            >
              {loadingMore
                ? <FontAwesomeIcon icon={faCircleNotch} spin />
                : <FontAwesomeIcon icon={faChevronDown} />}
              {loadingMore ? tr.loading : tr.loadMore}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

