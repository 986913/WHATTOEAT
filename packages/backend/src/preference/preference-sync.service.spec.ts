import { NotFoundException } from '@nestjs/common';
import { EMPTY_EXCLUSIONS } from 'src/preference/preference.rules';
import { UserEntity } from 'src/user/entities/user.entity';
import { PreferenceSyncService } from './preference-sync.service';
import { DietType, FoodTag } from './preference.constants';

const manager = { tag: 'manager', findOne: jest.fn() };
const lockArgs = (userId: number) => [
  UserEntity,
  {
    select: { id: true },
    where: { id: userId },
    lock: { mode: 'pessimistic_write' },
  },
];
const view = {
  dietType: DietType.NONE,
  avoidTags: [] as FoodTag[],
  hiddenMeals: [{ id: 9, name: 'x', imageUrl: '' }],
  onboardingCompletedAt: null,
};
const dto = {
  dietType: DietType.NONE,
  avoidTags: [] as FoodTag[],
};

describe('PreferenceSyncService', () => {
  let prefs: Record<string, jest.Mock>;
  let plans: Record<string, jest.Mock>;
  let dataSource: { transaction: jest.Mock };
  let service: PreferenceSyncService;
  const exclusions = {
    ...EMPTY_EXCLUSIONS,
    excludedIngredientIds: new Set<number>(),
    hiddenMealIds: new Set<number>(),
  };
  const sync = { replacedPlans: 1, removedPlans: 0, replacements: [] };

  beforeEach(() => {
    manager.findOne.mockReset().mockResolvedValue({ id: 1 });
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
      undefined,
    );
    expect(res).toEqual({ preferences: view, sync });
  });

  it("update locks the user's row before reading or writing preferences", async () => {
    await service.update(1, dto);
    expect(manager.findOne).toHaveBeenCalledWith(...lockArgs(1));
    expect(manager.findOne.mock.invocationCallOrder[0]).toBeLessThan(
      prefs.upsert.mock.invocationCallOrder[0],
    );
  });

  it('update passes the client date to the resync, not to upsert', async () => {
    await service.update(1, { ...dto, today: '2026-12-12' });
    expect(prefs.upsert).toHaveBeenCalledWith(1, dto, manager);
    expect(plans.replaceConflictingSavedPlans).toHaveBeenCalledWith(
      1,
      exclusions,
      manager,
      '2026-12-12',
    );
  });

  it('update fails with 404 and writes nothing when the user is gone', async () => {
    manager.findOne.mockResolvedValue(null);
    await expect(service.update(1, dto)).rejects.toThrow(NotFoundException);
    expect(prefs.upsert).not.toHaveBeenCalled();
  });

  it('concurrent first-time updates run one after another (no duplicate insert)', async () => {
    // Emulate InnoDB: FOR UPDATE on the user row blocks until the holder's
    // transaction ends; the preference row exists once the first commits.
    let rowExists = false;
    let release: Promise<void> = Promise.resolve();
    dataSource.transaction.mockImplementation(
      async (cb: (m: unknown) => Promise<unknown>) => {
        let unlock!: () => void;
        const held = release;
        release = new Promise<void>((r) => (unlock = r));
        const tx = {
          ...manager,
          findOne: jest.fn(async () => {
            await held;
            return { id: 1 };
          }),
        };
        try {
          return await cb(tx);
        } finally {
          unlock();
        }
      },
    );
    const inserts: number[] = [];
    prefs.upsert.mockImplementation(async () => {
      if (!rowExists) {
        inserts.push(1);
        await new Promise((r) => setImmediate(r));
        rowExists = true;
      }
      return view;
    });

    await Promise.all([service.update(1, dto), service.update(1, dto)]);

    expect(prefs.upsert).toHaveBeenCalledTimes(2);
    expect(inserts).toHaveLength(1);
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
      undefined,
    );
    expect(res).toEqual({ preferences: view, sync });
  });

  it('hide locks the user row first and passes the client date', async () => {
    await service.hide(1, 9, '2026-12-14');
    expect(manager.findOne).toHaveBeenCalledWith(...lockArgs(1));
    expect(manager.findOne.mock.invocationCallOrder[0]).toBeLessThan(
      prefs.hideMeal.mock.invocationCallOrder[0],
    );
    expect(plans.replaceConflictingSavedPlans).toHaveBeenCalledWith(
      1,
      exclusions,
      manager,
      '2026-12-14',
    );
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
