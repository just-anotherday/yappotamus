// ==============================================================================
// HOOK: useNews - Fetch paginated news articles from PostgreSQL via GET /news
//             Listens for "news_refresh" WebSocket events instead of polling
// ==============================================================================

import { useState, useEffect, useCallback, useRef } from 'react';
import { fetchDbNews } from '@/lib/api';
import { getAppWebSocketProtocols, invalidateAppToken } from '@/lib/apiFetch';
import { NEWS_WS_URL } from '@/lib/serviceUrls';
import { ReconnectingWebSocket } from '@/lib/reconnectingWebSocket';
import type { NewsArticle } from '@/types/stock';
import { NEWS_SYNC_COMPLETED_EVENT } from '@/lib/newsSync';

interface UseNewsReturn {
  articles: NewsArticle[];
  total: number;
  page: number;
  offset: number;
  totalPages: number;
  limit: number;
  hasMore: boolean;
  loading: boolean;
  error: string | null;
  setPage: (page: number) => Promise<void>;
  goToNextPage: () => Promise<void>;
  goToPrevPage: () => Promise<void>;
  resetToFirstPage: () => Promise<void>;
  goToFirstPage: () => Promise<void>;
  goToLastPage: () => Promise<void>;
  refetch: () => Promise<void>;
}

export function useNews(
  ticker?: string,
  limit: number = 50,
  startDate?: string | null,
  endDate?: string | null,
  view: string = 'all',
): UseNewsReturn {
  const [articles, setArticles] = useState<NewsArticle[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPageState] = useState(1);
  const loadGeneration = useRef(0);

  const totalPages = Math.max(1, Math.ceil(total / limit));
  const offset = (page - 1) * limit;
  const hasMore = page < totalPages;

  const loadData = useCallback(
    async (targetPage: number) => {
      const generation = ++loadGeneration.current;
      setLoading(true);
      setError(null);
      try {
        const off = (targetPage - 1) * limit;
        let data = await fetchDbNews(ticker, limit, off, startDate, endDate, view);
        let actualPage = targetPage;
        if (targetPage > 1 && data.articles.length === 0) {
          actualPage = Math.max(1, Math.ceil(data.total / limit));
          data = await fetchDbNews(ticker, limit, (actualPage - 1) * limit, startDate, endDate, view);
        }
        if (generation !== loadGeneration.current) return;
        setArticles(data.articles);
        setTotal(data.total);
        setPageState(actualPage);
      } catch (err: unknown) {
        if (generation !== loadGeneration.current) return;
        const message = err instanceof Error ? err.message : 'Failed to fetch news articles';
        setError(message);
      } finally {
        if (generation === loadGeneration.current) setLoading(false);
      }
    },
    [ticker, limit, startDate, endDate, view],
  );

  // Schedule the initial load so React Strict Mode can cancel the first
  // development-only effect pass without causing a state update.
  useEffect(() => {
    const requests = loadGeneration;
    const initialLoadTimer = setTimeout(() => {
      void loadData(1);
    }, 0);
    return () => { clearTimeout(initialLoadTimer); requests.current++; };
  }, [loadData]);

  // WebSocket: listen for "news_refresh" events from backend after ingestion cycles
  const refetchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pageRef = useRef(page);
  useEffect(() => {
    if (view === 'all') return;
    const refreshReading = () => { void loadData(pageRef.current); };
    window.addEventListener('research-reading-updated', refreshReading);
    return () => window.removeEventListener('research-reading-updated', refreshReading);
  }, [view, loadData]);
  useEffect(() => {
    pageRef.current = page;
  }, [page]);

  useEffect(() => {
    const onSynced = () => { void loadData(1); };
    window.addEventListener(NEWS_SYNC_COMPLETED_EVENT, onSynced);
    return () => window.removeEventListener(NEWS_SYNC_COMPLETED_EVENT, onSynced);
  }, [loadData]);

  useEffect(() => {
    const protocols = getAppWebSocketProtocols();
    if (!protocols) return;

    const connection = new ReconnectingWebSocket({
      createSocket: () => {
        const currentProtocols = getAppWebSocketProtocols();
        if (!currentProtocols) throw new Error('No active session');
        return new WebSocket(NEWS_WS_URL, currentProtocols);
      },
      onUnauthorized: invalidateAppToken,
      onMessage: (event) => {
        try {
          const msg = JSON.parse(String(event.data));
          if (msg.type === 'news_refresh') {
            // Backend just finished an ingestion cycle. Delay briefly so the
            // transaction is visible before reloading the current page.
            if (refetchTimerRef.current) clearTimeout(refetchTimerRef.current);
            refetchTimerRef.current = setTimeout(() => {
              loadData(pageRef.current);
            }, 3000);
          }
        } catch {
          // Price messages share this socket and are handled by useLivePrices.
        }
      },
    });
    connection.start();

    return () => {
      connection.stop();
      if (refetchTimerRef.current) clearTimeout(refetchTimerRef.current);
      refetchTimerRef.current = null;
    };
  }, [loadData]);

  const setPage = useCallback(
    async (targetPage: number) => {
      const clamped = Math.max(1, Math.min(targetPage, totalPages));
      await loadData(clamped);
    },
    [loadData, totalPages],
  );

  const goToNextPage = useCallback(() => {
    return setPage(page + 1);
  }, [page, setPage]);

  const goToPrevPage = useCallback(() => {
    return setPage(page - 1);
  }, [page, setPage]);

  const resetToFirstPage = useCallback(() => {
    return loadData(1);
  }, [loadData]);

  const goToFirstPage = useCallback(() => {
    return setPage(1);
  }, [setPage]);

  const goToLastPage = useCallback(() => {
    return setPage(totalPages);
  }, [setPage, totalPages]);

  const refetch = useCallback(() => {
    return loadData(page);
  }, [loadData, page]);

  return {
    articles,
    total,
    page,
    offset,
    totalPages,
    limit,
    hasMore,
    loading,
    error,
    setPage,
    goToNextPage,
    goToPrevPage,
    resetToFirstPage,
    goToFirstPage,
    goToLastPage,
    refetch,
  };
}
