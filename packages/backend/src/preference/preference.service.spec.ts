import { NotFoundException } from '@nestjs/common';
import { PreferenceService } from './preference.service';
import { DietType, FoodTag } from './preference.constants';

const NUTS = FoodTag.NUTS;

type Stored = { id?: number } & Record<string, unknown>;
type Meal = {
  id: number;
  name: string;
  imageUrl: string;
  creator: { id: number } | null;
};
type Where = { where: { id?: unknown; tag?: unknown } };
type Matcher = { _value: unknown[] };

function build() {
  let stored: Stored | null = null;
  const meals: Meal[] = [
    { id: 10, name: 'Public', imageUrl: 'p.png', creator: null },
    { id: 11, name: 'Mine', imageUrl: 'm.png', creator: { id: 1 } },
    { id: 12, name: 'Theirs', imageUrl: 't.png', creator: { id: 2 } },
  ];
  const tagRows = [{ ingredientId: 2, tag: FoodTag.PORK }];

  const prefRepo = {
    findOne: jest.fn(() => Promise.resolve(stored)),
    save: jest.fn((e: Record<string, unknown>) => {
      stored = { id: 5, ...e };
      return Promise.resolve(stored);
    }),
  };
  const mealRepo = {
    findOne: jest.fn(({ where }: Where) =>
      Promise.resolve(meals.find((m) => m.id === where.id) ?? null),
    ),
  };
  const tagRepo = {
    find: jest.fn(({ where }: Where) =>
      Promise.resolve(
        tagRows.filter((r) => (where.tag as Matcher)._value.includes(r.tag)),
      ),
    ),
  };
  const service = new PreferenceService(
    prefRepo as any,
    mealRepo as any,
    tagRepo as any,
  );
  return { service, prefRepo, mealRepo, tagRepo };
}

const dto = (over: Record<string, unknown> = {}) => ({
  dietType: DietType.NONE,
  avoidTags: [],
  ...over,
});

describe('PreferenceService', () => {
  it('getMine returns defaults when no row exists', async () => {
    const { service } = build();
    await expect(service.getMine(1)).resolves.toEqual({
      dietType: 'none',
      avoidTags: [],
      hiddenMeals: [],
      onboardingCompletedAt: null,
    });
  });

  it('upsert creates the row and sets onboardingCompletedAt when completeOnboarding', async () => {
    const { service, prefRepo } = build();
    const view = await service.upsert(
      1,
      dto({
        dietType: DietType.VEGAN,
        avoidTags: [NUTS],
        completeOnboarding: true,
      }),
    );
    expect(prefRepo.save).toHaveBeenCalledTimes(1);
    expect(view.dietType).toBe(DietType.VEGAN);
    expect(view.avoidTags).toEqual([NUTS]);
    expect(view.onboardingCompletedAt).toBeInstanceOf(Date);
  });

  it('upsert keeps the first onboardingCompletedAt on a second completeOnboarding', async () => {
    const { service } = build();
    const first = await service.upsert(1, dto({ completeOnboarding: true }));
    const second = await service.upsert(1, dto({ completeOnboarding: true }));
    expect(second.onboardingCompletedAt).toBe(first.onboardingCompletedAt);
  });

  it('hideMeal is idempotent', async () => {
    const { service } = build();
    await service.hideMeal(1, 10);
    const view = await service.hideMeal(1, 10);
    expect(view.hiddenMeals).toEqual([
      { id: 10, name: 'Public', imageUrl: 'p.png' },
    ]);
  });

  it("hideMeal 404s for another user's private meal", async () => {
    const { service } = build();
    await expect(service.hideMeal(1, 12)).rejects.toThrow(NotFoundException);
    await expect(service.hideMeal(1, 99)).rejects.toThrow('Meal 99 not found');
    await expect(service.hideMeal(1, 11)).resolves.toBeDefined();
  });

  it('unhideMeal removes the meal and is idempotent', async () => {
    const { service } = build();
    await service.hideMeal(1, 10);
    await service.unhideMeal(1, 10);
    const view = await service.unhideMeal(1, 10);
    expect(view.hiddenMeals).toEqual([]);
  });

  it('exclusionsFor maps excluded tags to ingredient ids', async () => {
    const { service } = build();
    const ex = await service.exclusionsFor({
      dietType: DietType.NONE,
      avoidTags: [FoodTag.PORK],
      hiddenMealIds: [10],
    });
    expect([...ex.excludedIngredientIds]).toEqual([2]);
    expect([...ex.hiddenMealIds]).toEqual([10]);
  });

  it('exclusionsFor skips the tag query when no tags are excluded', async () => {
    const { service, tagRepo } = build();
    const ex = await service.exclusionsFor({
      dietType: DietType.NONE,
      avoidTags: [],
      hiddenMealIds: [],
    });
    expect(tagRepo.find).not.toHaveBeenCalled();
    expect(ex.excludedIngredientIds.size).toBe(0);
  });

  it('describeForPrompt for vegetarian + nuts', async () => {
    const { service } = build();
    await service.upsert(
      1,
      dto({
        dietType: DietType.VEGETARIAN,
        avoidTags: [NUTS],
      }),
    );
    await expect(service.describeForPrompt(1)).resolves.toEqual({
      dietLabel: 'Vegetarian',
      dietExcludedTagLabels: [
        'pork',
        'beef',
        'other meat',
        'poultry',
        'fish',
        'shellfish',
      ],
      avoidLabels: ['nuts'],
    });
  });

  it('describeForPrompt is null when nothing is set', async () => {
    expect(await build().service.describeForPrompt(1)).toBeNull();
  });

  it('getOptions lists diets and tags in order', () => {
    const o = build().service.getOptions();
    expect(o.dietTypes[1]).toMatchObject({
      value: 'vegetarian',
      label: 'Vegetarian',
    });
    expect(o.tags[0].value).toBe('pork');
    expect(o.tags).toHaveLength(11);
  });
});
