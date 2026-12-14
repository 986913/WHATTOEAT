import { useCallback, useEffect, useRef, useState } from 'react';
import dayjs from 'dayjs';
import axios from '../utils/axios';
import { historyWeeks, type HistoryWeek } from '../utils/history';
import { planRowToSlot } from '../utils/mealPlan';
import type { MealCardPlan } from '../types/plan';

export type HistoryGroup = { week: HistoryWeek; slots: MealCardPlan[] };

const WEEKS_PER_LOAD = 2;

/** Past plans, newest week first, loaded two weeks at a time. */
export function useHistory(
  today: string,
  opts: { onError: (m: string) => void },
): {
  groups: HistoryGroup[];
  loading: boolean;
  /** false once the oldest saved plan is on screen */
  hasMore: boolean;
  /** true when the user has no past plans at all */
  empty: boolean;
  /** true while "Show earlier weeks" is fetching */
  loadingMore: boolean;
  loadMore: () => Promise<void>;
} {
  const yesterday = dayjs(today).subtract(1, 'day').format('YYYY-MM-DD');
  const [groups, setGroups] = useState<HistoryGroup[]>([]);
  const [oldest, setOldest] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const nextIndex = useRef(0);
  const inFlight = useRef(false);
  const onError = useRef(opts.onError);
  onError.current = opts.onError;

  /** fetch the next window of weeks and split its rows into them */
  const fetchWindow = useCallback(async (): Promise<HistoryGroup[]> => {
    const { weeks, nextIndex: next } = historyWeeks(
      today,
      nextIndex.current,
      WEEKS_PER_LOAD,
    );
    const res = await axios.get('/plans/me', {
      params: {
        from: weeks[weeks.length - 1].range.start,
        to: weeks[0].range.end,
        sort: 'DESC',
      },
    });
    nextIndex.current = next;
    const slots: MealCardPlan[] = (Array.isArray(res.data) ? res.data : []).map(
      planRowToSlot,
    );
    return weeks.map((week) => ({
      week,
      slots: slots.filter(
        (s) => s.date >= week.range.start && s.date <= week.range.end,
      ),
    }));
  }, [today]);

  useEffect(() => {
    let live = true;
    nextIndex.current = 0;
    setLoading(true);
    Promise.all([
      axios.get('/plans/me', {
        params: { to: yesterday, sort: 'ASC', page: 1, limit: 1 },
      }),
      fetchWindow(),
    ])
      .then(([first, window]) => {
        if (!live) return;
        setOldest(first.data?.data?.[0]?.date ?? null);
        setGroups(window);
      })
      .catch(() => live && onError.current('Failed to load your history'))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [fetchWindow, yesterday]);

  const loadMore = useCallback(async () => {
    // A second click while loading would fetch (and append) the same weeks
    if (inFlight.current) return;
    inFlight.current = true;
    setLoadingMore(true);
    try {
      const more = await fetchWindow();
      setGroups((prev) => [...prev, ...more]);
    } catch {
      onError.current('Failed to load your history');
    } finally {
      inFlight.current = false;
      setLoadingMore(false);
    }
  }, [fetchWindow]);

  const earliest = groups.length
    ? groups[groups.length - 1].week.range.start
    : null;
  return {
    groups,
    loading,
    hasMore: oldest !== null && earliest !== null && oldest < earliest,
    empty: !loading && oldest === null,
    loadingMore,
    loadMore,
  };
}
