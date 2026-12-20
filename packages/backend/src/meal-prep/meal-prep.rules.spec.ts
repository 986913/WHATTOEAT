import {
  avoidWindowStart,
  pickPrepMeal,
  prepWeekdays,
  weekStartOf,
} from './meal-prep.rules';
import { MealEntity } from 'src/meal/entities/meal.entity';
import { Cuisine } from 'src/preference/preference.constants';

const meal = (id: number, cuisine: Cuisine | null = null) =>
  ({ id, name: `m${id}`, cuisine }) as MealEntity;

describe('meal-prep rules', () => {
  describe('weekStartOf', () => {
    it('maps a Wednesday to its Monday', () => {
      expect(weekStartOf('2026-12-23')).toBe('2026-12-21');
    });
    it('keeps a Monday', () => {
      expect(weekStartOf('2026-12-21')).toBe('2026-12-21');
    });
    it('maps a Sunday to the Monday 6 days earlier', () => {
      expect(weekStartOf('2026-12-27')).toBe('2026-12-21');
    });
  });

  it('prepWeekdays returns Mon-Fri', () => {
    expect(prepWeekdays('2026-12-21')).toEqual([
      '2026-12-21',
      '2026-12-22',
      '2026-12-23',
      '2026-12-24',
      '2026-12-25',
    ]);
  });

  it('avoidWindowStart is 28 days earlier', () => {
    expect(avoidWindowStart('2026-12-21')).toBe('2026-11-23');
  });

  describe('pickPrepMeal', () => {
    const none = new Set<Cuisine>();
    it('skips recent ids', () => {
      const r = pickPrepMeal([meal(1), meal(2)], new Set([1]), undefined, none);
      expect(r?.id).toBe(2);
    });
    it('skips excludeMealId', () => {
      const r = pickPrepMeal([meal(1), meal(2)], new Set(), 2, none);
      expect(r?.id).toBe(1);
    });
    it('falls back to recent when only recent remain', () => {
      const r = pickPrepMeal([meal(1), meal(2)], new Set([1, 2]), 2, none);
      expect(r?.id).toBe(1);
    });
    it('returns null for an empty pool', () => {
      expect(pickPrepMeal([], new Set(), undefined, none)).toBeNull();
    });
    it('returns null when the only meal is excludeMealId', () => {
      expect(pickPrepMeal([meal(1)], new Set(), 1, none)).toBeNull();
    });
    it('rand 0 and 0.9999 pick the first and last candidate', () => {
      const pool = [meal(1), meal(2), meal(3)];
      expect(pickPrepMeal(pool, new Set(), undefined, none, () => 0)?.id).toBe(
        1,
      );
      expect(
        pickPrepMeal(pool, new Set(), undefined, none, () => 0.9999)?.id,
      ).toBe(3);
    });
  });
});
