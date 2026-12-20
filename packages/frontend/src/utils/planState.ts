import { slotKey, type MealCardPlan } from "../types/plan";

export type PlanStatus = "draft" | "planned" | "edited";

const isEditable = (p: MealCardPlan, today: string) => p.date >= today;

/** A real meal the user could save (not a placeholder). */
const hasMeal = (p: MealCardPlan) =>
  p.mealId != null && !p.noMatch && !p.isSkeleton;

/**
 * Whether anything from today on is saved. Locked meal prep lunches don't
 * count: they exist before the user saves a plan.
 */
export function hasSavedPlan(saved: MealCardPlan[], today: string): boolean {
  return saved.some(
    (p) => isEditable(p, today) && hasMeal(p) && p.prep !== "locked",
  );
}

/** Editable slots whose meal differs from the saved one (none in a draft). */
export function getDirtyKeys(
  slots: MealCardPlan[],
  saved: MealCardPlan[],
  today: string,
): Set<string> {
  if (!hasSavedPlan(saved, today)) return new Set();
  const savedMeal = new Map(
    saved.filter(hasMeal).map((p) => [slotKey(p), p.mealId]),
  );
  const dirty = new Set<string>();
  for (const p of slots) {
    if (!isEditable(p, today)) continue;
    const current = hasMeal(p) ? p.mealId : null;
    if ((savedMeal.get(slotKey(p)) ?? null) !== current) dirty.add(slotKey(p));
  }
  return dirty;
}

export function getPlanStatus(
  slots: MealCardPlan[],
  saved: MealCardPlan[],
  today: string,
): PlanStatus {
  if (!hasSavedPlan(saved, today)) return "draft";
  return getDirtyKeys(slots, saved, today).size > 0 ? "edited" : "planned";
}

/**
 * What `weekly-commit` gets: every editable slot with a meal. The server
 * replaces the whole date range, so unchanged slots must be sent too.
 */
export function commitPayload(
  slots: MealCardPlan[],
  today: string,
): { date: string; typeId: number; mealId: number }[] {
  return slots
    .filter((p) => isEditable(p, today) && hasMeal(p))
    .map((p) => ({
      date: p.date,
      typeId: p.typeId,
      mealId: p.mealId as number,
    }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.typeId - b.typeId);
}

/** AI ideas not yet in the library: they block saving. */
export function unresolvedSuggestions(
  slots: MealCardPlan[],
  today: string,
): MealCardPlan[] {
  return slots.filter(
    (p) => isEditable(p, today) && p.isAiSuggestion && p.mealId === null,
  );
}
