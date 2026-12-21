import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Between, DataSource, EntityManager } from 'typeorm';
import { PlanService } from './plan.service';
import { PlanEntity } from './entities/plan.entity';
import { DraftPlan } from './model/draft-plan.type';
import { MealEntity } from 'src/meal/entities/meal.entity';
import { TypeEntity } from 'src/type/entities/type.entity';
import { UserEntity } from 'src/user/entities/user.entity';
import { MealType } from 'src/type/entities/type.entity';
import { PreferenceService } from 'src/preference/preference.service';
import { EMPTY_EXCLUSIONS } from 'src/preference/preference.rules';
import { Cuisine } from 'src/preference/preference.constants';
import { MealPrepService } from 'src/meal-prep/meal-prep.service';

// ── helpers ──────────────────────────────────────────────
function makeMeal(overrides: Partial<MealEntity> = {}): MealEntity {
  return {
    id: 1,
    name: 'Test Meal',
    videoUrl: 'http://video.url',
    imageUrl: 'http://image.url',
    creator: undefined,
    types: [],
    ingredients: [],
    plans: [],
    ...overrides,
  } as MealEntity;
}

function makeType(overrides: Partial<TypeEntity> = {}): TypeEntity {
  return {
    id: 1,
    name: MealType.BREAKFAST,
    meals: [],
    plans: [],
    ...overrides,
  } as TypeEntity;
}

function makeUser(overrides: Partial<UserEntity> = {}): UserEntity {
  return {
    id: 1,
    username: 'testuser',
    password: 'hashed',
    googleId: null,
    email: 'test@test.com',
    resetPasswordToken: null,
    resetPasswordExpires: null,
    profile: null,
    logs: [],
    plans: [],
    roles: [],
    ...overrides,
  } as UserEntity;
}

// ── mock query builder ───────────────────────────────────
function createMockQueryBuilder(resultData: any[] = []) {
  const qb = {
    leftJoin: jest.fn().mockReturnThis(),
    leftJoinAndSelect: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    select: jest.fn().mockReturnThis(),
    addSelect: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    addOrderBy: jest.fn().mockReturnThis(),
    skip: jest.fn().mockReturnThis(),
    take: jest.fn().mockReturnThis(),
    getMany: jest.fn().mockResolvedValue(resultData),
    getManyAndCount: jest
      .fn()
      .mockResolvedValue([resultData, resultData.length]),
    delete: jest.fn().mockReturnThis(),
    from: jest.fn().mockReturnThis(),
    execute: jest.fn().mockResolvedValue({ affected: 1 }),
  };
  return qb;
}

// ── suite ────────────────────────────────────────────────
describe('PlanService', () => {
  let service: PlanService;
  let planRepo: Record<string, jest.Mock>;
  let mealRepo: Record<string, jest.Mock>;
  let typeRepo: Record<string, jest.Mock>;
  let userRepo: Record<string, jest.Mock>;
  let dataSource: Record<string, jest.Mock>;
  let cacheManager: Record<string, jest.Mock>;
  let preferenceService: Record<string, jest.Mock>;
  let mealPrepService: Record<string, jest.Mock>;

  beforeEach(async () => {
    planRepo = {
      findOne: jest.fn(),
      find: jest.fn(),
      create: jest.fn((dto) => dto),
      save: jest.fn((entity) => Promise.resolve({ id: 1, ...entity })),
      remove: jest.fn((entity) => Promise.resolve(entity)),
      createQueryBuilder: jest.fn(),
    };
    mealRepo = {
      findOne: jest.fn(),
      createQueryBuilder: jest.fn(),
    };
    typeRepo = {
      findOne: jest.fn(),
    };
    userRepo = {
      findOne: jest.fn(),
    };
    dataSource = {
      transaction: jest.fn(),
    };
    cacheManager = {
      get: jest.fn().mockResolvedValue(null),
      set: jest.fn().mockResolvedValue(undefined),
      del: jest.fn().mockResolvedValue(undefined),
    };

    preferenceService = {
      resolveExclusions: jest.fn().mockResolvedValue(EMPTY_EXCLUSIONS),
    };
    mealPrepService = {
      getStates: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PlanService,
        { provide: getRepositoryToken(PlanEntity), useValue: planRepo },
        { provide: getRepositoryToken(MealEntity), useValue: mealRepo },
        { provide: getRepositoryToken(TypeEntity), useValue: typeRepo },
        { provide: getRepositoryToken(UserEntity), useValue: userRepo },
        { provide: DataSource, useValue: dataSource },
        { provide: CACHE_MANAGER, useValue: cacheManager },
        { provide: PreferenceService, useValue: preferenceService },
        { provide: MealPrepService, useValue: mealPrepService },
      ],
    }).compile();

    service = module.get<PlanService>(PlanService);
  });

  // ─────────────────────────────────────────────────
  // generateWeeklyPreview
  // ─────────────────────────────────────────────────
  describe('generateWeeklyPreview', () => {
    it('should return 21 draft plans (7 days x 3 meal types)', async () => {
      const user = makeUser();
      userRepo.findOne.mockResolvedValue(user);

      const meals = [
        makeMeal({
          id: 1,
          name: 'Oatmeal',
          ingredients: [{ id: 1, name: 'Oats' }] as any,
        }),
        makeMeal({
          id: 2,
          name: 'Pancakes',
          ingredients: [{ id: 2, name: 'Flour' }] as any,
        }),
      ];
      const qb = createMockQueryBuilder(meals);
      mealRepo.createQueryBuilder.mockReturnValue(qb);

      const result = await service.generateWeeklyPreview(1, '2026-03-16');

      expect(result.userId).toBe(1);
      expect(result.total).toBe(21);
      expect(result.draftPlans).toHaveLength(21);
      // 7 unique dates
      const dates = [...new Set(result.draftPlans.map((p) => p.date))];
      expect(dates).toHaveLength(7);
      // each date has 3 type slots
      for (const date of dates) {
        const slots = result.draftPlans.filter((p) => p.date === date);
        expect(slots).toHaveLength(3);
        expect(slots.map((s) => s.typeId).sort()).toEqual([1, 2, 3]);
      }
    });

    it('returns days x 3 slots when days is given', async () => {
      userRepo.findOne.mockResolvedValue(makeUser());
      mealRepo.createQueryBuilder.mockReturnValue(
        createMockQueryBuilder([makeMeal({ id: 1 })]),
      );
      const result = await service.generateWeeklyPreview(1, '2026-12-17', 4);
      expect(result.draftPlans).toHaveLength(12);
      expect([...new Set(result.draftPlans.map((p) => p.date))]).toEqual([
        '2026-12-17',
        '2026-12-18',
        '2026-12-19',
        '2026-12-20',
      ]);
    });

    it('should throw BadRequestException if user not found', async () => {
      userRepo.findOne.mockResolvedValue(null);

      await expect(service.generateWeeklyPreview(999)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should return noMatch slots for every date when a type has no meals', async () => {
      userRepo.findOne.mockResolvedValue(makeUser());
      mealRepo.createQueryBuilder.mockReturnValue(createMockQueryBuilder([]));

      const result = await service.generateWeeklyPreview(1, '2026-03-16');

      expect(result.draftPlans).toHaveLength(21);
      expect(
        result.draftPlans.every((p) => p.noMatch === true && p.mealId === null),
      ).toBe(true);
    });

    it('returns noMatch slots for a fully filtered type and real meals for others', async () => {
      userRepo.findOne.mockResolvedValue(makeUser());
      preferenceService.resolveExclusions.mockResolvedValue({
        ...EMPTY_EXCLUSIONS,
        excludedIngredientIds: new Set<number>(),
        hiddenMealIds: new Set<number>([1]),
      });
      mealRepo.createQueryBuilder.mockImplementation(() => {
        const qb = createMockQueryBuilder([]);
        qb.where.mockImplementation(
          (_sql: string, params: { typeId: number }) => {
            qb.getMany.mockResolvedValue(
              params.typeId === 1
                ? [makeMeal({ id: 1 })]
                : [makeMeal({ id: 10 + params.typeId })],
            );
            return qb;
          },
        );
        return qb;
      });

      const result = await service.generateWeeklyPreview(1, '2026-03-16');

      const breakfast = result.draftPlans.filter((p) => p.typeId === 1);
      expect(breakfast).toHaveLength(7);
      expect(
        breakfast.every((p) => p.noMatch === true && p.mealId === null),
      ).toBe(true);
      const others = result.draftPlans.filter((p) => p.typeId !== 1);
      expect(others).toHaveLength(14);
      expect(
        others.every((p) => typeof p.mealId === 'number' && !p.noMatch),
      ).toBe(true);
      expect(preferenceService.resolveExclusions).toHaveBeenCalledTimes(1);
      expect(preferenceService.resolveExclusions).toHaveBeenCalledWith(1);
    });

    it('should mark isOwnMeal=true when meal has a creator', async () => {
      userRepo.findOne.mockResolvedValue(makeUser());

      const creator = makeUser({ id: 1 });
      const meals = [makeMeal({ id: 1, creator })];
      const qb = createMockQueryBuilder(meals);
      mealRepo.createQueryBuilder.mockReturnValue(qb);

      const result = await service.generateWeeklyPreview(1, '2026-03-16');
      expect(result.draftPlans.every((p) => p.isOwnMeal === true)).toBe(true);
    });

    it('should mark isOwnMeal=false when meal has no creator', async () => {
      userRepo.findOne.mockResolvedValue(makeUser());

      const meals = [makeMeal({ id: 1, creator: undefined })];
      const qb = createMockQueryBuilder(meals);
      mealRepo.createQueryBuilder.mockReturnValue(qb);

      const result = await service.generateWeeklyPreview(1, '2026-03-16');
      expect(result.draftPlans.every((p) => p.isOwnMeal === false)).toBe(true);
    });

    it('should generate consecutive dates starting from the given startDate', async () => {
      userRepo.findOne.mockResolvedValue(makeUser());
      const meals = [makeMeal()];
      mealRepo.createQueryBuilder.mockReturnValue(
        createMockQueryBuilder(meals),
      );

      const result = await service.generateWeeklyPreview(1, '2026-01-01');
      const dates = [...new Set(result.draftPlans.map((p) => p.date))].sort();
      expect(dates).toEqual([
        '2026-01-01',
        '2026-01-02',
        '2026-01-03',
        '2026-01-04',
        '2026-01-05',
        '2026-01-06',
        '2026-01-07',
      ]);
    });

    describe('meal prep', () => {
      const monday = '2026-12-21';
      const week = [
        '2026-12-21',
        '2026-12-22',
        '2026-12-23',
        '2026-12-24',
        '2026-12-25',
        '2026-12-26',
        '2026-12-27',
      ];
      const weekdays = week.slice(0, 5);
      const weekend = week.slice(5);
      const curry = makeMeal({
        id: 50,
        name: 'Curry',
        ingredients: [{ id: 7, name: 'Rice' }] as any,
        creator: makeUser({ id: 1 }),
      });

      /** One meal per type: id 10 + typeId, so every regular slot is predictable. */
      const regular = (date: string, typeId: number): DraftPlan => ({
        date,
        typeId,
        mealId: 10 + typeId,
        mealName: 'Test Meal',
        mealVideoUrl: 'http://video.url',
        mealImageUrl: 'http://image.url',
        mealIngredients: [],
        isOwnMeal: false,
      });
      const slot = (plans: DraftPlan[], date: string, typeId: number) =>
        plans.find((p) => p.date === date && p.typeId === typeId);
      const lockedLunch = (date: string) =>
        ({
          id: 100,
          date,
          locked: true,
          type: makeType({ id: 2, name: MealType.LUNCH }),
          meal: curry,
        }) as PlanEntity;

      beforeEach(() => {
        userRepo.findOne.mockResolvedValue(makeUser());
        mealRepo.createQueryBuilder.mockImplementation(() => {
          const qb = createMockQueryBuilder([]);
          qb.where.mockImplementation(
            (_sql: string, params: { typeId: number }) => {
              qb.getMany.mockResolvedValue([
                makeMeal({ id: 10 + params.typeId }),
              ]);
              return qb;
            },
          );
          return qb;
        });
        planRepo.find.mockResolvedValue([]);
      });

      it('admin on-week preview skips Mon–Fri breakfast', async () => {
        mealPrepService.getStates.mockResolvedValue(
          new Map([[monday, { enabled: true, meal: null }]]),
        );

        const { draftPlans } = await service.generateWeeklyPreview(
          1,
          monday,
          7,
          true,
        );

        expect(draftPlans).toHaveLength(21);
        for (const date of weekdays) {
          expect(slot(draftPlans, date, 1)).toEqual({
            date,
            typeId: 1,
            mealId: null,
            prep: 'skipped',
          });
          expect(slot(draftPlans, date, 3)).toEqual(regular(date, 3));
        }
        for (const date of weekend) {
          expect(slot(draftPlans, date, 1)).toEqual(regular(date, 1));
        }
        expect(mealPrepService.getStates).toHaveBeenCalledWith(1, [monday]);
      });

      it('admin preview returns locked lunches as locked slots', async () => {
        mealPrepService.getStates.mockResolvedValue(
          new Map([
            [
              monday,
              {
                enabled: true,
                meal: {
                  id: 50,
                  name: 'Curry',
                  imageUrl: '',
                  videoUrl: '',
                  cuisine: null,
                },
              },
            ],
          ]),
        );
        // Wednesday's lunch was changed by hand: no locked row
        planRepo.find.mockResolvedValue(
          weekdays.filter((d) => d !== '2026-12-23').map(lockedLunch),
        );

        const { draftPlans } = await service.generateWeeklyPreview(
          1,
          monday,
          7,
          true,
        );

        for (const date of weekdays.filter((d) => d !== '2026-12-23')) {
          expect(slot(draftPlans, date, 2)).toEqual({
            date,
            typeId: 2,
            mealId: 50,
            mealName: 'Curry',
            mealVideoUrl: 'http://video.url',
            mealImageUrl: 'http://image.url',
            mealIngredients: [{ id: 7, name: 'Rice' }],
            isOwnMeal: true,
            prep: 'locked',
          });
        }
        expect(slot(draftPlans, '2026-12-23', 2)).toEqual(
          regular('2026-12-23', 2),
        );
        expect(slot(draftPlans, '2026-12-26', 2)).toEqual(
          regular('2026-12-26', 2),
        );
        expect(planRepo.find).toHaveBeenCalledWith({
          where: {
            user: { id: 1 },
            locked: true,
            date: Between(monday, '2026-12-27'),
          },
          relations: { type: true, meal: { ingredients: true, creator: true } },
        });
      });

      it('admin preview returns pending lunches before a dish is chosen', async () => {
        mealPrepService.getStates.mockResolvedValue(
          new Map([[monday, { enabled: true, meal: null }]]),
        );

        const { draftPlans } = await service.generateWeeklyPreview(
          1,
          monday,
          7,
          true,
        );

        for (const date of weekdays) {
          expect(slot(draftPlans, date, 2)).toEqual({
            date,
            typeId: 2,
            mealId: null,
            prep: 'pending',
          });
        }
        for (const date of weekend) {
          expect(slot(draftPlans, date, 2)).toEqual(regular(date, 2));
        }
      });

      it('admin off-week preview is the regular preview', async () => {
        mealPrepService.getStates.mockResolvedValue(
          new Map([[monday, { enabled: false, meal: null }]]),
        );

        const { draftPlans } = await service.generateWeeklyPreview(
          1,
          monday,
          7,
          true,
        );

        expect(draftPlans).toEqual(
          week.flatMap((date) => [1, 2, 3].map((t) => regular(date, t))),
        );
        expect(planRepo.find).not.toHaveBeenCalled();
      });

      it('Sunday in range is unaffected', async () => {
        mealPrepService.getStates.mockResolvedValue(
          new Map([[monday, { enabled: true, meal: null }]]),
        );

        const { draftPlans } = await service.generateWeeklyPreview(
          1,
          '2026-12-20',
          8,
          true,
        );

        expect(draftPlans).toHaveLength(24);
        expect(draftPlans.filter((p) => p.date === '2026-12-20')).toEqual(
          [1, 2, 3].map((t) => regular('2026-12-20', t)),
        );
        for (const date of weekdays) {
          expect(slot(draftPlans, date, 1)?.prep).toBe('skipped');
          expect(slot(draftPlans, date, 2)?.prep).toBe('pending');
        }
        expect(mealPrepService.getStates).toHaveBeenCalledWith(1, [monday]);
      });

      it('non-admin preview ignores meal_prep_weeks rows', async () => {
        mealPrepService.getStates.mockResolvedValue(
          new Map([[monday, { enabled: true, meal: null }]]),
        );
        planRepo.find.mockResolvedValue(weekdays.map(lockedLunch));

        const { draftPlans } = await service.generateWeeklyPreview(1, monday);

        expect(draftPlans).toEqual(
          week.flatMap((date) => [1, 2, 3].map((t) => regular(date, t))),
        );
        expect(mealPrepService.getStates).not.toHaveBeenCalled();
        expect(planRepo.find).not.toHaveBeenCalled();
      });
    });
  });

  // ─────────────────────────────────────────────────
  // getRandomReplacementMeal
  // ─────────────────────────────────────────────────
  describe('getRandomReplacementMeal', () => {
    it('should return a meal for the given typeId', async () => {
      const meals = [
        makeMeal({
          id: 5,
          name: 'Salad',
          ingredients: [{ id: 3, name: 'Lettuce' }] as any,
        }),
      ];
      mealRepo.createQueryBuilder.mockReturnValue(
        createMockQueryBuilder(meals),
      );

      const result = await service.getRandomReplacementMeal(2);

      expect(result.typeId).toBe(2);
      expect(result.mealId).toBe(5);
      expect(result.mealName).toBe('Salad');
    });

    it('should exclude the specified meal in memory', async () => {
      const meals = [makeMeal({ id: 5 }), makeMeal({ id: 10, name: 'Other' })];
      mealRepo.createQueryBuilder.mockReturnValue(
        createMockQueryBuilder(meals),
      );

      const result = await service.getRandomReplacementMeal(1, 5);

      // meal id 5 should be excluded, only id 10 remains
      expect(result.mealId).toBe(10);
    });

    it('should filter by userId when provided', async () => {
      const meals = [makeMeal({ id: 10 })];
      const qb = createMockQueryBuilder(meals);
      mealRepo.createQueryBuilder.mockReturnValue(qb);

      await service.getRandomReplacementMeal(1, undefined, 42);

      expect(qb.andWhere).toHaveBeenCalledWith(
        '(meal.creator_id IS NULL OR meal.creator_id = :userId)',
        { userId: 42 },
      );
    });

    it('returns noMatch instead of throwing when nothing is eligible', async () => {
      mealRepo.createQueryBuilder.mockReturnValue(createMockQueryBuilder([]));

      const result = await service.getRandomReplacementMeal(1, undefined, 1);

      expect(result).toEqual({ typeId: 1, mealId: null, noMatch: true });
    });

    it('throws the pre-existing error when the only eligible meal is the excluded one', async () => {
      mealRepo.createQueryBuilder.mockReturnValue(
        createMockQueryBuilder([makeMeal({ id: 5 })]),
      );

      await expect(service.getRandomReplacementMeal(1, 5, 1)).rejects.toThrow(
        new BadRequestException('No other meals available for type 1'),
      );
    });

    it('returns noMatch when the excluded meal is no longer eligible and nothing else fits', async () => {
      preferenceService.resolveExclusions.mockResolvedValue({
        ...EMPTY_EXCLUSIONS,
        excludedIngredientIds: new Set<number>(),
        hiddenMealIds: new Set<number>([5]),
      });
      mealRepo.createQueryBuilder.mockReturnValue(
        createMockQueryBuilder([makeMeal({ id: 5 })]),
      );

      const result = await service.getRandomReplacementMeal(1, 5, 1);

      expect(result).toEqual({ typeId: 1, mealId: null, noMatch: true });
    });

    it('does not suggest hidden meals', async () => {
      preferenceService.resolveExclusions.mockResolvedValue({
        ...EMPTY_EXCLUSIONS,
        excludedIngredientIds: new Set<number>(),
        hiddenMealIds: new Set<number>([5]),
      });
      mealRepo.createQueryBuilder.mockReturnValue(
        createMockQueryBuilder([makeMeal({ id: 5 }), makeMeal({ id: 6 })]),
      );

      const result = await service.getRandomReplacementMeal(1, undefined, 1);

      expect(result.mealId).toBe(6);
    });

    it('should not have a date field in the result', async () => {
      const meals = [makeMeal({ id: 1 })];
      mealRepo.createQueryBuilder.mockReturnValue(
        createMockQueryBuilder(meals),
      );

      const result = await service.getRandomReplacementMeal(1);

      expect(result).not.toHaveProperty('date');
      expect(result).toHaveProperty('typeId');
      expect(result).toHaveProperty('mealId');
    });
  });

  // ─────────────────────────────────────────────────
  // getEligibleMealsByType
  // ─────────────────────────────────────────────────
  describe('getEligibleMealsByType', () => {
    it('filters hidden meals and excluded ingredients from the cached pool', async () => {
      const pool = [
        makeMeal({ id: 1 }),
        makeMeal({ id: 2, ingredients: [{ id: 7, name: 'Pork' }] as any }),
        makeMeal({ id: 3, ingredients: [{ id: 8, name: 'Rice' }] as any }),
      ];
      cacheManager.get.mockResolvedValue(pool);

      const result = await service.getEligibleMealsByType(1, 1, {
        ...EMPTY_EXCLUSIONS,
        excludedIngredientIds: new Set([7]),
        hiddenMealIds: new Set([1]),
      });

      expect(result.map((m) => m.id)).toEqual([3]);
      expect(cacheManager.get).toHaveBeenCalledWith('meals:byType:1:user:1');
      expect(preferenceService.resolveExclusions).not.toHaveBeenCalled();
    });

    it('resolves exclusions itself when none are passed', async () => {
      cacheManager.get.mockResolvedValue([
        makeMeal({ id: 1 }),
        makeMeal({ id: 2 }),
      ]);
      preferenceService.resolveExclusions.mockResolvedValue({
        ...EMPTY_EXCLUSIONS,
        excludedIngredientIds: new Set<number>(),
        hiddenMealIds: new Set([2]),
      });

      const result = await service.getEligibleMealsByType(1, 9);

      expect(preferenceService.resolveExclusions).toHaveBeenCalledWith(9);
      expect(result.map((m) => m.id)).toEqual([1]);
    });
  });

  // ─────────────────────────────────────────────────
  // upsertSlot
  // ─────────────────────────────────────────────────
  describe('upsertSlot', () => {
    const breakfast = makeType({ id: 1, name: MealType.BREAKFAST });
    const dto = { date: '2026-03-16', typeId: 1, mealId: 5 };

    beforeEach(() => {
      typeRepo.findOne.mockResolvedValue(breakfast);
    });

    it('updates the existing row for (user,date,type)', async () => {
      const meal = makeMeal({
        id: 5,
        name: 'Toast',
        types: [breakfast],
        ingredients: [{ id: 2, name: 'Bread' }] as any,
      });
      mealRepo.findOne.mockResolvedValue(meal);
      const existing = { id: 77, date: dto.date, meal: makeMeal({ id: 4 }) };
      planRepo.findOne.mockResolvedValue(existing);

      const result = await service.upsertSlot(1, dto);

      expect(planRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({ id: 77, meal }),
      );
      expect(planRepo.create).not.toHaveBeenCalled();
      expect(result).toEqual(
        expect.objectContaining({
          date: dto.date,
          typeId: 1,
          mealId: 5,
          mealName: 'Toast',
          mealIngredients: [{ id: 2, name: 'Bread' }],
          isOwnMeal: false,
        }),
      );
    });

    it('creates a row when absent', async () => {
      const meal = makeMeal({ id: 5, types: [breakfast] });
      mealRepo.findOne.mockResolvedValue(meal);
      planRepo.findOne.mockResolvedValue(null);

      await service.upsertSlot(1, dto);

      expect(planRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          date: dto.date,
          type: breakfast,
          meal,
          user: { id: 1 },
        }),
      );
      expect(planRepo.save).toHaveBeenCalledTimes(1);
    });

    it('upsertSlot unlocks the slot it writes', async () => {
      const meal = makeMeal({ id: 5, types: [breakfast] });
      mealRepo.findOne.mockResolvedValue(meal);

      planRepo.findOne.mockResolvedValueOnce({
        id: 77,
        date: dto.date,
        locked: true,
        meal: makeMeal({ id: 4 }),
      });
      await service.upsertSlot(1, dto);
      expect(planRepo.save).toHaveBeenLastCalledWith(
        expect.objectContaining({ id: 77, meal, locked: false }),
      );

      planRepo.findOne.mockResolvedValueOnce(null);
      await service.upsertSlot(1, dto);
      expect(planRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ date: dto.date, meal, locked: false }),
      );
    });

    it("404s for another user's private meal", async () => {
      mealRepo.findOne.mockResolvedValue(
        makeMeal({ id: 5, types: [breakfast], creator: makeUser({ id: 2 }) }),
      );

      await expect(service.upsertSlot(1, dto)).rejects.toThrow(
        NotFoundException,
      );
      expect(planRepo.save).not.toHaveBeenCalled();
    });

    it('404s when the meal does not exist', async () => {
      mealRepo.findOne.mockResolvedValue(null);

      await expect(service.upsertSlot(1, dto)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('400s when the meal is not allowed for the type', async () => {
      mealRepo.findOne.mockResolvedValue(
        makeMeal({
          id: 5,
          name: 'Steak',
          types: [makeType({ id: 3, name: MealType.DINNER })],
        }),
      );

      await expect(service.upsertSlot(1, dto)).rejects.toThrow(
        `Meal "Steak" not allowed for type "${MealType.BREAKFAST}"`,
      );
      expect(planRepo.save).not.toHaveBeenCalled();
    });
  });

  // ─────────────────────────────────────────────────
  // create (single plan)
  // ─────────────────────────────────────────────────
  describe('create', () => {
    const breakfast = makeType({ id: 1, name: MealType.BREAKFAST });
    const meal = makeMeal({ id: 1, types: [breakfast] });
    const user = makeUser({ id: 1 });

    it('should create a plan when all validations pass', async () => {
      typeRepo.findOne.mockResolvedValue(breakfast);
      mealRepo.findOne.mockResolvedValue(meal);
      userRepo.findOne.mockResolvedValue(user);
      planRepo.findOne.mockResolvedValue(null); // no existing plan

      await service.create({
        date: '2026-03-16',
        typeId: 1,
        mealId: 1,
        userId: 1,
      });

      expect(planRepo.create).toHaveBeenCalled();
      expect(planRepo.save).toHaveBeenCalled();
    });

    it('should throw NotFoundException when type does not exist', async () => {
      typeRepo.findOne.mockResolvedValue(null);

      await expect(
        service.create({ date: '2026-03-16', typeId: 999, mealId: 1 }),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw NotFoundException when meal does not exist', async () => {
      typeRepo.findOne.mockResolvedValue(breakfast);
      mealRepo.findOne.mockResolvedValue(null);

      await expect(
        service.create({ date: '2026-03-16', typeId: 1, mealId: 999 }),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw NotFoundException when user does not exist', async () => {
      typeRepo.findOne.mockResolvedValue(breakfast);
      mealRepo.findOne.mockResolvedValue(meal);
      userRepo.findOne.mockResolvedValue(null);

      await expect(
        service.create({
          date: '2026-03-16',
          typeId: 1,
          mealId: 1,
          userId: 999,
        }),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw BadRequestException when meal type restriction fails', async () => {
      const dinner = makeType({ id: 3, name: MealType.DINNER });
      const breakfastOnlyMeal = makeMeal({ id: 1, types: [breakfast] });

      typeRepo.findOne.mockResolvedValue(dinner); // trying to assign as dinner
      mealRepo.findOne.mockResolvedValue(breakfastOnlyMeal); // but meal is breakfast-only
      userRepo.findOne.mockResolvedValue(user);

      await expect(
        service.create({ date: '2026-03-16', typeId: 3, mealId: 1, userId: 1 }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw ConflictException when plan already exists for that slot', async () => {
      typeRepo.findOne.mockResolvedValue(breakfast);
      mealRepo.findOne.mockResolvedValue(meal);
      userRepo.findOne.mockResolvedValue(user);
      planRepo.findOne.mockResolvedValue({ id: 99 }); // existing plan

      await expect(
        service.create({ date: '2026-03-16', typeId: 1, mealId: 1, userId: 1 }),
      ).rejects.toThrow(ConflictException);
    });
  });

  // ─────────────────────────────────────────────────
  // commitWeeklyPlans
  // ─────────────────────────────────────────────────
  describe('commitWeeklyPlans', () => {
    it('should throw BadRequestException when plans array is empty', async () => {
      await expect(service.commitWeeklyPlans(1, { plans: [] })).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should execute within a transaction', async () => {
      const breakfast = makeType({ id: 1, name: MealType.BREAKFAST });
      const meal = makeMeal({ id: 1, types: [breakfast] });
      const user = makeUser({ id: 1 });

      const mockManager = {
        findOne: jest.fn().mockResolvedValue(user),
        find: jest
          .fn()
          .mockResolvedValueOnce([breakfast]) // types
          .mockResolvedValueOnce([meal]), // meals
        createQueryBuilder: jest.fn(),
        create: jest.fn((_, data) => data),
        save: jest.fn().mockResolvedValue([]),
      };
      const savedQb = createMockQueryBuilder([]);
      mockManager.createQueryBuilder
        .mockReturnValueOnce({
          delete: jest.fn().mockReturnThis(),
          from: jest.fn().mockReturnThis(),
          where: jest.fn().mockReturnThis(),
          andWhere: jest.fn().mockReturnThis(),
          execute: jest.fn().mockResolvedValue({ affected: 0 }),
        })
        .mockReturnValueOnce(savedQb);

      dataSource.transaction.mockImplementation(async (cb) => cb(mockManager));

      const result = await service.commitWeeklyPlans(1, {
        plans: [{ date: '2026-03-16', typeId: 1, mealId: 1 }],
      });

      expect(dataSource.transaction).toHaveBeenCalledTimes(1);
      expect(mockManager.save).toHaveBeenCalled();
    });

    it('should throw BadRequestException for invalid typeId or mealId', async () => {
      const mockManager = {
        findOne: jest.fn().mockResolvedValue(makeUser()),
        find: jest
          .fn()
          .mockResolvedValueOnce([]) // no matching types
          .mockResolvedValueOnce([]), // no matching meals
        createQueryBuilder: jest.fn().mockReturnValue({
          delete: jest.fn().mockReturnThis(),
          from: jest.fn().mockReturnThis(),
          where: jest.fn().mockReturnThis(),
          andWhere: jest.fn().mockReturnThis(),
          execute: jest.fn().mockResolvedValue({ affected: 0 }),
        }),
        create: jest.fn((_, data) => data),
        save: jest.fn(),
      };

      dataSource.transaction.mockImplementation(async (cb) => cb(mockManager));

      await expect(
        service.commitWeeklyPlans(1, {
          plans: [{ date: '2026-03-16', typeId: 999, mealId: 999 }],
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException for meal-type restriction violation', async () => {
      const breakfast = makeType({ id: 1, name: MealType.BREAKFAST });
      const dinner = makeType({ id: 3, name: MealType.DINNER });
      const breakfastOnlyMeal = makeMeal({ id: 1, types: [breakfast] });

      const mockManager = {
        findOne: jest.fn().mockResolvedValue(makeUser()),
        find: jest
          .fn()
          .mockResolvedValueOnce([dinner]) // requested type = dinner
          .mockResolvedValueOnce([breakfastOnlyMeal]), // but meal only supports breakfast
        createQueryBuilder: jest.fn().mockReturnValue({
          delete: jest.fn().mockReturnThis(),
          from: jest.fn().mockReturnThis(),
          where: jest.fn().mockReturnThis(),
          andWhere: jest.fn().mockReturnThis(),
          execute: jest.fn().mockResolvedValue({ affected: 0 }),
        }),
        create: jest.fn((_, data) => data),
        save: jest.fn(),
      };

      dataSource.transaction.mockImplementation(async (cb) => cb(mockManager));

      await expect(
        service.commitWeeklyPlans(1, {
          plans: [{ date: '2026-03-16', typeId: 3, mealId: 1 }],
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should delete old plans in the date range before inserting', async () => {
      const breakfast = makeType({ id: 1, name: MealType.BREAKFAST });
      const meal = makeMeal({ id: 1, types: [breakfast] });

      const deleteQb = {
        delete: jest.fn().mockReturnThis(),
        from: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        execute: jest.fn().mockResolvedValue({ affected: 3 }),
      };
      const selectQb = createMockQueryBuilder([]);

      const mockManager = {
        findOne: jest.fn().mockResolvedValue(makeUser()),
        find: jest
          .fn()
          .mockResolvedValueOnce([breakfast])
          .mockResolvedValueOnce([meal]),
        createQueryBuilder: jest
          .fn()
          .mockReturnValueOnce(deleteQb)
          .mockReturnValueOnce(selectQb),
        create: jest.fn((_, data) => data),
        save: jest.fn().mockResolvedValue([]),
      };

      dataSource.transaction.mockImplementation(async (cb) => cb(mockManager));

      await service.commitWeeklyPlans(1, {
        plans: [{ date: '2026-03-16', typeId: 1, mealId: 1 }],
      });

      expect(deleteQb.delete).toHaveBeenCalled();
      expect(deleteQb.execute).toHaveBeenCalled();
    });

    it('clears the explicit startDate..endDate range, not just the dates sent', async () => {
      const breakfast = makeType({ id: 1, name: MealType.BREAKFAST });
      const meal = makeMeal({ id: 1, types: [breakfast] });
      const deleteQb = {
        delete: jest.fn().mockReturnThis(),
        from: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        execute: jest.fn().mockResolvedValue({ affected: 9 }),
      };
      const mockManager = {
        findOne: jest.fn().mockResolvedValue(makeUser()),
        find: jest
          .fn()
          .mockResolvedValueOnce([breakfast])
          .mockResolvedValueOnce([meal]),
        createQueryBuilder: jest
          .fn()
          .mockReturnValueOnce(deleteQb)
          .mockReturnValueOnce(createMockQueryBuilder([])),
        create: jest.fn((_, data) => data),
        save: jest.fn().mockResolvedValue([]),
      };
      dataSource.transaction.mockImplementation(async (cb) => cb(mockManager));

      await service.commitWeeklyPlans(1, {
        startDate: '2026-03-16',
        endDate: '2026-03-22',
        plans: [{ date: '2026-03-16', typeId: 1, mealId: 1 }],
      });

      expect(deleteQb.andWhere).toHaveBeenCalledWith(
        'date BETWEEN :start AND :end',
        { start: '2026-03-16', end: '2026-03-22' },
      );
    });

    describe('meal prep lock', () => {
      const breakfast = makeType({ id: 1, name: MealType.BREAKFAST });
      const lunch = makeType({ id: 2, name: MealType.LUNCH });
      const dinner = makeType({ id: 3, name: MealType.DINNER });
      const monday = '2026-12-21';
      const saturday = '2026-12-26';

      /** find() answers by entity: locked plans, types, meals */
      const setup = (opts: {
        locked?: Partial<PlanEntity>[];
        types: TypeEntity[];
        meals: MealEntity[];
      }) => {
        const deleteQb = {
          delete: jest.fn().mockReturnThis(),
          from: jest.fn().mockReturnThis(),
          where: jest.fn().mockReturnThis(),
          andWhere: jest.fn().mockReturnThis(),
          execute: jest.fn().mockResolvedValue({ affected: 0 }),
        };
        const manager = {
          findOne: jest.fn().mockResolvedValue(makeUser()),
          find: jest.fn(async (entity: unknown) => {
            if (entity === PlanEntity) return opts.locked ?? [];
            if (entity === TypeEntity) return opts.types;
            return opts.meals;
          }),
          createQueryBuilder: jest
            .fn()
            .mockReturnValueOnce(deleteQb)
            .mockReturnValueOnce(createMockQueryBuilder([])),
          create: jest.fn((_, data) => data),
          save: jest.fn().mockResolvedValue([]),
          delete: jest.fn().mockResolvedValue({ affected: 1 }),
        };
        dataSource.transaction.mockImplementation(async (cb) => cb(manager));
        return { manager, deleteQb };
      };

      const lockedLunch = (meal: MealEntity) =>
        ({
          id: 50,
          date: monday,
          locked: true,
          type: lunch,
          meal,
        }) as Partial<PlanEntity>;

      const created = (manager: { create: jest.Mock }) =>
        manager.create.mock.calls.map(([, data]) => ({
          date: data.date,
          typeId: data.type.id,
          mealId: data.meal.id,
        }));

      it('commit keeps a locked lunch the payload sends unchanged', async () => {
        const prep = makeMeal({ id: 9, types: [lunch] });
        const steak = makeMeal({ id: 4, types: [dinner] });
        const { manager } = setup({
          locked: [lockedLunch(prep)],
          types: [dinner],
          meals: [steak],
        });

        await service.commitWeeklyPlans(
          1,
          {
            plans: [
              { date: monday, typeId: 2, mealId: 9 },
              { date: monday, typeId: 3, mealId: 4 },
            ],
          },
          true,
        );

        expect(manager.delete).not.toHaveBeenCalled();
        expect(created(manager)).toEqual([
          { date: monday, typeId: 3, mealId: 4 },
        ]);
      });

      it('commit unlocks a locked lunch the payload changes', async () => {
        const prep = makeMeal({ id: 9, types: [lunch] });
        const salad = makeMeal({ id: 10, types: [lunch] });
        const { manager } = setup({
          locked: [lockedLunch(prep)],
          types: [lunch],
          meals: [salad],
        });

        await service.commitWeeklyPlans(
          1,
          { plans: [{ date: monday, typeId: 2, mealId: 10 }] },
          true,
        );

        expect(manager.delete).toHaveBeenCalledWith(PlanEntity, [50]);
        expect(manager.create).toHaveBeenCalledWith(
          PlanEntity,
          expect.objectContaining({
            date: monday,
            type: lunch,
            meal: salad,
            locked: false,
          }),
        );
        expect(manager.save).toHaveBeenCalledWith([
          expect.objectContaining({ meal: salad, locked: false }),
        ]);
      });

      it('commit keeps a locked lunch the payload omits', async () => {
        const steak = makeMeal({ id: 4, types: [dinner] });
        const { manager, deleteQb } = setup({
          locked: [lockedLunch(makeMeal({ id: 9, types: [lunch] }))],
          types: [dinner],
          meals: [steak],
        });

        await service.commitWeeklyPlans(
          1,
          { plans: [{ date: monday, typeId: 3, mealId: 4 }] },
          true,
        );

        expect(deleteQb.andWhere).toHaveBeenCalledWith('locked = false');
        expect(manager.delete).not.toHaveBeenCalled();
      });

      it('commit does not type-check an unchanged locked prep dish', async () => {
        // a prep dish need not be tagged lunch
        const prep = makeMeal({ id: 9, name: 'Chili', types: [dinner] });
        const { manager } = setup({
          locked: [lockedLunch(prep)],
          types: [],
          meals: [],
        });

        await expect(
          service.commitWeeklyPlans(
            1,
            { plans: [{ date: monday, typeId: 2, mealId: 9 }] },
            true,
          ),
        ).resolves.toEqual(expect.objectContaining({ count: 0 }));
        expect(manager.delete).not.toHaveBeenCalled();
      });

      it('admin commit drops Mon–Fri breakfasts of an on week', async () => {
        const toast = makeMeal({ id: 1, types: [breakfast] });
        const salad = makeMeal({ id: 10, types: [lunch] });
        const { manager } = setup({
          types: [breakfast, lunch],
          meals: [toast, salad],
        });
        mealPrepService.getStates.mockResolvedValue(
          new Map([[monday, { enabled: true, meal: null }]]),
        );

        await service.commitWeeklyPlans(
          1,
          {
            plans: [
              { date: monday, typeId: 1, mealId: 1 },
              { date: monday, typeId: 2, mealId: 10 },
              { date: saturday, typeId: 1, mealId: 1 },
            ],
          },
          true,
        );

        expect(mealPrepService.getStates).toHaveBeenCalledWith(
          1,
          [monday],
          manager,
        );
        expect(created(manager)).toEqual([
          { date: monday, typeId: 2, mealId: 10 },
          { date: saturday, typeId: 1, mealId: 1 },
        ]);
      });

      it('admin commit keeps breakfasts of an off week', async () => {
        const toast = makeMeal({ id: 1, types: [breakfast] });
        const { manager } = setup({ types: [breakfast], meals: [toast] });
        mealPrepService.getStates.mockResolvedValue(
          new Map([[monday, { enabled: false, meal: null }]]),
        );

        await service.commitWeeklyPlans(
          1,
          { plans: [{ date: monday, typeId: 1, mealId: 1 }] },
          true,
        );

        expect(created(manager)).toEqual([
          { date: monday, typeId: 1, mealId: 1 },
        ]);
      });

      it('non-admin commit keeps breakfasts', async () => {
        const toast = makeMeal({ id: 1, types: [breakfast] });
        const { manager } = setup({ types: [breakfast], meals: [toast] });

        await service.commitWeeklyPlans(1, {
          plans: [{ date: monday, typeId: 1, mealId: 1 }],
        });

        expect(mealPrepService.getStates).not.toHaveBeenCalled();
        expect(created(manager)).toEqual([
          { date: monday, typeId: 1, mealId: 1 },
        ]);
      });

      it('non-admin commit does not look up locked plans', async () => {
        const toast = makeMeal({ id: 1, types: [breakfast] });
        const { manager } = setup({ types: [breakfast], meals: [toast] });

        await service.commitWeeklyPlans(1, {
          plans: [{ date: monday, typeId: 1, mealId: 1 }],
        });

        expect(manager.find).not.toHaveBeenCalledWith(
          PlanEntity,
          expect.anything(),
        );
        expect(manager.delete).not.toHaveBeenCalled();
      });
    });
  });

  // ─────────────────────────────────────────────────
  // remove
  // ─────────────────────────────────────────────────
  describe('remove', () => {
    it('should remove an existing plan', async () => {
      const plan = { id: 1 } as PlanEntity;
      planRepo.findOne.mockResolvedValue(plan);

      await service.remove(1);

      expect(planRepo.remove).toHaveBeenCalledWith(plan);
    });

    it('should throw NotFoundException when plan does not exist', async () => {
      planRepo.findOne.mockResolvedValue(null);

      await expect(service.remove(999)).rejects.toThrow(NotFoundException);
    });
  });

  // ─────────────────────────────────────────────────
  // findByUser
  // ─────────────────────────────────────────────────
  describe('findByUser', () => {
    it('should return paginated results when page and limit are provided', async () => {
      const plans = [{ id: 1, meal: { creator: null } }] as any[];
      const qb = createMockQueryBuilder(plans);
      planRepo.createQueryBuilder.mockReturnValue(qb);

      const result = await service.findByUser(
        1,
        undefined,
        undefined,
        'DESC',
        1,
        10,
      );

      expect(qb.skip).toHaveBeenCalledWith(0);
      expect(qb.take).toHaveBeenCalledWith(10);
      expect(result).toHaveProperty('data');
      expect(result).toHaveProperty('total');
      expect(result).toHaveProperty('page', 1);
      expect(result).toHaveProperty('limit', 10);
    });

    it('should apply date range filters', async () => {
      const qb = createMockQueryBuilder([]);
      planRepo.createQueryBuilder.mockReturnValue(qb);

      await service.findByUser(1, '2026-01-01', '2026-01-31');

      expect(qb.andWhere).toHaveBeenCalledWith('plan.date >= :from', {
        from: '2026-01-01',
      });
      expect(qb.andWhere).toHaveBeenCalledWith('plan.date <= :to', {
        to: '2026-01-31',
      });
    });

    it('should apply meal name filter', async () => {
      const qb = createMockQueryBuilder([]);
      planRepo.createQueryBuilder.mockReturnValue(qb);

      await service.findByUser(
        1,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        'chicken',
      );

      expect(qb.andWhere).toHaveBeenCalledWith('meal.name LIKE :mealName', {
        mealName: '%chicken%',
      });
    });
  });

  // ─────────────────────────────────────────────────
  // replaceConflictingSavedPlans
  // ─────────────────────────────────────────────────
  describe('replaceConflictingSavedPlans', () => {
    const pork = { id: 7, name: 'Pork' };
    const exclusions = {
      ...EMPTY_EXCLUSIONS,
      excludedIngredientIds: new Set([7]),
      hiddenMealIds: new Set<number>(),
    };
    const tomorrow = '2999-01-01';
    let manager: {
      getRepository: jest.Mock;
      save: jest.Mock;
      remove: jest.Mock;
    };
    let txPlanRepo: { find: jest.Mock };

    const makePlan = (
      id: number,
      date: string,
      typeId: number,
      meal: MealEntity,
    ) => ({ id, date, type: makeType({ id: typeId }), meal }) as any;

    const withPool = (typeId: number, pool: MealEntity[]) =>
      jest
        .spyOn(service, 'getEligibleMealsByType')
        .mockImplementation(async (t) => (t === typeId ? pool : []));

    beforeEach(() => {
      txPlanRepo = { find: jest.fn() };
      manager = {
        getRepository: jest.fn().mockReturnValue(txPlanRepo),
        save: jest.fn((e) => Promise.resolve(e)),
        remove: jest.fn((e) => Promise.resolve(e)),
      };
    });

    it('replaces a conflicting future plan and reports it', async () => {
      txPlanRepo.find.mockResolvedValue([
        makePlan(
          10,
          tomorrow,
          2,
          makeMeal({ id: 3, ingredients: [pork] as any }),
        ),
      ]);
      withPool(2, [makeMeal({ id: 5, name: 'Salad' })]);

      const result = await service.replaceConflictingSavedPlans(
        1,
        exclusions,
        manager as any,
      );

      expect(manager.save).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 10,
          meal: expect.objectContaining({ id: 5 }),
        }),
      );
      expect(result.replacedPlans).toBe(1);
      expect(result.removedPlans).toBe(0);
      expect(result.replacements).toEqual([
        {
          planId: 10,
          date: tomorrow,
          typeId: 2,
          previousMealId: 3,
          newMeal: expect.objectContaining({
            date: tomorrow,
            typeId: 2,
            mealId: 5,
            mealName: 'Salad',
          }),
        },
      ]);
    });

    it('replaces a future plan whose meal is in a newly Never cuisine', async () => {
      txPlanRepo.find.mockResolvedValue([
        makePlan(
          10,
          tomorrow,
          3,
          makeMeal({ id: 9, name: 'Curry', cuisine: Cuisine.INDIAN }),
        ),
      ]);
      withPool(3, [
        makeMeal({ id: 8, name: 'Stir Fry', cuisine: Cuisine.CHINESE }),
      ]);

      const result = await service.replaceConflictingSavedPlans(
        1,
        { ...EMPTY_EXCLUSIONS, neverCuisines: new Set([Cuisine.INDIAN]) },
        manager as unknown as EntityManager,
      );

      expect(result.replacedPlans).toBe(1);
      expect(result.replacements).toHaveLength(1);
      expect(result.replacements[0]).toMatchObject({
        planId: 10,
        previousMealId: 9,
        newMeal: { mealId: 8 },
      });
    });

    it('resync skips locked plans', async () => {
      txPlanRepo.find.mockResolvedValue([]);

      await service.replaceConflictingSavedPlans(1, exclusions, manager as any);

      expect(txPlanRepo.find.mock.calls[0][0].where.locked).toBe(false);
    });

    it('ignores past plans', async () => {
      txPlanRepo.find.mockResolvedValue([]);

      const result = await service.replaceConflictingSavedPlans(
        1,
        exclusions,
        manager as any,
      );

      const where = txPlanRepo.find.mock.calls[0][0].where;
      expect(where.user).toEqual({ id: 1 });
      expect(where.date._type).toBe('moreThanOrEqual');
      expect(where.date._value).toBe(require('dayjs')().format('YYYY-MM-DD'));
      expect(manager.save).not.toHaveBeenCalled();
      expect(manager.remove).not.toHaveBeenCalled();
      expect(result).toEqual({
        replacedPlans: 0,
        removedPlans: 0,
        replacements: [],
      });
    });

    it("uses the client's local date as the cutoff when it is within a day", async () => {
      jest.useFakeTimers().setSystemTime(new Date('2026-12-13T02:00:00'));
      try {
        txPlanRepo.find.mockResolvedValue([]);

        await service.replaceConflictingSavedPlans(
          1,
          exclusions,
          manager as any,
          '2026-12-12',
        );
        await service.replaceConflictingSavedPlans(
          1,
          exclusions,
          manager as any,
          '2026-12-10',
        );

        const calls = txPlanRepo.find.mock.calls as [
          { where: { date: { _value: string } } },
        ][];
        const cutoffs = calls.map((c) => c[0].where.date._value);
        expect(cutoffs).toEqual(['2026-12-12', '2026-12-13']);
      } finally {
        jest.useRealTimers();
      }
    });

    it('removes the row when no eligible meal exists', async () => {
      const plan = makePlan(
        10,
        tomorrow,
        2,
        makeMeal({ id: 3, ingredients: [pork] as any }),
      );
      txPlanRepo.find.mockResolvedValue([plan]);
      withPool(2, []);

      const result = await service.replaceConflictingSavedPlans(
        1,
        exclusions,
        manager as any,
      );

      expect(manager.remove).toHaveBeenCalledWith(plan);
      expect(manager.save).not.toHaveBeenCalled();
      expect(result.removedPlans).toBe(1);
      expect(result.replacedPlans).toBe(0);
      expect(result.replacements[0]).toEqual({
        planId: 10,
        date: tomorrow,
        typeId: 2,
        previousMealId: 3,
        newMeal: null,
      });
    });

    it('prefers meals not already used that day', async () => {
      const hidden = makeMeal({ id: 3 });
      txPlanRepo.find.mockResolvedValue([
        makePlan(10, tomorrow, 2, hidden),
        makePlan(11, tomorrow, 3, hidden),
      ]);
      jest
        .spyOn(service, 'getEligibleMealsByType')
        .mockResolvedValue([makeMeal({ id: 5 }), makeMeal({ id: 6 })]);

      const result = await service.replaceConflictingSavedPlans(
        1,
        {
          ...EMPTY_EXCLUSIONS,
          excludedIngredientIds: new Set(),
          hiddenMealIds: new Set([3]),
        },
        manager as any,
      );

      const ids = result.replacements.map((r) => r.newMeal!.mealId);
      expect(ids).toHaveLength(2);
      expect(new Set(ids).size).toBe(2);
    });

    it('returns zeros when nothing conflicts', async () => {
      txPlanRepo.find.mockResolvedValue([
        makePlan(10, tomorrow, 2, makeMeal({ id: 4 })),
      ]);
      const spy = jest.spyOn(service, 'getEligibleMealsByType');

      const result = await service.replaceConflictingSavedPlans(
        1,
        exclusions,
        manager as any,
      );

      expect(result).toEqual({
        replacedPlans: 0,
        removedPlans: 0,
        replacements: [],
      });
      expect(spy).not.toHaveBeenCalled();
      expect(manager.save).not.toHaveBeenCalled();
    });
  });

  // ─────────────────────────────────────────────────
  // cuisine: Never filters, Love weights the random pick
  // ─────────────────────────────────────────────────
  describe('cuisine preferences', () => {
    const poolForEveryType = (meals: MealEntity[]) =>
      mealRepo.createQueryBuilder.mockImplementation(() =>
        createMockQueryBuilder(meals),
      );

    afterEach(() => jest.restoreAllMocks());

    it('getMealsByTypeForUser selects meal.cuisine', async () => {
      const qb = createMockQueryBuilder([makeMeal()]);
      mealRepo.createQueryBuilder.mockReturnValue(qb);

      await service.getMealsByTypeForUser(1, 1);

      expect(qb.select).toHaveBeenCalledWith(
        expect.arrayContaining(['meal.cuisine']),
      );
    });

    it('weekly preview gives noMatch when every meal is a Never cuisine', async () => {
      userRepo.findOne.mockResolvedValue(makeUser());
      preferenceService.resolveExclusions.mockResolvedValue({
        ...EMPTY_EXCLUSIONS,
        neverCuisines: new Set([Cuisine.INDIAN]),
      });
      poolForEveryType([
        makeMeal({ id: 1, cuisine: Cuisine.INDIAN }),
        makeMeal({ id: 2, cuisine: Cuisine.INDIAN }),
      ]);

      const result = await service.generateWeeklyPreview(1, '2026-03-16');

      expect(result.draftPlans).toHaveLength(21);
      expect(
        result.draftPlans.every((p) => p.noMatch === true && p.mealId === null),
      ).toBe(true);
    });

    it('weekly preview picks loved cuisines by weight', async () => {
      userRepo.findOne.mockResolvedValue(makeUser());
      preferenceService.resolveExclusions.mockResolvedValue({
        ...EMPTY_EXCLUSIONS,
        lovedCuisines: new Set([Cuisine.CHINESE]),
      });
      // weights 3,1,1 (total 5). A uniform pick would give 2 at 0.5 and 3 at 0.7
      poolForEveryType([
        makeMeal({ id: 1, cuisine: Cuisine.CHINESE }),
        makeMeal({ id: 2, cuisine: Cuisine.THAI }),
        makeMeal({ id: 3, cuisine: Cuisine.THAI }),
      ]);

      jest.spyOn(Math, 'random').mockReturnValue(0.5); // r = 2.5 → meal 1
      let result = await service.generateWeeklyPreview(1, '2026-03-16', 1);
      expect(result.draftPlans.map((p) => p.mealId)).toEqual([1, 1, 1]);

      jest.spyOn(Math, 'random').mockReturnValue(0.7); // r = 3.5 → meal 2
      result = await service.generateWeeklyPreview(1, '2026-03-16', 1);
      expect(result.draftPlans.map((p) => p.mealId)).toEqual([2, 2, 2]);
    });

    it('getRandomReplacementMeal picks by weight among the remaining meals', async () => {
      preferenceService.resolveExclusions.mockResolvedValue({
        ...EMPTY_EXCLUSIONS,
        lovedCuisines: new Set([Cuisine.THAI]),
      });
      // after excluding 1: weights 3 (thai), 1 (korean). Uniform at 0.6 → 4
      poolForEveryType([
        makeMeal({ id: 1, cuisine: Cuisine.CHINESE }),
        makeMeal({ id: 2, cuisine: Cuisine.THAI }),
        makeMeal({ id: 4, cuisine: Cuisine.KOREAN }),
      ]);
      jest.spyOn(Math, 'random').mockReturnValue(0.6); // r = 2.4 → meal 2

      const result = await service.getRandomReplacementMeal(2, 1, 1);

      expect(result.mealId).toBe(2);
      expect(preferenceService.resolveExclusions).toHaveBeenCalledTimes(1);
    });

    it('replaceConflictingSavedPlans still prefers unused meals, weighted within them', async () => {
      const txPlanRepo = { find: jest.fn() };
      const manager = {
        getRepository: jest.fn().mockReturnValue(txPlanRepo),
        save: jest.fn((e) => Promise.resolve(e)),
        remove: jest.fn((e) => Promise.resolve(e)),
      };
      const hidden = makeMeal({ id: 3 });
      const plan = (id: number, typeId: number) =>
        ({
          id,
          date: '2999-01-01',
          type: makeType({ id: typeId }),
          meal: hidden,
        }) as PlanEntity;
      txPlanRepo.find.mockResolvedValue([plan(10, 2), plan(11, 3)]);
      jest
        .spyOn(service, 'getEligibleMealsByType')
        .mockResolvedValue([
          makeMeal({ id: 5, cuisine: Cuisine.KOREAN }),
          makeMeal({ id: 6, cuisine: Cuisine.THAI }),
          makeMeal({ id: 7, cuisine: Cuisine.CHINESE }),
        ]);
      // 1st slot: weights 1,1,3 → r = 2.5 → 7 (uniform: 6)
      // 2nd slot: 7 is used that day → [5,6] → r = 1.0 → 6 (uniform: 7)
      jest.spyOn(Math, 'random').mockReturnValue(0.5);

      const result = await service.replaceConflictingSavedPlans(
        1,
        {
          ...EMPTY_EXCLUSIONS,
          hiddenMealIds: new Set([3]),
          lovedCuisines: new Set([Cuisine.CHINESE]),
        },
        manager as unknown as EntityManager,
      );

      expect(result.replacements.map((r) => r.newMeal?.mealId)).toEqual([7, 6]);
    });
  });
});
