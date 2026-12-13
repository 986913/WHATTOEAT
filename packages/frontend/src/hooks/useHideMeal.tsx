import { useMemo, useState, type Dispatch, type SetStateAction } from 'react';
import axios from '../utils/axios';
import {
  hideMeal,
  unhideMeal,
  upsertSlot,
  type SyncResult,
} from '../api/preferences';
import { usePreferencesStore } from '../store/usePreferencesStore';
import type { MealCardPlan } from '../components/MealCard';
import { withReplacedMeal } from '../utils/mealPlan';

type UndoOffer = {
  mealId: number;
  mealName: string;
  sync: SyncResult;
  /** the slot as it was before 👎 — only for draft slots */
  draftPrev: MealCardPlan | null;
};

const sameSlot = (a: MealCardPlan, b: { date: string; typeId: number }) =>
  a.date === b.date && a.typeId === b.typeId;

/**
 * 👎 "Not for me" + Undo, shared by Today and Plan Your Week.
 *
 * - Draft slot: hide → replace-meal for that slot.
 * - Saved slot: hide → the server already swapped it; apply `sync.replacements`.
 * - Undo: unhide → put every replaced saved slot back → restore the draft slot
 *   → reload saved plans when the screen shows them.
 */
export function useHideMeal({
  setPlans,
  isSaved,
  reloadSaved,
  onError,
}: {
  setPlans: Dispatch<SetStateAction<MealCardPlan[]>>;
  /** whether the slots on screen are saved plans (vs. a draft) */
  isSaved: boolean;
  reloadSaved: () => Promise<void>;
  onError: (msg: string) => void;
}) {
  const enabled = usePreferencesStore((s) => !!s.options?.enabled);
  const setPrefs = usePreferencesStore((s) => s.setPrefs);
  const [hidingKeys, setHidingKeys] = useState<Set<string>>(new Set());
  const [offer, setOffer] = useState<UndoOffer | null>(null);
  const [showUndo, setShowUndo] = useState(false);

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
    setHiding(key, true);
    try {
      let res;
      try {
        res = await hideMeal(mealId);
      } catch {
        onError('Failed to hide meal');
        return;
      }
      setPrefs(res.preferences);

      if (wasSaved) {
        applyReplacements(res.sync);
      } else {
        try {
          const replaced = await axios.post('/plans/replace-meal', {
            typeId: plan.typeId,
            excludeMealId: mealId,
          });
          setPlans((prev) =>
            prev.map((p) =>
              sameSlot(p, plan) ? withReplacedMeal(p, replaced.data) : p,
            ),
          );
        } catch {
          onError('Failed to replace meal');
        }
      }

      setOffer({
        mealId,
        mealName: plan.mealName ?? 'this meal',
        sync: res.sync,
        draftPrev: wasSaved ? null : plan,
      });
      setShowUndo(true);
    } finally {
      setHiding(key, false);
    }
  };

  const undo = async () => {
    if (!offer) return;
    setShowUndo(false);
    try {
      const { preferences } = await unhideMeal(offer.mealId);
      setPrefs(preferences);
      for (const r of offer.sync.replacements) {
        await upsertSlot({
          date: r.date,
          typeId: r.typeId,
          mealId: r.previousMealId,
        });
      }
      const prev = offer.draftPrev;
      if (prev) {
        setPlans((plans) => plans.map((p) => (sameSlot(p, prev) ? prev : p)));
      }
      // Reloading replaces the whole screen, so only do it when it shows saved plans
      if (isSaved) await reloadSaved();
    } catch {
      onError('Failed to undo');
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
    /** the card's onHide, or undefined when 👎 must not be shown */
    onHideFor: (plan: MealCardPlan) =>
      enabled && plan.mealId && !plan.noMatch && !plan.isAiSuggestion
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
