import { useState, useCallback, useEffect, useRef } from 'react';
import { communityApi } from '../services/api';
import type { CommunityQuiz } from '../types';

type SortOption = 'newest' | 'popular' | 'rated';

const LIMIT = 20;

export function useCommunityFeed(ar: boolean) {
  const [quizzes, setQuizzes]       = useState<CommunityQuiz[]>([]);
  const [total, setTotal]           = useState(0);
  const [page, setPage]             = useState(1);
  const [loading, setLoading]       = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError]           = useState('');
  const [search, setSearch]         = useState('');
  const [filterType, setFilterType] = useState('');
  const [filterDiff, setFilterDiff] = useState('');
  const [sortBy, setSortBy]         = useState<SortOption>('newest');

  // Abort controller ref so stale requests don't overwrite newer results
  const abortRef = useRef<AbortController | null>(null);

  const doFetch = useCallback(
    async (p: number, append: boolean, params: {
      search: string; filterType: string; filterDiff: string; sortBy: SortOption;
    }) => {
      // Cancel any in-flight request
      abortRef.current?.abort();
      abortRef.current = new AbortController();

      if (append) setLoadingMore(true);
      else { setLoading(true); setError(''); }

      try {
        const res = await communityApi.getFeed({
          search: params.search.trim() || undefined,
          type:   params.filterType   || undefined,
          difficulty: params.filterDiff || undefined,
          sort:   params.sortBy,
          page:   p,
          limit:  LIMIT,
        });
        setTotal(res.total ?? 0);
        setPage(res.page ?? 1);
        const items = res.items ?? [];
        setQuizzes(prev => (append ? [...prev, ...items] : items));
      } catch {
        setError(ar ? 'فشل تحميل الاختبارات.' : 'Failed to load quizzes.');
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [ar],
  );

  // Auto-fetch whenever any filter/sort/search changes (and on mount)
  useEffect(() => {
    doFetch(1, false, { search, filterType, filterDiff, sortBy });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, filterType, filterDiff, sortBy]);

  // Stable loadMore function for the "Load more" button
  const loadMore = useCallback(() => {
    doFetch(page + 1, true, { search, filterType, filterDiff, sortBy });
  }, [doFetch, page, search, filterType, filterDiff, sortBy]);

  return {
    quizzes, setQuizzes,
    total, page, loading, loadingMore, error,
    search, setSearch,
    filterType, setFilterType,
    filterDiff, setFilterDiff,
    sortBy, setSortBy,
    loadMore,
  };
}
