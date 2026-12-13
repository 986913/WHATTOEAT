import { PreferenceSyncService } from './preference-sync.service';
import { DietType, FoodTag } from './preference.constants';

const manager = { tag: 'manager' };
const view = {
  dietType: DietType.NONE,
  avoidTags: [] as FoodTag[],
  avoidIngredients: [],
  hiddenMeals: [{ id: 9, name: 'x', imageUrl: '' }],
  onboardingCompletedAt: null,
};
const dto = {
  dietType: DietType.NONE,
  avoidTags: [] as FoodTag[],
  avoidIngredientIds: [],
};

describe('PreferenceSyncService', () => {
  let prefs: Record<string, jest.Mock>;
  let plans: Record<string, jest.Mock>;
  let dataSource: { transaction: jest.Mock };
  let service: PreferenceSyncService;
  const exclusions = {
    excludedIngredientIds: new Set<number>(),
    hiddenMealIds: new Set<number>(),
  };
  const sync = { replacedPlans: 1, removedPlans: 0, replacements: [] };

  beforeEach(() => {
    prefs = {
      upsert: jest.fn().mockResolvedValue(view),
      hideMeal: jest.fn().mockResolvedValue(view),
      unhideMeal: jest.fn().mockResolvedValue(view),
      getMine: jest.fn().mockResolvedValue(view),
      exclusionsFor: jest.fn().mockResolvedValue(exclusions),
      resolveExclusions: jest.fn().mockResolvedValue(exclusions),
    };
    plans = {
      replaceConflictingSavedPlans: jest.fn().mockResolvedValue(sync),
      getEligibleMealsByType: jest.fn(),
    };
    dataSource = {
      transaction: jest.fn((cb: (m: unknown) => unknown) => cb(manager)),
    };
    service = new PreferenceSyncService(
      dataSource as never,
      prefs as never,
      plans as never,
    );
  });

  it('update runs upsert and replacement in the same transaction manager', async () => {
    const res = await service.update(1, dto);
    expect(prefs.upsert).toHaveBeenCalledWith(1, dto, manager);
    expect(prefs.resolveExclusions).toHaveBeenCalledWith(1, manager);
    expect(plans.replaceConflictingSavedPlans).toHaveBeenCalledWith(
      1,
      exclusions,
      manager,
    );
    expect(res).toEqual({ preferences: view, sync });
  });

  it('update rolls back when replacement throws', async () => {
    plans.replaceConflictingSavedPlans.mockRejectedValue(new Error('boom'));
    await expect(service.update(1, dto)).rejects.toThrow('boom');
  });

  it('hide uses the same manager and returns sync', async () => {
    const res = await service.hide(1, 9);
    expect(prefs.hideMeal).toHaveBeenCalledWith(1, 9, manager);
    expect(plans.replaceConflictingSavedPlans).toHaveBeenCalledWith(
      1,
      exclusions,
      manager,
    );
    expect(res).toEqual({ preferences: view, sync });
  });

  it('unhide does not replace plans', async () => {
    const res = await service.unhide(1, 9);
    expect(prefs.unhideMeal).toHaveBeenCalledWith(1, 9);
    expect(plans.replaceConflictingSavedPlans).not.toHaveBeenCalled();
    expect(res).toEqual({ preferences: view });
  });

  it('previewCount counts distinct meals across types', async () => {
    plans.getEligibleMealsByType.mockImplementation((typeId: number) =>
      Promise.resolve(
        { 1: [{ id: 1 }], 2: [{ id: 2 }, { id: 3 }], 3: [{ id: 3 }] }[typeId],
      ),
    );
    const res = await service.previewCount(1, dto);
    expect(prefs.exclusionsFor).toHaveBeenCalledWith({
      ...dto,
      hiddenMealIds: [9],
    });
    expect(plans.getEligibleMealsByType).toHaveBeenCalledWith(2, 1, exclusions);
    expect(res).toEqual({ total: 3, byType: { 1: 1, 2: 2, 3: 1 } });
  });
});
