import type { MealCardPlan } from '../types/plan';
import type { SavedIdea } from '../api/meals';
import dayjs from 'dayjs';

export const TYPE_NAME_TO_ID: Record<string, number> = {
  breakfast: 1,
  lunch: 2,
  dinner: 3,
};

export function getMealType(typeId: number): { label: string } {
  if (typeId === 1) return { label: 'Breakfast' };
  if (typeId === 2) return { label: 'Lunch' };
  if (typeId === 3) return { label: 'Dinner' };
  return { label: 'Meal' };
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
    suggestionCuisine: undefined,
    prep: undefined,
  };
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
    ...(p.locked === true ? { prep: 'locked' as const } : {}),
  };
}

/** An AI idea slot once its dish exists: now one of the user's own dishes. */
export function withSavedIdea(p: MealCardPlan, dish: SavedIdea): MealCardPlan {
  return {
    ...p,
    mealId: dish.id,
    isAiSuggestion: false,
    isOwnMeal: true,
    suggestionCuisine: undefined,
    mealImageUrl: dish.imageUrl || undefined,
    mealVideoUrl: `https://www.youtube.com/results?search_query=${encodeURIComponent(`how to cook ${p.mealName ?? ''}`)}`,
    mealIngredients: (p.suggestionIngredients ?? []).map((name, idx) => ({
      id: idx,
      name,
    })),
  };
}
