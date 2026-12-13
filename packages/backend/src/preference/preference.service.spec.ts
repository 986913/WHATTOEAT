import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PreferenceService } from './preference.service';
import { DietType, FoodTag } from './preference.constants';
import { EMPTY_EXCLUSIONS } from './preference.rules';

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

function build(opts: { enabled?: boolean | string } = {}) {
  const enabled = opts.enabled ?? true;
  let stored: Stored | null = null;
  const ingredients = [
    { id: 1, name: 'Coriander' },
    { id: 2, name: 'Pork belly' },
  ];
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
  const ingredientRepo = {
    find: jest.fn(({ where }: Where) => {
      const ids = (where.id as Matcher)._value as number[];
      return Promise.resolve(ingredients.filter((i) => ids.includes(i.id)));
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
  const config = { get: jest.fn(() => enabled) };
  const service = new PreferenceService(
    prefRepo as any,
    ingredientRepo as any,
    mealRepo as any,
    tagRepo as any,
    config as any,
  );
  return { service, prefRepo, ingredientRepo, mealRepo, tagRepo, config };
}

const dto = (over: Record<string, unknown> = {}) => ({
  dietType: DietType.NONE,
  avoidTags: [],
  avoidIngredientIds: [],
  ...over,
});

describe('PreferenceService', () => {
  it('getMine returns defaults when no row exists', async () => {
    const { service } = build();
    await expect(service.getMine(1)).resolves.toEqual({
      dietType: 'none',
      avoidTags: [],
      avoidIngredients: [],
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
        avoidIngredientIds: [1],
        completeOnboarding: true,
      }),
    );
    expect(prefRepo.save).toHaveBeenCalledTimes(1);
    expect(view.dietType).toBe(DietType.VEGAN);
    expect(view.avoidTags).toEqual([NUTS]);
    expect(view.avoidIngredients).toEqual([{ id: 1, name: 'Coriander' }]);
    expect(view.onboardingCompletedAt).toBeInstanceOf(Date);
  });

  it('upsert keeps the first onboardingCompletedAt on a second completeOnboarding', async () => {
    const { service } = build();
    const first = await service.upsert(1, dto({ completeOnboarding: true }));
    const second = await service.upsert(1, dto({ completeOnboarding: true }));
    expect(second.onboardingCompletedAt).toBe(first.onboardingCompletedAt);
  });

  it('upsert rejects unknown ingredient ids', async () => {
    const { service, prefRepo } = build();
    await expect(
      service.upsert(1, dto({ avoidIngredientIds: [1, 7, 9] })),
    ).rejects.toThrow(new BadRequestException('Unknown ingredient ids: 7, 9'));
    expect(prefRepo.save).not.toHaveBeenCalled();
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

  it('exclusionsFor unions tag-derived and explicit ingredient ids', async () => {
    const { service } = build();
    const ex = await service.exclusionsFor({
      dietType: DietType.NONE,
      avoidTags: [FoodTag.PORK],
      avoidIngredientIds: [1],
      hiddenMealIds: [10],
    });
    expect([...ex.excludedIngredientIds].sort()).toEqual([1, 2]);
    expect([...ex.hiddenMealIds]).toEqual([10]);
  });

  it('exclusionsFor skips the tag query when no tags are excluded', async () => {
    const { service, tagRepo } = build();
    const ex = await service.exclusionsFor({
      dietType: DietType.NONE,
      avoidTags: [],
      avoidIngredientIds: [1],
      hiddenMealIds: [],
    });
    expect(tagRepo.find).not.toHaveBeenCalled();
    expect([...ex.excludedIngredientIds]).toEqual([1]);
  });

  it('exclusionsFor returns EMPTY_EXCLUSIONS when the flag is off', async () => {
    const { service, tagRepo } = build({ enabled: false });
    const ex = await service.exclusionsFor({
      dietType: DietType.VEGAN,
      avoidTags: [],
      avoidIngredientIds: [1],
      hiddenMealIds: [10],
    });
    expect(ex).toBe(EMPTY_EXCLUSIONS);
    expect(tagRepo.find).not.toHaveBeenCalled();
  });

  it('treats the string "true" as enabled', () => {
    expect(build({ enabled: 'true' }).service.isEnabled()).toBe(true);
    expect(build({ enabled: 'false' }).service.isEnabled()).toBe(false);
  });

  it('describeForPrompt for vegetarian + nuts + Coriander', async () => {
    const { service } = build();
    await service.upsert(
      1,
      dto({
        dietType: DietType.VEGETARIAN,
        avoidTags: [NUTS],
        avoidIngredientIds: [1],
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
      avoidLabels: ['nuts', 'coriander'],
    });
  });

  it('describeForPrompt is null when disabled or nothing is set', async () => {
    expect(await build().service.describeForPrompt(1)).toBeNull();
    const off = build({ enabled: false });
    expect(await off.service.describeForPrompt(1)).toBeNull();
  });

  it('getOptions lists diets and tags in order', () => {
    const o = build().service.getOptions();
    expect(o.enabled).toBe(true);
    expect(o.dietTypes[1]).toMatchObject({
      value: 'vegetarian',
      label: 'Vegetarian',
    });
    expect(o.tags[0].value).toBe('pork');
    expect(o.tags).toHaveLength(11);
  });
});
