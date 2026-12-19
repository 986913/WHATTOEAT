import {
  CUISINE_ORDER,
  Cuisine,
  DIET_RULES,
  DietType,
  FoodTag,
  LOVE_WEIGHT,
  TAG_ORDER,
} from './preference.constants';

/** Everything a user's preferences say about picking meals. */
export type MealExclusions = {
  excludedIngredientIds: Set<number>;
  hiddenMealIds: Set<number>;
  /** Never: hard-filtered like an excluded ingredient */
  neverCuisines: Set<Cuisine>;
  /** Love: not a filter; weights random picks (see mealWeight) */
  lovedCuisines: Set<Cuisine>;
};

export const EMPTY_EXCLUSIONS: MealExclusions = {
  excludedIngredientIds: new Set<number>(),
  hiddenMealIds: new Set<number>(),
  neverCuisines: new Set<Cuisine>(),
  lovedCuisines: new Set<Cuisine>(),
};

export function excludedTagsFor(
  dietType: DietType,
  avoidTags: FoodTag[],
): FoodTag[] {
  const excluded = new Set<FoodTag>([...DIET_RULES[dietType], ...avoidTags]);
  return TAG_ORDER.filter((tag) => excluded.has(tag));
}

type EligibleMeal = {
  id: number;
  ingredients?: { id: number }[];
  /** null / missing (e.g. a cache entry from before the column) = Okay */
  cuisine?: Cuisine | null;
};

export function isMealEligible(
  meal: EligibleMeal,
  ex: MealExclusions,
): boolean {
  if (ex.hiddenMealIds.has(meal.id)) return false;
  if (meal.cuisine && ex.neverCuisines.has(meal.cuisine)) return false;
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

const CUISINE_VALUES = new Set<string>(CUISINE_ORDER);

/**
 * Normalize a cuisine from outside (the AI, an untyped request body):
 * blank / missing / not a string → null; a known value (any case, padded) →
 * that value; anything else → OTHER, so it is stored but never filtered.
 */
export function toCuisine(value: unknown): Cuisine | null {
  if (typeof value !== 'string') return null;
  // "Middle Eastern" / "middle-eastern" → middle_eastern
  const v = value
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  if (!v) return null;
  return CUISINE_VALUES.has(v) ? (v as Cuisine) : Cuisine.OTHER;
}

/** Random-pick weight: LOVE_WEIGHT for a loved cuisine, else 1. */
export function mealWeight(
  meal: { cuisine?: Cuisine | null },
  loved: Set<Cuisine>,
): number {
  return meal.cuisine && loved.has(meal.cuisine) ? LOVE_WEIGHT : 1;
}

/**
 * Pick one item with probability proportional to its weight. With every
 * weight 1 this is exactly the old `items[Math.floor(rng() * length)]`.
 */
export function pickWeighted<T>(
  items: T[],
  weight: (t: T) => number,
  rng: () => number = Math.random,
): T {
  if (items.length === 0) throw new Error('pickWeighted: no items');
  const total = items.reduce((s, x) => s + weight(x), 0);
  let r = rng() * total;
  for (const x of items) {
    r -= weight(x);
    if (r < 0) return x;
  }
  return items[items.length - 1]; // float guard
}

export type PromptConstraints = {
  dietLabel: string | null;
  dietExcludedTagLabels: string[];
  avoidLabels: string[];
  /** Never cuisines: a hard line in the constraints block */
  neverCuisineLabels: string[];
  /** Love cuisines: a soft preference after the block, never a constraint */
  lovedCuisineLabels: string[];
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
  if (c.neverCuisineLabels.length > 0) {
    lines.push(
      `- Never suggest these cuisines: ${c.neverCuisineLabels.join(', ')}`,
    );
  }
  const sections: string[] = [];
  if (lines.length > 0) {
    sections.push(
      [
        `HARD CONSTRAINTS (the user's saved food preferences — never violate them, including for NEW meals you suggest):`,
        ...lines,
      ].join('\n'),
    );
  }
  if (c.lovedCuisineLabels.length > 0) {
    sections.push(
      `Preferred cuisines (favor these, but keep some variety): ${c.lovedCuisineLabels.join(', ')}`,
    );
  }
  return sections.join('\n\n');
}
