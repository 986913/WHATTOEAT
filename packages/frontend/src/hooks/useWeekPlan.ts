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
        // days from today on with nothing saved (locked prep lunches aside) get
        // a ready draft, shown as unsaved; prep slots fill in wherever missing
        const savedKeys = new Set(rows.map(slotKey));
        const empty = new Set(
          dates.filter(
            (d) =>
              d >= today &&
              !rows.some((p) => p.date === d && p.prep !== 'locked'),
          ),
        );
        const missing = expand(dates, []).filter(
          (p) => p.date >= today && !savedKeys.has(slotKey(p)),
        );
        const draft = missing.length > 0 ? await preview() : [];
        const filled = new Map(
          draft
            .filter(
              (p) =>
                !savedKeys.has(slotKey(p)) &&
                (isPrepSlot(p) || empty.has(p.date)),
            )
            .map((p) => [slotKey(p), p]),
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
