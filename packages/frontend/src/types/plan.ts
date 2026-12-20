import type { Cuisine } from "../api/preferences";

export type Ingredient = { id: number; name: string };

export type MealCardPlan = {
  date: string;
  typeId: number;
  mealId: number | null; // null = AI-suggested new meal
  mealName?: string;
  mealVideoUrl?: string;
  mealImageUrl?: string;
  mealIngredients?: Ingredient[];
  isOwnMeal?: boolean;
  /** true = no meal of this type fits the user's preferences */
  noMatch?: boolean;
  // AI fields
  isAiSuggestion?: boolean; // true = new meal not in library (Option C card)
  reason?: string; // AI's reason for picking this meal
  suggestionIngredients?: string[]; // ingredient names for new AI meals
  suggestionCuisine?: Cuisine | null; // the AI's cuisine for a new idea
  isSkeleton?: boolean; // true = placeholder during streaming
  /** Meal prep lunch state (admin only); absent = normal slot. */
  prep?: "locked" | "skipped" | "pending";
};

/** Identity of a plan slot: one meal type on one date. */
export const slotKey = (p: { date: string; typeId: number }) =>
  `${p.date}-${p.typeId}`;

/** A meal prep slot (locked, skipped or pending), not a normal one. */
export const isPrepSlot = (p: MealCardPlan): boolean => p.prep !== undefined;
