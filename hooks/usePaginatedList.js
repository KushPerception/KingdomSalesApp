import { useRef, useState } from 'react';
import sameData from '../utility/sameData';
import { appendNew, showRefreshFailed } from '../utility/listHelpers';
import useRetryOnReconnect from './useRetryOnReconnect';

// fetchPage: (filters, page) => Promise<{items: any[], lastPage: number}>
const usePaginatedList = ({ fetchPage }) => {
  const [list, setList] = useState([]);
  // every screen starts loading as it opens
  const [loading, setLoading] = useState(true);
  const [footerLoading, setFooterLoading] = useState(false);
  const [noMorePages, setNoMorePages] = useState(false);
  const [error, setError] = useState(null);
  const [loadMoreFailed, setLoadMoreFailed] = useState(false);
  // after a failed "load more" scrolling does not ask again
  const failedRef = useRef(false);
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
  // pages currently shown, for sync()
  const pagesRef = useRef(0);
  // FlatList fires onEndReached spuriously on an empty list (content height
  // < viewport) — this can happen before the screen's first search() call
  // (e.g. while it's still awaiting the auth token from storage). Without
  // this guard, loadMore would fire a page-2 request with empty filters and
  // whatever token happens to be available yet, which can 401.
  const hasSearchedRef = useRef(false);

  const runFetch = async (
    filters,
    pageNo,
    reset,
    keepList = false,
    tellUser = false,
  ) => {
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
    failedRef.current = false;
    setLoadMoreFailed(false);
    const requestId = ++requestRef.current;

    if (reset) {
      setLoading(true);
      setFooterLoading(false);
      // a refresh keeps the current rows and paging until new data arrives
      if (!keepList) {
        pagesRef.current = 0;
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
      setList(prev => (reset ? items : appendNew(prev, items)));
      pagesRef.current = pageNo;
      setNoMorePages(pageNo >= lastPage);
    } catch (e) {
      if (requestId !== requestRef.current) return;
      console.error(
        '[usePaginatedList] runFetch error',
        JSON.stringify({ pageNo, reset, message: e.message }),
      );
      if (!reset) {
        failedRef.current = true;
        setLoadMoreFailed(true);
        return;
      }
      setError(e);
      if (tellUser) {
        showRefreshFailed();
      }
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
    return runFetch(filtersRef.current, 1, true, true, true);
  };

  // pull to refresh for the search that is on screen, not what was typed since
  const refreshApplied = () => refresh(filtersRef.current);

  // asks the server again for every page on screen, without any spinner, and
  // updates the list only if something is different. Safe to call from an old
  // closure, as it reads only refs
  const sync = async () => {
    if (fetchingRef.current) return;
    if (!pagesRef.current) {
      hasSearchedRef.current = true;
      await runFetch(filtersRef.current, 1, true, true);
      return;
    }
    const startedAt = requestRef.current;
    try {
      let items = [];
      let pageNo = 0;
      let lastPage = 1;
      do {
        pageNo += 1;
        const result = await fetchPage(filtersRef.current, pageNo);
        items = items.concat(result.items);
        lastPage = result.lastPage;
      } while (pageNo < pagesRef.current && pageNo < lastPage);
      // dropped if a search, refresh or "load more" has started since
      if (startedAt !== requestRef.current) return;
      pagesRef.current = pageNo;
      setNoMorePages(pageNo >= lastPage);
      setList(prev =>
        sameData(prev, items) ? prev : items,
      );
    } catch (e) {
      // keep what is on screen
      console.log('[usePaginatedList] background refresh failed', e.message);
    }
  };

  // runs the last search again, for the retry message
  const retry = () => search(filtersRef.current);

  const nextPage = () => {
    if (!hasSearchedRef.current) return;
    // there is nothing to add to until a first page has arrived. Without this,
    // an empty list after a failure would ask for page 2 and hide the error
    if (!pagesRef.current) return;
    if (loading || footerLoading || noMorePages || fetchingRef.current) return;
    runFetch(filtersRef.current, pagesRef.current + 1, false);
  };

  // for onEndReached
  const loadMore = () => {
    if (!failedRef.current) nextPage();
  };

  useRetryOnReconnect(
    (!!error && !list.length) || loadMoreFailed,
    error ? retry : nextPage,
  );

  return {
    list,
    loading,
    footerLoading,
    loadMoreFailed,
    retryMore: nextPage,
    noMorePages,
    error,
    retry,
    refresh,
    refreshApplied,
    sync,
    search,
    clear,
    loadMore,
  };
};

export default usePaginatedList;
