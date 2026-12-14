import type { MealCardPlan } from '../types/plan';
import dayjs from 'dayjs';

export const TYPE_NAME_TO_ID: Record<string, number> = {
  breakfast: 1,
  lunch: 2,
  dinner: 3,
};

export function getMealType(typeId: number): { label: string; icon: string } {
  if (typeId === 1) return { label: 'Breakfast', icon: '🍳' };
  if (typeId === 2) return { label: 'Lunch', icon: '🥗' };
  if (typeId === 3) return { label: 'Dinner', icon: '🍝' };
  return { label: 'Unknown', icon: '❓' };
}

export function formatDayHeader(dateStr: string): {
  weekday: string;
  date: string;
} {
  const d = new Date(dateStr + 'T00:00:00');
  return {
    weekday: d.toLocaleDateString('en-US', { weekday: 'long' }),
    date: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
  };
}

export function groupPlansByDate(
  plans: MealCardPlan[],
): Record<string, MealCardPlan[]> {
  const grouped: Record<string, MealCardPlan[]> = {};
  plans.forEach((p) => {
    if (!grouped[p.date]) grouped[p.date] = [];
    grouped[p.date].push(p);
  });
  return grouped;
}

export function buildSkeletonPlans(
  startDate: string,
  days = 7,
): MealCardPlan[] {
  return Array.from({ length: days }, (_, i) =>
    dayjs(startDate).add(i, 'day').format('YYYY-MM-DD'),
  ).flatMap((date) =>
    [1, 2, 3].map((typeId) => ({
      date,
      typeId,
      mealId: null,
      isSkeleton: true,
    })),
  );
}

/** Merge a `POST /plans/replace-meal` response into a slot (copies `noMatch`). */
export function withReplacedMeal(
  p: MealCardPlan,
  data: Partial<MealCardPlan>,
): MealCardPlan {
  return {
    ...p,
    mealId: data.mealId ?? null,
    mealName: data.mealName,
    mealVideoUrl: data.mealVideoUrl,
    mealImageUrl: data.mealImageUrl,
    mealIngredients: data.mealIngredients,
    isOwnMeal: data.isOwnMeal,
    noMatch: data.noMatch,
    isAiSuggestion: false,
    reason: undefined,
    suggestionIngredients: undefined,
  };
}

/** A slot for a meal type that nothing fits. */
export const noMatchSlot = (date: string, typeId: number): MealCardPlan => ({
  date,
  typeId,
  mealId: null,
  noMatch: true,
});

/** Fills missing breakfast/lunch/dinner slots of a date with no-match cards. */
export function withNoMatchSlots(
  date: string,
  plans: MealCardPlan[],
): MealCardPlan[] {
  return [1, 2, 3].map(
    (typeId) =>
      plans.find((p) => p.typeId === typeId) ?? noMatchSlot(date, typeId),
  );
}

/** A saved plan row from `GET /plans/me` as a slot. */
export function planRowToSlot(p: any): MealCardPlan {
  return {
    date: p.date,
    typeId: p.type?.id ?? TYPE_NAME_TO_ID[p.type?.name?.toLowerCase()] ?? 0,
    mealId: p.meal?.id ?? null,
    mealName: p.meal?.name,
    mealVideoUrl: p.meal?.videoUrl,
    mealImageUrl: p.meal?.imageUrl,
    mealIngredients: p.meal?.ingredients?.map((ing: any) => ({
      id: ing.id,
      name: ing.name,
    })),
    isOwnMeal: !!p.meal?.isOwnMeal,
  };
}
