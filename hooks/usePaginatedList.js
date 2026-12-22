import { useRef, useState } from 'react';

// fetchPage: (filters, page) => Promise<{items: any[], lastPage: number}>
const usePaginatedList = ({ fetchPage }) => {
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(false);
  const [footerLoading, setFooterLoading] = useState(false);
  const [noMorePages, setNoMorePages] = useState(false);
  const [error, setError] = useState(null);
  const [page, setPage] = useState(1);
  const filtersRef = useRef({});
  // Ref-based in-flight guard: React state (loading/footerLoading) updates
  // asynchronously, so FlatList's onEndReached can fire again before a
  // re-render lands and sneak past a state-only check, firing the same page
  // twice and appending duplicate items. This guard is synchronous, so it
  // protects every screen using this hook, regardless of item shape.
  const fetchingRef = useRef(false);
  // A new search replaces whatever is still loading. Only the latest request
  // may update the screen.
  const requestRef = useRef(0);
  // FlatList fires onEndReached spuriously on an empty list (content height
  // < viewport) — this can happen before the screen's first search() call
  // (e.g. while it's still awaiting the auth token from storage). Without
  // this guard, loadMore would fire a page-2 request with empty filters and
  // whatever token happens to be available yet, which can 401.
  const hasSearchedRef = useRef(false);

  const runFetch = async (filters, pageNo, reset, keepList = false) => {
    // only "load more" waits its turn; a new search must never be dropped
    if (!reset && fetchingRef.current) {
      console.log(
        '[usePaginatedList] runFetch skipped, already in flight',
        JSON.stringify(
          {
            pageNo,
            reset,
          },
          null,
          2,
        ),
      );
      return;
    }
    fetchingRef.current = true;
    const requestId = ++requestRef.current;

    if (reset) {
      setLoading(true);
      setFooterLoading(false);
      // a refresh keeps the current rows and paging until new data arrives
      if (!keepList) {
        setPage(1);
        setList([]);
        setNoMorePages(false);
      }
    } else {
      setFooterLoading(true);
    }
    setError(null);
    try {
      const { items, lastPage } = await fetchPage(filters, pageNo);
      if (requestId !== requestRef.current) return;
      console.log(
        '[usePaginatedList] fetched page',
        JSON.stringify(
          {
            pageNo,
            reset,
            fetchedCount: items.length,
            lastPage,
          },
          null,
          2,
        ),
      );
      setList(prev => (reset ? items : [...prev, ...items]));
      setPage(pageNo);
      setNoMorePages(pageNo >= lastPage);
      return true;
    } catch (e) {
      if (requestId !== requestRef.current) return;
      console.error(
        '[usePaginatedList] runFetch error',
        JSON.stringify({ pageNo, reset, message: e.message }),
      );
      setError(e);
    } finally {
      if (requestId === requestRef.current) {
        setLoading(false);
        setFooterLoading(false);
        fetchingRef.current = false;
      }
    }
  };

  const search = filters => {
    hasSearchedRef.current = true;
    filtersRef.current = filters ?? {};
    return runFetch(filtersRef.current, 1, true);
  };

  const clear = defaultFilters => search(defaultFilters);

  // reloads page 1 without emptying the list first
  const refresh = filters => {
    hasSearchedRef.current = true;
    filtersRef.current = filters ?? {};
    return runFetch(filtersRef.current, 1, true, true);
  };

  const loadMore = () => {
    if (!hasSearchedRef.current) return;
    if (loading || footerLoading || noMorePages || fetchingRef.current) return;
    runFetch(filtersRef.current, page + 1, false);
  };

  return {
    list,
    loading,
    footerLoading,
    noMorePages,
    error,
    refresh,
    search,
    clear,
    loadMore,
  };
};

export default usePaginatedList;
