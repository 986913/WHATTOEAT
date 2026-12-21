import {
  useMemo,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';
import axios from '../utils/axios';
import {
  hideMeal,
  unhideMeal,
  upsertSlot,
  type SyncResult,
} from '../api/preferences';
import { usePreferencesStore } from '../store/usePreferencesStore';
import type { MealCardPlan } from '../types/plan';
import { withReplacedMeal } from '../utils/mealPlan';

type UndoOffer = {
  mealId: number;
  mealName: string;
  sync: SyncResult;
  /** whether the screen showed saved plans at hide time — drives Undo */
  wasSaved: boolean;
  /** every draft slot that held the meal, as it was before 👎 (draft only) */
  draftPrev: MealCardPlan[];
};

const sameSlot = (a: MealCardPlan, b: { date: string; typeId: number }) =>
  a.date === b.date && a.typeId === b.typeId;

/**
 * 👎 "Not for me" + Undo, shared by Today and Plan Your Week.
 *
 * - Draft slot: hide → replace-meal for every draft slot holding that meal
 *   (repeats across days or types), so none of them can be saved.
 * - Saved slot: hide → the server already swapped it; apply `sync.replacements`.
 * - Undo: unhide → put back the saved slots this hide replaced → then either
 *   reload saved plans (saved hide) or restore the draft slots locally.
 * - The Undo offer is dropped whenever the screen switches between draft and
 *   saved (or a new draft replaces it), so hide-time and Undo-time modes agree.
 */
export function useHideMeal({
  plans,
  setPlans,
  isSaved,
  reloadSaved,
  onError,
}: {
  /** the slots on screen */
  plans: MealCardPlan[];
  setPlans: Dispatch<SetStateAction<MealCardPlan[]>>;
  /** whether the slots on screen are saved plans (vs. a draft) */
  isSaved: boolean;
  reloadSaved: () => Promise<void>;
  onError: (msg: string) => void;
}) {
  const setPrefs = usePreferencesStore((s) => s.setPrefs);
  const [hidingKeys, setHidingKeys] = useState<Set<string>>(new Set());
  const [offer, setOffer] = useState<UndoOffer | null>(null);
  const [showUndo, setShowUndo] = useState(false);

  const dismissUndo = () => {
    setShowUndo(false);
    setOffer(null);
  };

  // Draft ↔ saved switch (shuffle into a draft, save, restore saved plans…):
  // drop the offer in the same render, so a stale Undo is never clickable
  const [modeSeen, setModeSeen] = useState(isSaved);
  if (modeSeen !== isSaved) {
    setModeSeen(isSaved);
    setShowUndo(false);
    setOffer(null);
  }

  const setHiding = (key: string, on: boolean) =>
    setHidingKeys((prev) => {
      const next = new Set(prev);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });

  /** Saved slots on screen take the server's replacement (null → no-match). */
  const applyReplacements = (sync: SyncResult) => {
    if (!sync.replacements.length) return;
    setPlans((prev) =>
      prev.map((p) => {
        const r = sync.replacements.find((x) => sameSlot(p, x));
        if (!r) return p;
        return r.newMeal
          ? { ...r.newMeal }
          : { date: r.date, typeId: r.typeId, mealId: null, noMatch: true };
      }),
    );
  };

  const hide = async (plan: MealCardPlan) => {
    if (!plan.mealId) return;
    const mealId = plan.mealId;
    const key = `${plan.date}-${plan.typeId}`;
    const wasSaved = isSaved;
    // Every draft slot showing this meal, the clicked one first. Locked prep
    // lunches stay: hiding is automatic, and the server keeps them too
    const draftPrev = wasSaved
      ? []
      : [
          plan,
          ...plans.filter((p) => p.mealId === mealId && !sameSlot(p, plan)),
        ].filter((p) => p.prep !== 'locked');
    setHiding(key, true);
    try {
      let res;
      try {
        res = await hideMeal(mealId);
      } catch (err) {
        console.error(err);
        onError('Failed to hide meal');
        return;
      }
      setPrefs(res.preferences);

      if (wasSaved) {
        applyReplacements(res.sync);
      } else {
        // Deliberately NOT applying sync.replacements here: a draft screen
        // shows no saved plans, so a replacement for the same (date, type)
        // would overwrite a draft slot with the saved row's new meal.
        const results = await Promise.allSettled(
          draftPrev.map((slot) =>
            axios.post('/plans/replace-meal', {
              typeId: slot.typeId,
              excludeMealId: mealId,
            }),
          ),
        );
        const picks = new Map<MealCardPlan, Partial<MealCardPlan>>();
        results.forEach((r, i) => {
          if (r.status === 'fulfilled') picks.set(draftPrev[i], r.value.data);
          else console.error(r.reason);
        });
        setPlans((prev) =>
          prev.map((p) => {
            const slot = draftPrev.find((s) => sameSlot(p, s));
            const pick = slot && picks.get(slot);
            return pick && p.mealId === mealId ? withReplacedMeal(p, pick) : p;
          }),
        );
        if (picks.size < draftPrev.length) onError('Failed to replace meal');
      }

      setOffer({
        mealId,
        mealName: plan.mealName ?? 'this meal',
        sync: res.sync,
        wasSaved,
        draftPrev,
      });
      setShowUndo(true);
    } finally {
      setHiding(key, false);
    }
  };

  const undo = async () => {
    if (!offer) return;
    const { mealId, sync, wasSaved, draftPrev } = offer;
    dismissUndo();
    try {
      const { preferences } = await unhideMeal(mealId);
      setPrefs(preferences);
      // Only the saved plans this hide replaced; others conflict for other
      // reasons and must stay replaced
      for (const r of sync.replacements.filter(
        (x) => x.previousMealId === mealId,
      )) {
        await upsertSlot({
          date: r.date,
          typeId: r.typeId,
          mealId: r.previousMealId,
        });
      }
      if (wasSaved) {
        await reloadSaved();
      } else {
        setPlans((prev) =>
          prev.map((p) => draftPrev.find((s) => sameSlot(p, s)) ?? p),
        );
      }
    } catch (err) {
      console.error(err);
      onError('Failed to undo');
      // Some steps may have succeeded: resync a saved screen with the server
      if (wasSaved) await reloadSaved();
    }
  };

  const message = useMemo(
    () =>
      offer ? (
        <>
          We won't suggest <b>{offer.mealName}</b> again
        </>
      ) : (
        ''
      ),
    [offer],
  );

  return {
    /** drop the pending Undo offer (call when a new draft replaces the screen) */
    dismissUndo,
    /** the card's onHide, or undefined when 👎 must not be shown */
    onHideFor: (plan: MealCardPlan) =>
      plan.mealId && !plan.noMatch && !plan.isAiSuggestion
        ? () => {
            void hide(plan);
          }
        : undefined,
    isHiding: (plan: MealCardPlan) =>
      hidingKeys.has(`${plan.date}-${plan.typeId}`),
    undoToast: {
      show: showUndo,
      message,
      onUndo: () => {
        void undo();
      },
      onClose: () => setShowUndo(false),
    },
  };
}
