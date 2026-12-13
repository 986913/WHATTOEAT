import { DietType, FoodTag } from './preference.constants';
import {
  EMPTY_EXCLUSIONS,
  buildConstraintsSection,
  excludedTagsFor,
  filterEligible,
  isMealEligible,
} from './preference.rules';

describe('excludedTagsFor', () => {
  it('vegan = vegetarian + dairy, egg', () =>
    expect(excludedTagsFor(DietType.VEGAN, [])).toEqual([
      'pork',
      'beef',
      'other_meat',
      'poultry',
      'fish',
      'shellfish',
      'dairy',
      'egg',
    ]));
  it('unions avoidTags without duplicates', () =>
    expect(
      excludedTagsFor(DietType.HALAL_FRIENDLY, [FoodTag.PORK, FoodTag.NUTS]),
    ).toEqual(['pork', 'nuts', 'alcohol']));
  it('none + nothing = []', () =>
    expect(excludedTagsFor(DietType.NONE, [])).toEqual([]));
});

describe('isMealEligible / filterEligible', () => {
  const ex = {
    excludedIngredientIds: new Set([10]),
    hiddenMealIds: new Set([3]),
  };
  it('drops a meal containing an excluded ingredient', () =>
    expect(
      isMealEligible({ id: 1, ingredients: [{ id: 5 }, { id: 10 }] }, ex),
    ).toBe(false));
  it('drops a hidden meal', () =>
    expect(isMealEligible({ id: 3, ingredients: [] }, ex)).toBe(false));
  it('keeps meals with no ingredients', () => {
    expect(isMealEligible({ id: 4 }, ex)).toBe(true);
    expect(isMealEligible({ id: 4, ingredients: [] }, ex)).toBe(true);
  });
  it('EMPTY_EXCLUSIONS keeps everything', () =>
    expect(
      filterEligible([{ id: 1, ingredients: [{ id: 10 }] }], EMPTY_EXCLUSIONS),
    ).toHaveLength(1));
});

describe('buildConstraintsSection', () => {
  it('returns empty string for null or nothing to say', () => {
    expect(buildConstraintsSection(null)).toBe('');
    expect(
      buildConstraintsSection({
        dietLabel: null,
        dietExcludedTagLabels: [],
        avoidLabels: [],
      }),
    ).toBe('');
  });
  it('renders diet and avoid lines', () => {
    expect(
      buildConstraintsSection({
        dietLabel: 'Vegetarian',
        dietExcludedTagLabels: ['pork', 'beef'],
        avoidLabels: ['nuts', 'coriander'],
      }),
    ).toBe(
      `HARD CONSTRAINTS (the user's saved food preferences — never violate them, including for NEW meals you suggest):
- Diet: Vegetarian — never include: pork, beef
- Never include: nuts, coriander`,
    );
  });
});
