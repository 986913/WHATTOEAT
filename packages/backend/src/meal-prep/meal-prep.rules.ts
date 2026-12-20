import * as dayjs from 'dayjs';
import { MealEntity } from 'src/meal/entities/meal.entity';
import { Cuisine } from 'src/preference/preference.constants';
import { mealWeight, pickWeighted } from 'src/preference/preference.rules';

const FMT = 'YYYY-MM-DD';

/** The Monday on or before `date` (a Sunday maps to the Monday 6 days earlier). */
export function weekStartOf(date: string): string {
  const d = dayjs(date);
  const back = (d.day() + 6) % 7; // Mon=0 … Sun=6
  return d.subtract(back, 'day').format(FMT);
}

/** The 5 dates Mon–Fri of the prep week starting `weekStart`. */
export function prepWeekdays(weekStart: string): string[] {
  return [0, 1, 2, 3, 4].map((i) => dayjs(weekStart).add(i, 'day').format(FMT));
}

/** Start of the avoid window: dishes in [this, weekStart) are "recent". */
export function avoidWindowStart(weekStart: string): string {
  return dayjs(weekStart).subtract(28, 'day').format(FMT);
}

/**
 * Pick a prep dish: skip `excludeMealId` and recent dishes; if that leaves
 * nothing, allow recent ones again. Null when still nothing.
 */
export function pickPrepMeal(
  pool: MealEntity[],
  recentIds: Set<number>,
  excludeMealId: number | undefined,
  loved: Set<Cuisine>,
  rand: () => number = Math.random,
): MealEntity | null {
  const base = pool.filter((m) => m.id !== excludeMealId);
  const fresh = base.filter((m) => !recentIds.has(m.id));
  const candidates = fresh.length > 0 ? fresh : base;
  if (candidates.length === 0) return null;
  return pickWeighted(candidates, (m) => mealWeight(m, loved), rand);
}
