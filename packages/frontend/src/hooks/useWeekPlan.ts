import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';
import dayjs from 'dayjs';
import axios from '../utils/axios';
import { isPrepSlot, slotKey, type MealCardPlan } from '../types/plan';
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
import {
  planRowToSlot,
  withReplacedMeal,
  withSavedIdea,
} from '../utils/mealPlan';
import { saveAiIdea, type SavedIdea } from '../api/meals';

export type SaveResult = {
  /** nameless ideas that could not be added (nothing was posted) */
  blocked: MealCardPlan[];
  /** distinct dishes added to My dishes in this save */
  added: number;
  /** the week was committed */
  saved: boolean;
};

const ideaKey = (p: MealCardPlan) => (p.mealName ?? '').trim().toLowerCase();

const couldNotAdd = (n: number) =>
  n === 1
    ? "Couldn't add 1 new idea to your dishes. Try saving again."
    : `Couldn't add ${n} new ideas to your dishes. Try saving again.`;

/**
 * Add one idea name to the user's dishes: once per meal type it appears at,
 * one after another (the server reuses the dish, so they never race).
 */
const addIdea = async (group: MealCardPlan[]): Promise<SavedIdea> => {
  let dish: SavedIdea | undefined;
  for (const typeId of Array.from(new Set(group.map((p) => p.typeId)))) {
    const first = group.find((p) => p.typeId === typeId)!;
    dish = await saveAiIdea({
      typeId,
      name: (first.mealName ?? '').trim(),
      ingredientNames: first.suggestionIngredients ?? [],
      cuisine: first.suggestionCuisine ?? null,
    });
  }
  return dish!;
};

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
  /**
   * After a meal prep change on the server: reloads only that week's Mon–Fri
   * breakfast and lunch from today on, leaving every other slot as it is.
   */
  refreshPrepWeek: (weekStart: string) => Promise<void>;
  reshuffleAll: () => Promise<void>;
  shuffle: (slot: MealCardPlan) => Promise<void>;
  /** adds the week's new AI ideas to My dishes, then commits the week */
  save: () => Promise<SaveResult>;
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
  opts: { onError: (msg: string) => void; isAdmin?: boolean },
): WeekPlan {
  const isAdmin = opts.isAdmin ?? false;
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
  /** the latest reload: an older one that resolves later is dropped */
  const loadSeq = useRef(0);

  const preview = useCallback(async (): Promise<MealCardPlan[]> => {
    const res = await axios.post('/plans/weekly-preview', {
      startDate: editable.start,
      days: editable.days,
    });
    return res.data.draftPlans || [];
  }, [editable]);

  const fetchSaved = useCallback(async (): Promise<MealCardPlan[]> => {
    const res = await axios.get('/plans/me', {
      params: { from: range.start, to: range.end, sort: 'ASC' },
    });
    return (Array.isArray(res.data) ? res.data : []).map(planRowToSlot);
  }, [range]);

  const reload = useCallback(async () => {
    const seq = ++loadSeq.current;
    const isLatest = () => seq === loadSeq.current;
    setLoading(true);
    try {
      const rows = await fetchSaved();
      let next: MealCardPlan[];
      if (hasSavedPlan(rows, today)) {
        // Slots from today on that get a ready draft, shown as unsaved.
        // Non-admins: whole days with nothing saved. Admins: every slot with
        // nothing saved (prep slots, or breakfast and lunch of a week just
        // turned off)
        const savedDates = new Set(rows.map((p) => p.date));
        const savedKeys = new Set(rows.map(slotKey));
        const toFill = new Set(
          expand(dates, [])
            .filter(
              (p) =>
                p.date >= today &&
                (isAdmin
                  ? !savedKeys.has(slotKey(p))
                  : !savedDates.has(p.date)),
            )
            .map(slotKey),
        );
        const draft = toFill.size > 0 ? await preview() : [];
        const filled = new Map(
          draft.filter((p) => toFill.has(slotKey(p))).map((p) => [slotKey(p), p]),
        );
        next = expand(dates, rows).map((p) => filled.get(slotKey(p)) ?? p);
      } else {
        const past = expand(dates, rows).filter((p) => p.date < today);
        next = [...past, ...(await preview())];
      }
      if (!isLatest()) return;
      setSaved(rows);
      setSlots(next);
    } catch {
      if (isLatest()) onError.current('Failed to load your week');
    } finally {
      if (isLatest()) setLoading(false);
    }
  }, [dates, fetchSaved, isAdmin, preview, today]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const refreshPrepWeek = useCallback(
    async (weekStart: string) => {
      const keys = new Set(
        [0, 1, 2, 3, 4]
          .map((i) => dayjs(weekStart).add(i, 'day').format('YYYY-MM-DD'))
          .filter((d) => d >= today && dates.includes(d))
          .flatMap((date) => [1, 2].map((typeId) => slotKey({ date, typeId }))),
      );
      if (keys.size === 0) return;
      const seq = loadSeq.current;
      try {
        const [rows, draft] = await Promise.all([fetchSaved(), preview()]);
        // a full reload started meanwhile has the newer state
        if (seq !== loadSeq.current) return;
        const savedAt = new Map(
          rows.filter((p) => keys.has(slotKey(p))).map((p) => [slotKey(p), p]),
        );
        const draftAt = new Map(
          draft.filter((p) => keys.has(slotKey(p))).map((p) => [slotKey(p), p]),
        );
        setSaved((prev) => [
          ...prev.filter((p) => !keys.has(slotKey(p))),
          ...Array.from(savedAt.values()),
        ]);
        setSlots((prev) =>
          prev.map((p) => {
            const key = slotKey(p);
            if (!keys.has(key)) return p;
            return (
              savedAt.get(key) ??
              draftAt.get(key) ?? { date: p.date, typeId: p.typeId, mealId: null }
            );
          }),
        );
      } catch {
        onError.current('Failed to load your week');
      }
    },
    [dates, fetchSaved, preview, today],
  );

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

  const save = useCallback(async (): Promise<SaveResult> => {
    const ideas = unresolvedSuggestions(slots, today);
    const nameless = ideas.filter((p) => ideaKey(p) === '');
    if (nameless.length > 0)
      return { blocked: nameless, added: 0, saved: false };

    setSaving(true);
    try {
      // Each distinct idea becomes one dish; different ideas in parallel
      const groups = new Map<string, MealCardPlan[]>();
      for (const p of ideas) {
        groups.set(ideaKey(p), [...(groups.get(ideaKey(p)) ?? []), p]);
      }
      const outcomes = await Promise.all(
        Array.from(groups, async ([key, group]) => {
          try {
            return { key, dish: await addIdea(group) };
          } catch {
            return { key, dish: null };
          }
        }),
      );
      const dishes = new Map<string, SavedIdea>();
      for (const o of outcomes) if (o.dish) dishes.set(o.key, o.dish);
      const failed = outcomes.length - dishes.size;

      const isIdea = new Set(ideas.map(slotKey));
      const resolved = slots.map((p) => {
        const dish = isIdea.has(slotKey(p)) && dishes.get(ideaKey(p));
        return dish ? withSavedIdea(p, dish) : p;
      });
      if (dishes.size > 0) setSlots(resolved);
      if (failed > 0) {
        // No half-saved week: the added ones stay converted for the retry
        onError.current(couldNotAdd(failed));
        return { blocked: [], added: dishes.size, saved: false };
      }

      const plans = commitPayload(resolved, today);
      if (plans.length === 0)
        return { blocked: [], added: dishes.size, saved: false };
      try {
        await axios.post('/plans/weekly-commit', {
          startDate: editable.start,
          endDate: editable.end,
          plans,
        });
        setSaved(resolved);
        return { blocked: [], added: dishes.size, saved: true };
      } catch {
        onError.current('Failed to save your week');
        return { blocked: [], added: dishes.size, saved: false };
      }
    } finally {
      setSaving(false);
    }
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
    // prep slots (skipped, pending) have no saved row: they stay
    const savedKeys = new Set(saved.map(slotKey));
    setSlots((prev) => {
      const prep = new Map(
        prev
          .filter((p) => isPrepSlot(p) && !savedKeys.has(slotKey(p)))
          .map((p) => [slotKey(p), p]),
      );
      return expand(dates, saved).map((p) => prep.get(slotKey(p)) ?? p);
    });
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
    refreshPrepWeek,
    reshuffleAll,
    shuffle,
    save,
    discard,
  };
}
