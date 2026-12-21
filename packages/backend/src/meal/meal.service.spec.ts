import { QueryFailedError } from 'typeorm';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { MealService } from './meal.service';
import { MealEntity } from './entities/meal.entity';
import { TypeEntity } from 'src/type/entities/type.entity';
import { IngredientEntity } from 'src/ingredient/entities/ingredient.entity';
import { UserEntity } from 'src/user/entities/user.entity';
import { MealType } from 'src/type/entities/type.entity';
import { SlackService } from 'src/slack/slack.service';
import { ConfigService } from '@nestjs/config';
import { Cuisine } from 'src/preference/preference.constants';

// ── helpers ──────────────────────────────────────────────
function createMockQueryBuilder(resultData: any[] = [], one: unknown = null) {
  return {
    leftJoin: jest.fn().mockReturnThis(),
    leftJoinAndSelect: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    select: jest.fn().mockReturnThis(),
    addSelect: jest.fn().mockReturnThis(),
    take: jest.fn().mockReturnThis(),
    skip: jest.fn().mockReturnThis(),
    getMany: jest.fn().mockResolvedValue(resultData),
    getOne: jest.fn().mockResolvedValue(one),
    getManyAndCount: jest
      .fn()
      .mockResolvedValue([resultData, resultData.length]),
  };
}

// ── suite ────────────────────────────────────────────────
describe('MealService', () => {
  let service: MealService;
  let mealRepo: Record<string, jest.Mock>;
  let typeRepo: Record<string, jest.Mock>;
  let ingredientRepo: Record<string, jest.Mock>;
  let userRepo: Record<string, jest.Mock>;
  let cacheManager: Record<string, jest.Mock>;
  let slackNotify: jest.Mock;

  beforeEach(async () => {
    mealRepo = {
      findOne: jest.fn(),
      find: jest.fn(),
      create: jest.fn((dto) => dto),
      save: jest.fn((entity) => Promise.resolve({ id: 1, ...entity })),
      remove: jest.fn((entity) => Promise.resolve(entity)),
      createQueryBuilder: jest.fn(),
      findBy: jest.fn(),
    };
    typeRepo = {
      find: jest.fn(),
    };
    ingredientRepo = {
      findBy: jest.fn(),
      find: jest.fn(),
      findOne: jest.fn(),
      create: jest.fn((dto) => dto),
      save: jest.fn((entity) => Promise.resolve({ id: 99, ...entity })),
    };
    userRepo = {
      findOne: jest.fn(),
    };
    slackNotify = jest.fn();
    cacheManager = {
      get: jest.fn().mockResolvedValue(null), // cache miss by default
      set: jest.fn().mockResolvedValue(undefined),
      del: jest.fn().mockResolvedValue(undefined),
      clear: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MealService,
        { provide: getRepositoryToken(MealEntity), useValue: mealRepo },
        { provide: getRepositoryToken(TypeEntity), useValue: typeRepo },
        {
          provide: getRepositoryToken(IngredientEntity),
          useValue: ingredientRepo,
        },
        { provide: getRepositoryToken(UserEntity), useValue: userRepo },
        { provide: CACHE_MANAGER, useValue: cacheManager },
        { provide: SlackService, useValue: { notify: slackNotify } },
        {
          provide: ConfigService,
          useValue: { get: jest.fn().mockReturnValue('') },
        },
      ],
    }).compile();

    service = module.get<MealService>(MealService);
  });

  // ─────────────────────────────────────────────────
  // createUserMeal
  // ─────────────────────────────────────────────────
  describe('createUserMeal', () => {
    it('should create a meal with creator set to the user', async () => {
      const user = { id: 1, username: 'testuser' };
      userRepo.findOne.mockResolvedValue(user);
      typeRepo.find.mockResolvedValue([{ id: 1, name: MealType.BREAKFAST }]);
      ingredientRepo.findBy.mockResolvedValue([{ id: 1, name: 'Oats' }]);

      await service.createUserMeal(1, {
        name: 'Oatmeal',
        videoUrl: 'http://video',
        imageUrl: 'http://image',
        types: [MealType.BREAKFAST],
        ingredientIds: [1],
      });

      expect(mealRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ creator: user }),
      );
      expect(mealRepo.save).toHaveBeenCalled();
    });

    it('should throw NotFoundException when user not found', async () => {
      userRepo.findOne.mockResolvedValue(null);

      await expect(
        service.createUserMeal(999, {
          name: 'Meal',
          videoUrl: '',
          imageUrl: '',
          types: [MealType.BREAKFAST],
          ingredientIds: [],
        }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  // ─────────────────────────────────────────────────
  // updateUserMeal (ownership check)
  // ─────────────────────────────────────────────────
  describe('updateUserMeal', () => {
    it('should update when user is the owner', async () => {
      const meal = {
        id: 1,
        name: 'Old',
        creator: { id: 1 },
        types: [],
        ingredients: [],
      };
      mealRepo.findOne.mockResolvedValue(meal);

      await service.updateUserMeal(1, 1, { name: 'New' } as any);

      expect(mealRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'New' }),
      );
    });

    it('should throw ForbiddenException when user is not the owner', async () => {
      const meal = { id: 1, creator: { id: 99 }, types: [], ingredients: [] };
      mealRepo.findOne.mockResolvedValue(meal);

      await expect(
        service.updateUserMeal(1, 1, { name: 'New' } as any),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException when meal has no creator (public meal)', async () => {
      const meal = { id: 1, creator: null, types: [], ingredients: [] };
      mealRepo.findOne.mockResolvedValue(meal);

      await expect(
        service.updateUserMeal(1, 1, { name: 'New' } as any),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw NotFoundException when meal does not exist', async () => {
      mealRepo.findOne.mockResolvedValue(null);

      await expect(
        service.updateUserMeal(1, 999, { name: 'New' } as any),
      ).rejects.toThrow(NotFoundException);
    });
  });

  // ─────────────────────────────────────────────────
  // removeUserMeal (ownership check)
  // ─────────────────────────────────────────────────
  describe('removeUserMeal', () => {
    it('should remove when user is the owner', async () => {
      const meal = { id: 1, creator: { id: 1 } };
      mealRepo.findOne.mockResolvedValue(meal);

      await service.removeUserMeal(1, 1);

      expect(mealRepo.remove).toHaveBeenCalledWith(meal);
    });

    it('should throw ForbiddenException when user is not the owner', async () => {
      const meal = { id: 1, creator: { id: 99 } };
      mealRepo.findOne.mockResolvedValue(meal);

      await expect(service.removeUserMeal(1, 1)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('should throw NotFoundException when meal does not exist', async () => {
      mealRepo.findOne.mockResolvedValue(null);

      await expect(service.removeUserMeal(1, 999)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  // ─────────────────────────────────────────────────
  // findAllMatch (admin listing with pagination)
  // ─────────────────────────────────────────────────
  describe('findAllMatch', () => {
    it('should return paginated results', async () => {
      const meals = [{ id: 1 }, { id: 2 }];
      const qb = createMockQueryBuilder(meals);
      mealRepo.createQueryBuilder.mockReturnValue(qb);

      const result = await service.findAllMatch({ page: 1, limit: 10 });

      expect(result.meals).toHaveLength(2);
      expect(result.mealsTotalCount).toBe(2);
      expect(result.currPage).toBe(1);
      expect(result.currLimit).toBe(10);
    });

    it('should filter by type when provided', async () => {
      const qb = createMockQueryBuilder([]);
      mealRepo.createQueryBuilder.mockReturnValue(qb);

      await service.findAllMatch({ type: MealType.BREAKFAST } as any);

      expect(qb.andWhere).toHaveBeenCalledWith('types.name = :typeName', {
        typeName: MealType.BREAKFAST,
      });
    });

    it('should add a LIKE condition on name when keyword is provided', async () => {
      const qb = createMockQueryBuilder([]);
      mealRepo.createQueryBuilder.mockReturnValue(qb);

      await service.findAllMatch({ page: 1, keyword: 'chicken' });

      expect(qb.andWhere).toHaveBeenCalledWith('mealsTable.name LIKE :kw', {
        kw: '%chicken%',
      });
    });

    it('should escape LIKE wildcards in keyword', async () => {
      const qb = createMockQueryBuilder([]);
      mealRepo.createQueryBuilder.mockReturnValue(qb);

      await service.findAllMatch({ page: 1, keyword: '50%_off' });

      expect(qb.andWhere).toHaveBeenCalledWith('mealsTable.name LIKE :kw', {
        kw: '%50\\%\\_off%',
      });
    });

    it('should trim keyword before matching', async () => {
      const qb = createMockQueryBuilder([]);
      mealRepo.createQueryBuilder.mockReturnValue(qb);

      await service.findAllMatch({ page: 1, keyword: '  egg  ' });

      expect(qb.andWhere).toHaveBeenCalledWith('mealsTable.name LIKE :kw', {
        kw: '%egg%',
      });
    });

    it.each([undefined, '', '   '])(
      'should not add a LIKE condition when keyword is %p',
      async (keyword) => {
        const qb = createMockQueryBuilder([]);
        mealRepo.createQueryBuilder.mockReturnValue(qb);

        await service.findAllMatch({ page: 1, keyword });

        expect(qb.andWhere).not.toHaveBeenCalledWith(
          'mealsTable.name LIKE :kw',
          expect.anything(),
        );
      },
    );

    it('should combine keyword and type filters', async () => {
      const qb = createMockQueryBuilder([]);
      mealRepo.createQueryBuilder.mockReturnValue(qb);

      await service.findAllMatch({
        page: 1,
        type: MealType.LUNCH,
        keyword: 'rice',
      });

      expect(qb.andWhere).toHaveBeenCalledWith('types.name = :typeName', {
        typeName: MealType.LUNCH,
      });
      expect(qb.andWhere).toHaveBeenCalledWith('mealsTable.name LIKE :kw', {
        kw: '%rice%',
      });
    });
    it('should keep only meal prep friendly meals when mealPrep is true', async () => {
      const qb = createMockQueryBuilder([]);
      mealRepo.createQueryBuilder.mockReturnValue(qb);

      await service.findAllMatch({ page: 1, mealPrep: true });

      expect(qb.andWhere).toHaveBeenCalledWith(
        'mealsTable.mealPrep = :mealPrep',
        { mealPrep: true },
      );
    });

    it.each([undefined, false])(
      'should not filter on meal prep when mealPrep is %p',
      async (mealPrep) => {
        const qb = createMockQueryBuilder([]);
        mealRepo.createQueryBuilder.mockReturnValue(qb);

        await service.findAllMatch({ page: 1, mealPrep });

        expect(qb.andWhere).not.toHaveBeenCalledWith(
          'mealsTable.mealPrep = :mealPrep',
          expect.anything(),
        );
      },
    );
  });

  // ─────────────────────────────────────────────────
  // create (admin)
  // ─────────────────────────────────────────────────
  describe('create', () => {
    it('should create a public meal (no creator)', async () => {
      typeRepo.find.mockResolvedValue([{ id: 1, name: MealType.LUNCH }]);
      ingredientRepo.findBy.mockResolvedValue([{ id: 1, name: 'Chicken' }]);

      await service.create({
        name: 'Chicken Bowl',
        videoUrl: 'http://v',
        imageUrl: 'http://i',
        types: [MealType.LUNCH],
        ingredientIds: [1],
      });

      expect(mealRepo.create).toHaveBeenCalledWith(
        expect.not.objectContaining({ creator: expect.anything() }),
      );
      expect(mealRepo.save).toHaveBeenCalled();
    });
  });

  // ─────────────────────────────────────────────────
  // remove (admin)
  // ─────────────────────────────────────────────────
  describe('remove', () => {
    it('should remove an existing meal', async () => {
      const meal = { id: 1, types: [], ingredients: [] } as any;
      mealRepo.findOne.mockResolvedValue(meal);

      await service.remove(1);

      expect(mealRepo.remove).toHaveBeenCalledWith(meal);
    });

    it('should throw NotFoundException when meal does not exist', async () => {
      mealRepo.findOne.mockResolvedValue(null);

      await expect(service.remove(999)).rejects.toThrow(NotFoundException);
    });
  });

  // ─────────────────────────────────────────────────
  // Caching behavior
  // ─────────────────────────────────────────────────
  describe('saveAiSuggestion', () => {
    it('creates unknown ingredients unreviewed and notifies Slack once per new ingredient', async () => {
      userRepo.findOne.mockResolvedValue({ id: 4, username: 'alice' });
      typeRepo.findOne = jest.fn().mockResolvedValue({ id: 1 });
      // the user has no dish with this name yet
      mealRepo.createQueryBuilder.mockReturnValue(createMockQueryBuilder());
      ingredientRepo.findOne.mockImplementation(({ where }) =>
        Promise.resolve(where.name === 'Rice' ? { id: 1, name: 'Rice' } : null),
      );

      await service.saveAiSuggestion(4, 1, 'Bacon Rice', ['Rice', 'Bacon']);

      expect(ingredientRepo.create).toHaveBeenCalledTimes(1);
      expect(ingredientRepo.create).toHaveBeenCalledWith({ name: 'Bacon' });
      expect(slackNotify).toHaveBeenCalledTimes(1);
      expect(slackNotify).toHaveBeenCalledWith(
        'New ingredient needs review: "Bacon" (by alice)',
      );
    });

    it('uses the ingredient another request just created instead of failing', async () => {
      userRepo.findOne.mockResolvedValue({ id: 4, username: 'alice' });
      typeRepo.findOne = jest.fn().mockResolvedValue({ id: 1 });
      mealRepo.createQueryBuilder.mockReturnValue(createMockQueryBuilder());
      const garlic = { id: 7, name: 'Garlic' };
      // not there when we look, there by the time we insert
      ingredientRepo.findOne
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(garlic);
      ingredientRepo.save.mockRejectedValueOnce(
        new QueryFailedError('INSERT', [], { errno: 1062 } as any),
      );

      await service.saveAiSuggestion(4, 1, 'Garlic Rice', ['Garlic']);

      expect(mealRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({ ingredients: [garlic] }),
      );
      expect(slackNotify).not.toHaveBeenCalled();
    });

    it("returns the user's own dish with the same name instead of creating one", async () => {
      userRepo.findOne.mockResolvedValue({ id: 4, username: 'alice' });
      typeRepo.findOne = jest.fn().mockResolvedValue({ id: 2, name: 'lunch' });
      const existing = {
        id: 77,
        name: 'Bacon Rice',
        imageUrl: 'https://img/b.jpg',
        types: [{ id: 2, name: 'lunch' }],
      };
      const qb = createMockQueryBuilder([], existing);
      mealRepo.createQueryBuilder.mockReturnValue(qb);

      const res = await service.saveAiSuggestion(4, 2, '  bacon rice ', [
        'Rice',
      ]);

      expect(res).toEqual({
        id: 77,
        name: 'Bacon Rice',
        imageUrl: 'https://img/b.jpg',
      });
      expect(mealRepo.create).not.toHaveBeenCalled();
      expect(mealRepo.save).not.toHaveBeenCalled();
      expect(ingredientRepo.create).not.toHaveBeenCalled();
      // scoped to this user, case-insensitive
      expect(qb.where).toHaveBeenCalledWith('meal.creator_id = :userId', {
        userId: 4,
      });
      expect(qb.andWhere).toHaveBeenCalledWith(
        'LOWER(meal.name) = LOWER(:name)',
        { name: 'bacon rice' },
      );
    });

    it('reuse adds a missing meal type', async () => {
      userRepo.findOne.mockResolvedValue({ id: 4, username: 'alice' });
      const dinner = { id: 3, name: 'dinner' };
      typeRepo.findOne = jest.fn().mockResolvedValue(dinner);
      const existing = {
        id: 77,
        name: 'Bacon Rice',
        imageUrl: '',
        types: [{ id: 2, name: 'lunch' }],
      };
      mealRepo.createQueryBuilder.mockReturnValue(
        createMockQueryBuilder([], existing),
      );

      await service.saveAiSuggestion(4, 3, 'Bacon Rice', []);

      expect(mealRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 77,
          types: [{ id: 2, name: 'lunch' }, dinner],
        }),
      );
    });
  });

  describe('caching', () => {
    it('findOptionsByType should return cached data on cache hit', async () => {
      const cachedOptions = [{ id: 1, name: 'Option' }];
      cacheManager.get.mockResolvedValue(cachedOptions);

      const result = await service.findOptionsByType(1);

      expect(result).toEqual(cachedOptions);
      expect(mealRepo.createQueryBuilder).not.toHaveBeenCalled();
    });

    it('findOptionsByType should query DB and set cache on miss', async () => {
      cacheManager.get.mockResolvedValue(null);
      const dbOptions = [{ id: 1, name: 'Rice Bowl' }];
      mealRepo.createQueryBuilder.mockReturnValue(
        createMockQueryBuilder(dbOptions),
      );

      const result = await service.findOptionsByType(1);

      expect(result).toEqual(dbOptions);
      expect(cacheManager.set).toHaveBeenCalledWith(
        'meals:options:type:1',
        dbOptions,
        expect.any(Number),
      );
    });

    it('should invalidate cache on create', async () => {
      typeRepo.find.mockResolvedValue([{ id: 1, name: MealType.LUNCH }]);
      ingredientRepo.findBy.mockResolvedValue([]);

      await service.create({
        name: 'New',
        videoUrl: '',
        imageUrl: '',
        types: [MealType.LUNCH],
        ingredientIds: [],
      });

      expect(cacheManager.clear).toHaveBeenCalled();
    });

    it('should invalidate cache on remove', async () => {
      const meal = { id: 1, types: [], ingredients: [] } as any;
      mealRepo.findOne.mockResolvedValue(meal);

      await service.remove(1);

      expect(cacheManager.clear).toHaveBeenCalled();
    });
  });

  // ─────────────────────────────────────────────────
  // cuisine
  // ─────────────────────────────────────────────────
  describe('cuisine', () => {
    const body = {
      name: 'Pad Thai',
      videoUrl: 'http://v',
      imageUrl: 'http://i',
      types: [MealType.LUNCH],
      ingredientIds: [1],
    };

    beforeEach(() => {
      typeRepo.find.mockResolvedValue([{ id: 2, name: MealType.LUNCH }]);
      ingredientRepo.findBy.mockResolvedValue([{ id: 1, name: 'Noodles' }]);
    });

    it('create stores the cuisine', async () => {
      await service.create({ ...body, cuisine: Cuisine.THAI });
      expect(mealRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ cuisine: 'thai' }),
      );
    });

    it('create defaults cuisine to null', async () => {
      await service.create(body);
      expect(mealRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ cuisine: null }),
      );
    });

    it('createUserMeal stores the cuisine', async () => {
      userRepo.findOne.mockResolvedValue({ id: 4, username: 'alice' });
      await service.createUserMeal(4, { ...body, cuisine: Cuisine.KOREAN });
      expect(mealRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          cuisine: 'korean',
          creator: { id: 4, username: 'alice' },
        }),
      );
    });

    it('update (admin) sets, keeps and clears cuisine', async () => {
      const meal = { id: 1, name: 'X', cuisine: Cuisine.CHINESE };
      mealRepo.findOne.mockResolvedValue(meal);

      await service.update(1, { cuisine: Cuisine.ITALIAN });
      expect(meal.cuisine).toBe('italian');
      await service.update(1, { name: 'Y' });
      expect(meal.cuisine).toBe('italian');
      await service.update(1, { cuisine: null });
      expect(meal.cuisine).toBeNull();
    });

    it('updateUserMeal sets, keeps and clears cuisine', async () => {
      const meal = {
        id: 1,
        name: 'Old',
        creator: { id: 1 },
        types: [],
        ingredients: [],
        cuisine: null as Cuisine | null,
      };
      mealRepo.findOne.mockResolvedValue(meal);

      await service.updateUserMeal(1, 1, { cuisine: Cuisine.KOREAN });
      expect(meal.cuisine).toBe('korean');
      await service.updateUserMeal(1, 1, { name: 'New' });
      expect(meal.cuisine).toBe('korean');
      await service.updateUserMeal(1, 1, { cuisine: null });
      expect(meal.cuisine).toBeNull();
    });

    it('saveAiSuggestion stores the cuisine on a new dish', async () => {
      userRepo.findOne.mockResolvedValue({ id: 4, username: 'alice' });
      typeRepo.findOne = jest.fn().mockResolvedValue({ id: 2, name: 'lunch' });
      mealRepo.createQueryBuilder.mockReturnValue(
        createMockQueryBuilder([], null),
      );

      await service.saveAiSuggestion(4, 2, 'Pad Thai', [], Cuisine.THAI);

      expect(mealRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'Pad Thai', cuisine: 'thai' }),
      );
    });

    it('saveAiSuggestion fills a missing cuisine on a reused dish', async () => {
      userRepo.findOne.mockResolvedValue({ id: 4, username: 'alice' });
      typeRepo.findOne = jest.fn().mockResolvedValue({ id: 2, name: 'lunch' });
      const existing = {
        id: 77,
        name: 'Pad Thai',
        imageUrl: '',
        cuisine: null,
        types: [{ id: 2, name: 'lunch' }],
      };
      mealRepo.createQueryBuilder.mockReturnValue(
        createMockQueryBuilder([], existing),
      );

      await service.saveAiSuggestion(4, 2, 'Pad Thai', [], Cuisine.THAI);

      expect(mealRepo.save).toHaveBeenCalledTimes(1);
      expect(mealRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({ id: 77, cuisine: 'thai' }),
      );
    });

    it('saveAiSuggestion never overwrites a reused dish cuisine', async () => {
      userRepo.findOne.mockResolvedValue({ id: 4, username: 'alice' });
      typeRepo.findOne = jest.fn().mockResolvedValue({ id: 2, name: 'lunch' });
      const existing = {
        id: 77,
        name: 'Pad Thai',
        imageUrl: '',
        cuisine: Cuisine.CHINESE,
        types: [{ id: 2, name: 'lunch' }],
      };
      mealRepo.createQueryBuilder.mockReturnValue(
        createMockQueryBuilder([], existing),
      );

      await service.saveAiSuggestion(4, 2, 'Pad Thai', [], Cuisine.THAI);

      expect(existing.cuisine).toBe('chinese');
      expect(mealRepo.save).not.toHaveBeenCalled();
    });
  });

  // ─────────────────────────────────────────────────
  // mealPrep (admin-only marker)
  // ─────────────────────────────────────────────────
  describe('mealPrep', () => {
    const body = {
      name: 'Chicken Rice',
      videoUrl: 'http://v',
      imageUrl: 'http://i',
      types: [MealType.LUNCH],
      ingredientIds: [1],
    };

    beforeEach(() => {
      typeRepo.find.mockResolvedValue([{ id: 2, name: MealType.LUNCH }]);
      ingredientRepo.findBy.mockResolvedValue([{ id: 1, name: 'Rice' }]);
      userRepo.findOne.mockResolvedValue({ id: 4, username: 'alice' });
    });

    it('create persists mealPrep', async () => {
      await service.create({ ...body, mealPrep: true });
      expect(mealRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ mealPrep: true }),
      );
    });

    it('update sets and clears mealPrep, undefined leaves it alone', async () => {
      const meal = { id: 1, name: 'X', mealPrep: false };
      mealRepo.findOne.mockResolvedValue(meal);

      await service.update(1, { mealPrep: true });
      expect(meal.mealPrep).toBe(true);
      await service.update(1, { name: 'Y' });
      expect(meal.mealPrep).toBe(true);
      await service.update(1, { mealPrep: false });
      expect(meal.mealPrep).toBe(false);
    });

    it('createUserMeal keeps mealPrep for admins', async () => {
      await service.createUserMeal(4, { ...body, mealPrep: true }, true);
      expect(mealRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ mealPrep: true }),
      );
    });

    it('createUserMeal drops mealPrep for non-admins', async () => {
      await service.createUserMeal(4, { ...body, mealPrep: true });
      expect(mealRepo.create).toHaveBeenCalledWith(
        expect.not.objectContaining({ mealPrep: true }),
      );
    });

    describe('updateUserMeal', () => {
      const ownMeal = () => ({
        id: 1,
        name: 'Old',
        creator: { id: 1 },
        types: [],
        ingredients: [],
        mealPrep: false,
      });

      it('sets mealPrep for admins', async () => {
        const meal = ownMeal();
        mealRepo.findOne.mockResolvedValue(meal);
        await service.updateUserMeal(1, 1, { mealPrep: true }, true);
        expect(meal.mealPrep).toBe(true);
      });

      it('ignores mealPrep for non-admins', async () => {
        const meal = ownMeal();
        mealRepo.findOne.mockResolvedValue(meal);
        await service.updateUserMeal(1, 1, { mealPrep: true });
        expect(meal.mealPrep).toBe(false);
      });
    });

    it('findMyMeals selects mealPrep only for admins', async () => {
      const adminQb = createMockQueryBuilder();
      mealRepo.createQueryBuilder.mockReturnValue(adminQb);
      await service.findMyMeals(1, { page: 1 }, true);
      expect(adminQb.addSelect).toHaveBeenCalledWith('meal.mealPrep');

      const userQb = createMockQueryBuilder();
      mealRepo.createQueryBuilder.mockReturnValue(userQb);
      await service.findMyMeals(1, { page: 1 });
      expect(userQb.addSelect).not.toHaveBeenCalled();
    });

    it('findAllMatch (admin list) always selects mealPrep', async () => {
      const qb = createMockQueryBuilder();
      mealRepo.createQueryBuilder.mockReturnValue(qb);
      await service.findAllMatch({ page: 1 });
      expect(qb.addSelect).toHaveBeenCalledWith('mealsTable.mealPrep');
    });
  });
});
