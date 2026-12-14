import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';
import axios from '../utils/axios';
import { slotKey, type MealCardPlan } from '../types/plan';
import {
  datesInRange,
  displayRange,
  planRange,
  type DateRange,
} from '../utils/week';
import {
  commitPayload,
  getDirtyKeys,
  getPlanStatus,
  hasSavedPlan,
  unresolvedSuggestions,
  type PlanStatus,
} from '../utils/planState';
import { planRowToSlot, withReplacedMeal } from '../utils/mealPlan';

export type WeekPlan = {
  /** what the grid shows */
  range: DateRange;
  /** today onwards: what can change and be saved */
  editable: DateRange;
  slots: MealCardPlan[];
  setSlots: Dispatch<SetStateAction<MealCardPlan[]>>;
  /** apply a change the server already made: slots and saved snapshot together */
  setSynced: Dispatch<SetStateAction<MealCardPlan[]>>;
  status: PlanStatus;
  dirtyKeys: Set<string>;
  loading: boolean;
  saving: boolean;
  busyKeys: Set<string>;
  reload: () => Promise<void>;
  reshuffleAll: () => Promise<void>;
  shuffle: (slot: MealCardPlan) => Promise<void>;
  /** [] = saved; otherwise the AI ideas blocking the save (nothing posted) */
  save: () => Promise<MealCardPlan[]>;
  discard: () => void;
};

/** Every (date × breakfast/lunch/dinner) in range, filled from `saved`. */
const expand = (dates: string[], saved: MealCardPlan[]): MealCardPlan[] => {
  const byKey = new Map(saved.map((p) => [slotKey(p), p]));
  return dates.flatMap((date) =>
    [1, 2, 3].map(
      (typeId) =>
        byKey.get(slotKey({ date, typeId })) ?? { date, typeId, mealId: null },
    ),
  );
};

/**
 * The one weekly plan, shared by Today and This week: loads what is saved
 * for the displayed range, rolls a draft when nothing from today on is saved,
 * and tracks draft / planned / edited against the last save.
 */
export function useWeekPlan(
  today: string,
  opts: { onError: (msg: string) => void },
): WeekPlan {
  const range = useMemo(() => displayRange(today), [today]);
  const editable = useMemo(() => planRange(today), [today]);
  const dates = useMemo(() => datesInRange(range), [range]);

  const [slots, setSlots] = useState<MealCardPlan[]>([]);
  const [saved, setSaved] = useState<MealCardPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyKeys, setBusyKeys] = useState<Set<string>>(new Set());
  const onError = useRef(opts.onError);
  onError.current = opts.onError;

  const preview = useCallback(async (): Promise<MealCardPlan[]> => {
    const res = await axios.post('/plans/weekly-preview', {
      startDate: editable.start,
      days: editable.days,
    });
    return res.data.draftPlans || [];
  }, [editable]);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const res = await axios.get('/plans/me', {
        params: { from: range.start, to: range.end, sort: 'ASC' },
      });
      const rows: MealCardPlan[] = (
        Array.isArray(res.data) ? res.data : []
      ).map(planRowToSlot);
      setSaved(rows);
      if (hasSavedPlan(rows, today)) {
        // days from today on with nothing saved get a ready draft, shown as unsaved
        const empty = new Set(
          dates.filter((d) => d >= today && !rows.some((p) => p.date === d)),
        );
        const draft = empty.size > 0 ? await preview() : [];
        const filled = new Map(
          draft.filter((p) => empty.has(p.date)).map((p) => [slotKey(p), p]),
        );
        setSlots(expand(dates, rows).map((p) => filled.get(slotKey(p)) ?? p));
      } else {
        const past = expand(dates, rows).filter((p) => p.date < today);
        setSlots([...past, ...(await preview())]);
      }
    } catch {
      onError.current('Failed to load your week');
    } finally {
      setLoading(false);
    }
  }, [dates, preview, range, today]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const reshuffleAll = useCallback(async () => {
    try {
      const draft = await preview();
      setSlots((prev) => [...prev.filter((p) => p.date < today), ...draft]);
    } catch {
      onError.current('Failed to roll a new week');
    }
  }, [preview, today]);

  const setBusy = (key: string, on: boolean) =>
    setBusyKeys((prev) => {
      const next = new Set(prev);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });

  const shuffle = useCallback(async (slot: MealCardPlan) => {
    const key = slotKey(slot);
    setBusy(key, true);
    try {
      const res = await axios.post('/plans/replace-meal', {
        typeId: slot.typeId,
        excludeMealId: slot.mealId ?? undefined,
      });
      setSlots((prev) =>
        prev.map((p) =>
          slotKey(p) === key ? withReplacedMeal(p, res.data) : p,
        ),
      );
    } catch {
      onError.current('No other meals available for this type');
    } finally {
      setBusy(key, false);
    }
  }, []);

  const save = useCallback(async (): Promise<MealCardPlan[]> => {
    const blocked = unresolvedSuggestions(slots, today);
    if (blocked.length > 0) return blocked;
    const plans = commitPayload(slots, today);
    if (plans.length === 0) return [];
    setSaving(true);
    try {
      await axios.post('/plans/weekly-commit', {
        startDate: editable.start,
        endDate: editable.end,
        plans,
      });
      setSaved(slots);
    } catch {
      onError.current('Failed to save your week');
    } finally {
      setSaving(false);
    }
    return [];
  }, [editable, slots, today]);

  const setSynced: Dispatch<SetStateAction<MealCardPlan[]>> = useCallback(
    (update) => {
      const apply = (prev: MealCardPlan[]) =>
        typeof update === 'function' ? update(prev) : update;
      setSlots(apply);
      setSaved(apply);
    },
    [],
  );

  const discard = useCallback(() => {
    setSlots(expand(dates, saved));
  }, [dates, saved]);

  const status = useMemo(
    () => getPlanStatus(slots, saved, today),
    [slots, saved, today],
  );
  const dirtyKeys = useMemo(
    () => getDirtyKeys(slots, saved, today),
    [slots, saved, today],
  );

  return {
    range,
    editable,
    slots,
    setSlots,
    setSynced,
    status,
    dirtyKeys,
    loading,
    saving,
    busyKeys,
    reload,
    reshuffleAll,
    shuffle,
    save,
    discard,
  };
}
