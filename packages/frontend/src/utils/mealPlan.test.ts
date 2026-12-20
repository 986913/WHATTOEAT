import { planRowToSlot, withReplacedMeal, withSavedIdea } from './mealPlan';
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

test('withSavedIdea turns an idea into your own dish', () => {
  const idea: MealCardPlan = {
    date: '2026-12-19',
    typeId: 3,
    mealId: null,
    isAiSuggestion: true,
    mealName: 'Pho',
    suggestionIngredients: ['rice noodles', 'beef'],
  };
  expect(withSavedIdea(idea, { id: 42, name: 'Pho', imageUrl: '' })).toEqual({
    ...idea,
    mealId: 42,
    isAiSuggestion: false,
    isOwnMeal: true,
    mealImageUrl: undefined,
    mealVideoUrl:
      'https://www.youtube.com/results?search_query=how%20to%20cook%20Pho',
    mealIngredients: [
      { id: 0, name: 'rice noodles' },
      { id: 1, name: 'beef' },
    ],
  });
});

test('withSavedIdea clears suggestionCuisine', () => {
  const idea: MealCardPlan = {
    date: '2026-12-19',
    typeId: 3,
    mealId: null,
    isAiSuggestion: true,
    mealName: 'Pho',
    suggestionCuisine: 'vietnamese',
  };
  expect(
    withSavedIdea(idea, { id: 42, name: 'Pho', imageUrl: '' })
      .suggestionCuisine,
  ).toBeUndefined();
});

test('withReplacedMeal clears suggestionCuisine', () => {
  const idea: MealCardPlan = {
    ...slot,
    mealId: null,
    isAiSuggestion: true,
    suggestionCuisine: 'thai',
  };
  expect(
    withReplacedMeal(idea, { mealId: 9 }).suggestionCuisine,
  ).toBeUndefined();
});

test('planRowToSlot marks locked rows', () => {
  const row = {
    date: '2026-12-21',
    type: { id: 2 },
    meal: { id: 9, name: 'x' },
  };
  expect(planRowToSlot({ ...row, locked: true }).prep).toBe('locked');
  expect(planRowToSlot({ ...row, locked: false }).prep).toBeUndefined();
  expect(planRowToSlot(row).prep).toBeUndefined();
});
