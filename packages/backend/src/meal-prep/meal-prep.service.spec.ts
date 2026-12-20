import { Test } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { PlanEntity } from 'src/plan/entities/plan.entity';
import { UserEntity } from 'src/user/entities/user.entity';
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
        { provide: DataSource, useValue: {} },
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

describe('MealPrepService writes', () => {
  const TODAY = '2026-12-21';
  const WEEK = '2026-12-21';
  let service: MealPrepService;
  let calls: string[];
  let saves: any[];
  let deletes: { wheres: any[] }[];
  let manager: any;
  let found: any;
  let weekRow: any;
  let stateRows: any[];
  const dataSource = { transaction: jest.fn() };

  const prepMeal = (over: Partial<any> = {}) => ({
    id: 7,
    name: 'm7',
    imageUrl: 'i',
    videoUrl: 'v',
    cuisine: null,
    mealPrep: true,
    creator: null,
    ...over,
  });

  // resolveSyncToday trusts a client date only within ±1 day of the server date
  const at = (d: string) => jest.setSystemTime(new Date(`${d}T12:00:00`));

  afterEach(() => jest.useRealTimers());

  beforeEach(async () => {
    jest.useFakeTimers({
      doNotFake: [
        'nextTick',
        'setImmediate',
        'setTimeout',
        'setInterval',
        'clearTimeout',
        'clearInterval',
        'clearImmediate',
        'queueMicrotask',
        'performance',
        'hrtime',
      ],
    });
    at(TODAY);
    jest.resetAllMocks();
    calls = [];
    saves = [];
    deletes = [];
    found = prepMeal();
    weekRow = null;
    stateRows = [];
    manager = {
      findOne: jest.fn(async (entity: any, opts: any) => {
        calls.push(`findOne:${entity.name}:${opts?.lock?.mode ?? ''}`);
        if (entity === UserEntity) return { id: 1 };
        if (entity === MealEntity) return found;
        return weekRow; // existing week row, if any
      }),
      find: jest.fn().mockResolvedValue([]),
      create: jest.fn((_e: any, d: any) => d),
      save: jest.fn(async (entity: any, data: any) => {
        saves.push({ entity, data });
        return data;
      }),
      getRepository: jest.fn().mockReturnValue({
        find: jest.fn(async () => stateRows),
      }),
      createQueryBuilder: jest.fn(() => {
        const rec = { wheres: [] as any[] };
        deletes.push(rec);
        const q: any = {};
        q.delete = () => q;
        q.from = () => q;
        q.where = (...a: any[]) => (rec.wheres.push(a), q);
        q.andWhere = (...a: any[]) => (rec.wheres.push(a), q);
        q.execute = jest.fn().mockResolvedValue({ affected: 0 });
        return q;
      }),
    };
    dataSource.transaction.mockImplementation(async (cb: any) => cb(manager));
    const mod = await Test.createTestingModule({
      providers: [
        MealPrepService,
        { provide: getRepositoryToken(MealPrepWeekEntity), useValue: {} },
        { provide: getRepositoryToken(MealEntity), useValue: {} },
        { provide: PreferenceService, useValue: {} },
        { provide: DataSource, useValue: dataSource },
      ],
    }).compile();
    service = mod.get(MealPrepService);
  });

  const lunchSaves = () => saves.filter((s) => s.entity === PlanEntity);
  const flat = (d: { wheres: any[] }) => JSON.stringify(d.wheres);

  it('confirm writes locked lunches Mon–Fri', async () => {
    await service.confirmMeal(1, WEEK, 7, TODAY);
    const l = lunchSaves();
    expect(l).toHaveLength(5);
    for (const s of l) {
      expect(s.data.locked).toBe(true);
      expect(s.data.type.id).toBe(2);
      expect(s.data.meal.id).toBe(7);
    }
    expect(l.map((s) => s.data.date)).toEqual([
      '2026-12-21',
      '2026-12-22',
      '2026-12-23',
      '2026-12-24',
      '2026-12-25',
    ]);
  });

  it('confirm writes only dates >= today', async () => {
    at('2026-12-23');
    await service.confirmMeal(1, WEEK, 7, '2026-12-23');
    expect(lunchSaves().map((s) => s.data.date)).toEqual([
      '2026-12-23',
      '2026-12-24',
      '2026-12-25',
    ]);
  });

  it('confirm overwrites an unlocked lunch and deletes breakfasts', async () => {
    await service.confirmMeal(1, WEEK, 7, TODAY);
    // one delete clears both breakfast (1) and any existing lunch (2) first
    const del = deletes.find((d) => flat(d).includes('type_id'))!;
    expect(del).toBeDefined();
    expect(flat(del)).toContain('type_id IN (:...typeIds)');
    expect(JSON.stringify(del.wheres)).toContain('[1,2]');
    expect(JSON.stringify(del.wheres)).toContain('2026-12-21');
  });

  it('confirm records the week as enabled with the meal', async () => {
    await service.confirmMeal(1, WEEK, 7, TODAY);
    const w = saves.find((s) => s.entity === MealPrepWeekEntity)!;
    expect(w.data).toMatchObject({
      weekStart: WEEK,
      enabled: true,
      meal: { id: 7 },
      user: { id: 1 },
    });
  });

  it('confirm 404s for a meal without mealPrep', async () => {
    found = prepMeal({ mealPrep: false });
    await expect(service.confirmMeal(1, WEEK, 7, TODAY)).rejects.toThrow(
      NotFoundException,
    );
    expect(saves).toHaveLength(0);
  });

  it('confirm 404s for another user dish', async () => {
    found = prepMeal({ creator: { id: 2 } });
    await expect(service.confirmMeal(1, WEEK, 7, TODAY)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('confirm 404s for a missing meal', async () => {
    found = null;
    await expect(service.confirmMeal(1, WEEK, 7, TODAY)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('confirm accepts own dish and a meal without the lunch type', async () => {
    found = prepMeal({ creator: { id: 1 }, types: [] });
    await service.confirmMeal(1, WEEK, 7, TODAY);
    expect(lunchSaves()).toHaveLength(5);
  });

  it('disable removes only locked future lunches', async () => {
    at('2026-12-23');
    await service.setEnabled(1, WEEK, false, '2026-12-23');
    const w = saves.find((s) => s.entity === MealPrepWeekEntity)!;
    expect(w.data).toMatchObject({ enabled: false, meal: null });
    expect(deletes).toHaveLength(1);
    const s = flat(deletes[0]);
    expect(s).toContain('type_id = :typeId');
    expect(s).toContain('"typeId":2');
    expect(s).toContain('locked = :locked');
    expect(s).toContain('"locked":true');
    expect(s).toContain('2026-12-23');
    expect(s).toContain('2026-12-25');
    expect(s).not.toContain('2026-12-22');
  });

  it('enable removes breakfasts and unlocked lunches', async () => {
    weekRow = { id: 3, enabled: false, meal: null };
    at('2026-12-23');
    await service.setEnabled(1, WEEK, true, '2026-12-23');
    const w = saves.find((s) => s.entity === MealPrepWeekEntity)!;
    expect(w.data).toMatchObject({ enabled: true, meal: null });
    const s = flat(deletes[0]);
    expect(s).toContain('type_id = 1');
    expect(s).toContain('type_id = 2 AND locked = false');
    expect(s).toContain('2026-12-23');
    expect(s).not.toContain('2026-12-22');
  });

  it('enable is a no-op on an already-on week with a dish', async () => {
    weekRow = { id: 3, enabled: true };
    stateRows = [{ weekStart: WEEK, enabled: true, meal: prepMeal() }];
    const r = await service.setEnabled(1, WEEK, true, TODAY);
    expect(saves).toHaveLength(0);
    expect(deletes).toHaveLength(0);
    expect(r.enabled).toBe(true);
    expect(r.meal?.id).toBe(7);
    expect(calls[0]).toBe('findOne:UserEntity:pessimistic_write');
  });

  it('enable is a no-op when no row exists', async () => {
    const r = await service.setEnabled(1, WEEK, true, TODAY);
    expect(saves).toHaveLength(0);
    expect(deletes).toHaveLength(0);
    expect(r).toEqual({ enabled: true, meal: null });
  });

  it('skips the delete when no weekday is >= today', async () => {
    at('2026-12-28');
    await service.setEnabled(1, WEEK, false, '2026-12-28');
    expect(deletes).toHaveLength(0);
    expect(saves.some((s) => s.entity === MealPrepWeekEntity)).toBe(true);
  });

  it.each([
    ['confirm', () => service.confirmMeal(1, WEEK, 7, TODAY)],
    ['setEnabled', () => service.setEnabled(1, WEEK, false, TODAY)],
  ])('%s locks the user row first', async (_n, run) => {
    await run();
    expect(calls[0]).toBe('findOne:UserEntity:pessimistic_write');
  });
});
