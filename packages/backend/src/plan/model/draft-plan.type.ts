export type DraftPlan = {
  date: string;
  typeId: number;
  mealId: number | null;
  /** true when no meal fits the user's preferences for this slot (no meal fields set) */
  noMatch?: boolean;
  mealName?: string;
  mealVideoUrl?: string;
  mealImageUrl?: string;
  mealIngredients?: { id: number; name: string }[];
  isOwnMeal?: boolean;
  /** meal prep slot state (admin only); absent = normal slot */
  prep?: 'locked' | 'skipped' | 'pending';
};
