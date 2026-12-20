import {
  CUISINE_ORDER,
  Cuisine,
  DietType,
  FoodTag,
} from './preference.constants';
import {
  EMPTY_EXCLUSIONS,
  buildConstraintsSection,
  excludedTagsFor,
  filterEligible,
  isMealEligible,
  mealWeight,
  pickWeighted,
  toCuisine,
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
    ...EMPTY_EXCLUSIONS,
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
        neverCuisineLabels: [],
        lovedCuisineLabels: [],
      }),
    ).toBe('');
  });
  it('renders diet and avoid lines', () => {
    expect(
      buildConstraintsSection({
        dietLabel: 'Vegetarian',
        dietExcludedTagLabels: ['pork', 'beef'],
        avoidLabels: ['nuts', 'coriander'],
        neverCuisineLabels: [],
        lovedCuisineLabels: [],
      }),
    ).toBe(
      `HARD CONSTRAINTS (the user's saved food preferences — never violate them, including for NEW meals you suggest):
- Diet: Vegetarian — never include: pork, beef
- Never include: nuts, coriander`,
    );
  });
});

describe('Never cuisines', () => {
  const ex = { ...EMPTY_EXCLUSIONS, neverCuisines: new Set([Cuisine.INDIAN]) };

  it('drops a meal in a Never cuisine', () =>
    expect(isMealEligible({ id: 1, cuisine: Cuisine.INDIAN }, ex)).toBe(false));

  it('keeps null and other cuisines', () => {
    expect(isMealEligible({ id: 1, cuisine: null }, ex)).toBe(true);
    expect(isMealEligible({ id: 1, cuisine: Cuisine.OTHER }, ex)).toBe(true);
  });

  it('keeps a meal whose cuisine field is missing (stale cache entry)', () =>
    expect(isMealEligible({ id: 1 }, ex)).toBe(true));

  it('keeps meals in other cuisines', () =>
    expect(isMealEligible({ id: 1, cuisine: Cuisine.THAI }, ex)).toBe(true));
});

describe('toCuisine', () => {
  it.each([
    ['italian', 'italian'],
    ['Italian ', 'italian'],
    ['MIDDLE_EASTERN', 'middle_eastern'],
    ['Middle Eastern', 'middle_eastern'],
    ['middle-eastern', 'middle_eastern'],
    ['French', 'french'],
    ['Latin American', 'latin_american'],
    ['latin-american', 'latin_american'],
    ['Peruvian', 'other'],
    ['', null],
    ['   ', null],
    [undefined, null],
    [null, null],
    [42, null],
  ])('%p → %p', (input, out) => expect(toCuisine(input)).toBe(out));
});

describe('pickWeighted', () => {
  const items = ['a', 'b', 'c'];
  // total 5: a=[0,1) b=[1,4) c=[4,5)
  const w = (x: string) => (x === 'b' ? 3 : 1);

  it('rng 0 → first', () => expect(pickWeighted(items, w, () => 0)).toBe('a'));

  it('rng just below 1 → last', () =>
    expect(pickWeighted(items, w, () => 0.9999)).toBe('c'));

  it('weights the middle item', () => {
    expect(pickWeighted(items, w, () => 0.2)).toBe('b'); // 0.2*5 = 1.0
    expect(pickWeighted(items, w, () => 0.79)).toBe('b'); // 3.95
  });

  it('all weights 1 = the old uniform pick', () => {
    for (const r of [0, 0.2, 0.5, 0.7, 0.9999]) {
      expect(
        pickWeighted(
          items,
          () => 1,
          () => r,
        ),
      ).toBe(items[Math.floor(r * items.length)]);
    }
  });

  it('throws on an empty list', () =>
    expect(() => pickWeighted([], w)).toThrow());
});

describe('mealWeight', () => {
  const loved = new Set([Cuisine.CHINESE]);
  it('3 for a loved cuisine, 1 otherwise', () => {
    expect(mealWeight({ cuisine: Cuisine.CHINESE }, loved)).toBe(3);
    expect(mealWeight({ cuisine: Cuisine.THAI }, loved)).toBe(1);
    expect(mealWeight({ cuisine: null }, loved)).toBe(1);
    expect(mealWeight({}, loved)).toBe(1);
  });
});

describe('buildConstraintsSection with cuisines', () => {
  const none = {
    dietLabel: null,
    dietExcludedTagLabels: [],
    avoidLabels: [],
  };

  it('renders Never cuisines as a hard line and Love as a soft line after the block', () => {
    expect(
      buildConstraintsSection({
        ...none,
        neverCuisineLabels: ['Indian', 'Thai'],
        lovedCuisineLabels: ['Chinese', 'Italian'],
      }),
    ).toBe(
      `HARD CONSTRAINTS (the user's saved food preferences — never violate them, including for NEW meals you suggest):
- Never suggest these cuisines: Indian, Thai

Preferred cuisines (favor these, but keep some variety): Chinese, Italian`,
    );
  });

  it('Love alone gives only the soft line', () =>
    expect(
      buildConstraintsSection({
        ...none,
        neverCuisineLabels: [],
        lovedCuisineLabels: ['Chinese'],
      }),
    ).toBe('Preferred cuisines (favor these, but keep some variety): Chinese'));

  it('Never cuisines come after the diet and avoid lines', () =>
    expect(
      buildConstraintsSection({
        dietLabel: 'Vegetarian',
        dietExcludedTagLabels: ['pork'],
        avoidLabels: ['nuts'],
        neverCuisineLabels: ['Indian'],
        lovedCuisineLabels: [],
      }),
    ).toBe(
      `HARD CONSTRAINTS (the user's saved food preferences — never violate them, including for NEW meals you suggest):
- Diet: Vegetarian — never include: pork
- Never include: nuts
- Never suggest these cuisines: Indian`,
    ));
});

describe('CUISINE_ORDER', () => {
  it('lists every cuisine exactly once', () => {
    expect([...CUISINE_ORDER].sort()).toEqual(Object.values(Cuisine).sort());
  });

  it('puts other last', () =>
    expect(CUISINE_ORDER[CUISINE_ORDER.length - 1]).toBe(Cuisine.OTHER));
});
