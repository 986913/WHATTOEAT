import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { MealPrepService } from './meal-prep.service';
import { MealPrepWeekEntity } from './entities/meal-prep-week.entity';
import { MealEntity } from 'src/meal/entities/meal.entity';
import { PreferenceService } from 'src/preference/preference.service';
import { EMPTY_EXCLUSIONS } from 'src/preference/preference.rules';
import { Cuisine } from 'src/preference/preference.constants';

const meal = (id: number, cuisine: Cuisine | null = null) =>
  ({
    id,
    name: `m${id}`,
    imageUrl: 'i',
    videoUrl: 'v',
    cuisine,
    ingredients: [],
  }) as unknown as MealEntity;

function qb(result: { many?: unknown[]; raw?: unknown[] }) {
  const q: Record<string, jest.Mock> = {};
  for (const k of [
    'leftJoin',
    'leftJoinAndSelect',
    'where',
    'andWhere',
    'select',
  ]) {
    q[k] = jest.fn().mockReturnValue(q);
  }
  q.getMany = jest.fn().mockResolvedValue(result.many ?? []);
  q.getRawMany = jest.fn().mockResolvedValue(result.raw ?? []);
  return q;
}

describe('MealPrepService', () => {
  let service: MealPrepService;
  const weekRepo = { find: jest.fn(), createQueryBuilder: jest.fn() };
  const mealRepo = { createQueryBuilder: jest.fn() };
  const prefs = { resolveExclusions: jest.fn() };

  beforeEach(async () => {
    jest.resetAllMocks();
    prefs.resolveExclusions.mockResolvedValue(EMPTY_EXCLUSIONS);
    const mod = await Test.createTestingModule({
      providers: [
        MealPrepService,
        { provide: getRepositoryToken(MealPrepWeekEntity), useValue: weekRepo },
        { provide: getRepositoryToken(MealEntity), useValue: mealRepo },
        { provide: PreferenceService, useValue: prefs },
      ],
    }).compile();
    service = mod.get(MealPrepService);
  });

  it('getStates defaults missing weeks to enabled with no meal', async () => {
    weekRepo.find.mockResolvedValue([]);
    const s = await service.getStates(1, ['2026-12-21', '2026-12-28']);
    expect(s.get('2026-12-21')).toEqual({ enabled: true, meal: null });
    expect(s.get('2026-12-28')).toEqual({ enabled: true, meal: null });
  });

  it('getStates maps a disabled row', async () => {
    weekRepo.find.mockResolvedValue([
      { weekStart: '2026-12-21', enabled: false, meal: null },
    ]);
    const s = await service.getStates(1, ['2026-12-21']);
    expect(s.get('2026-12-21')).toEqual({ enabled: false, meal: null });
  });

  it('getStates maps a row with a dish', async () => {
    weekRepo.find.mockResolvedValue([
      { weekStart: '2026-12-21', enabled: true, meal: meal(5, Cuisine.OTHER) },
    ]);
    const s = await service.getStates(1, ['2026-12-21']);
    expect(s.get('2026-12-21')?.meal).toEqual({
      id: 5,
      name: 'm5',
      imageUrl: 'i',
      videoUrl: 'v',
      cuisine: Cuisine.OTHER,
    });
  });

  it('roll filters by preferences', async () => {
    prefs.resolveExclusions.mockResolvedValue({
      ...EMPTY_EXCLUSIONS,
      neverCuisines: new Set([Cuisine.OTHER]),
    });
    mealRepo.createQueryBuilder.mockReturnValue(
      qb({ many: [meal(1, Cuisine.OTHER), meal(2)] }),
    );
    weekRepo.createQueryBuilder.mockReturnValue(qb({ raw: [] }));
    for (let i = 0; i < 20; i++) {
      const r = await service.roll(1, '2026-12-21');
      expect(r.meal?.id).toBe(2);
    }
  });

  it('roll avoids the last 4 weeks', async () => {
    mealRepo.createQueryBuilder.mockReturnValue(
      qb({ many: [meal(1), meal(2)] }),
    );
    const recentQb = qb({ raw: [{ mealId: '1' }] });
    weekRepo.createQueryBuilder.mockReturnValue(recentQb);
    const r = await service.roll(1, '2026-12-21');
    expect(recentQb.andWhere).toHaveBeenCalledWith('w.week_start >= :from', {
      from: '2026-11-23',
    });
    expect(recentQb.andWhere).toHaveBeenCalledWith('w.week_start < :to', {
      to: '2026-12-21',
    });
    expect(r.meal?.id).toBe(2);
  });

  it('roll returns { meal: null } when nothing is eligible', async () => {
    mealRepo.createQueryBuilder.mockReturnValue(qb({ many: [] }));
    weekRepo.createQueryBuilder.mockReturnValue(qb({ raw: [] }));
    await expect(service.roll(1, '2026-12-21')).resolves.toEqual({
      meal: null,
    });
  });
});
