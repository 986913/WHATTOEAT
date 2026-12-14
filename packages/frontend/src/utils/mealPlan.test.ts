import { planRowToSlot, withReplacedMeal } from './mealPlan';
import type { MealCardPlan } from '../types/plan';

const slot: MealCardPlan = {
  date: '2026-12-17',
  typeId: 2,
  mealId: 5,
  mealName: 'Mine',
  isOwnMeal: true,
};

test("withReplacedMeal takes the new dish's ownership", () => {
  expect(
    withReplacedMeal(slot, {
      mealId: 9,
      mealName: 'Built-in',
      isOwnMeal: false,
    }).isOwnMeal,
  ).toBe(false);
  expect(
    withReplacedMeal(
      { ...slot, isOwnMeal: false },
      { mealId: 7, isOwnMeal: true },
    ).isOwnMeal,
  ).toBe(true);
  expect(withReplacedMeal(slot, { mealId: 9 }).isOwnMeal).toBeFalsy();
});

test('planRowToSlot reads isOwnMeal from the saved row', () => {
  expect(
    planRowToSlot({
      date: '2026-12-17',
      type: { id: 2 },
      meal: { id: 5, name: 'x', isOwnMeal: true },
    }).isOwnMeal,
  ).toBe(true);
  expect(
    planRowToSlot({ date: '2026-12-17', type: { id: 2 }, meal: null })
      .isOwnMeal,
  ).toBe(false);
});
