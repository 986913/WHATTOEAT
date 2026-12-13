import {
  DIET_RULES,
  DietType,
  FoodTag,
  TAG_ORDER,
} from './preference.constants';

export type MealExclusions = {
  excludedIngredientIds: Set<number>;
  hiddenMealIds: Set<number>;
};

export const EMPTY_EXCLUSIONS: MealExclusions = {
  excludedIngredientIds: new Set<number>(),
  hiddenMealIds: new Set<number>(),
};

export function excludedTagsFor(
  dietType: DietType,
  avoidTags: FoodTag[],
): FoodTag[] {
  const excluded = new Set<FoodTag>([...DIET_RULES[dietType], ...avoidTags]);
  return TAG_ORDER.filter((tag) => excluded.has(tag));
}

type EligibleMeal = { id: number; ingredients?: { id: number }[] };

export function isMealEligible(
  meal: EligibleMeal,
  ex: MealExclusions,
): boolean {
  if (ex.hiddenMealIds.has(meal.id)) return false;
  return !(meal.ingredients ?? []).some((i) =>
    ex.excludedIngredientIds.has(i.id),
  );
}

export function filterEligible<T extends EligibleMeal>(
  meals: T[],
  ex: MealExclusions,
): T[] {
  return meals.filter((m) => isMealEligible(m, ex));
}

export type PromptConstraints = {
  dietLabel: string | null;
  dietExcludedTagLabels: string[];
  avoidLabels: string[];
};

export function buildConstraintsSection(c: PromptConstraints | null): string {
  if (!c) return '';
  const lines: string[] = [];
  if (c.dietLabel) {
    lines.push(
      `- Diet: ${c.dietLabel} — never include: ${c.dietExcludedTagLabels.join(', ')}`,
    );
  }
  if (c.avoidLabels.length > 0) {
    lines.push(`- Never include: ${c.avoidLabels.join(', ')}`);
  }
  if (lines.length === 0) return '';
  return [
    `HARD CONSTRAINTS (the user's saved food preferences — never violate them, including for NEW meals you suggest):`,
    ...lines,
  ].join('\n');
}
