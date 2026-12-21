import {
  Injectable,
  Inject,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import { Repository, In, QueryFailedError } from 'typeorm';
import { InjectRepository } from '@nestjs/typeorm';
import { MealEntity } from './entities/meal.entity';
import { TypeEntity } from 'src/type/entities/type.entity';
import { IngredientEntity } from 'src/ingredient/entities/ingredient.entity';
import { UserEntity } from 'src/user/entities/user.entity';
import { ConfigService } from '@nestjs/config';
import { SlackService } from 'src/slack/slack.service';
import { GetMealsDTO } from './dto/get-meals.dto';
import { CreateMealDTO } from './dto/create-meal.dto';
import { UpdateMealDTO } from './dto/update-meal.dto';
import { ConfigEnum } from 'src/enum/config.enum';
import { fetchFoodImage } from 'src/utils/unsplash';
import { escapeLike } from 'src/utils/escape-like';
import { Cuisine } from 'src/preference/preference.constants';

@Injectable()
export class MealService {
  constructor(
    @InjectRepository(MealEntity)
    private mealRepo: Repository<MealEntity>,
    @InjectRepository(TypeEntity)
    private typeRepo: Repository<TypeEntity>,
    @InjectRepository(IngredientEntity)
    private ingredientRepo: Repository<IngredientEntity>,
    @InjectRepository(UserEntity)
    private userRepo: Repository<UserEntity>,
    @Inject(CACHE_MANAGER)
    private cacheManager: Cache,
    private readonly slackService: SlackService,
    private readonly configService: ConfigService,
  ) {}

  // ================================
  // Cache helpers
  // ================================
  private readonly CACHE_PREFIX = 'meals';
  private readonly CACHE_TTL_BASE_MS = 2 * 60 * 1000; // 2 minutes

  /** Add ±20% jitter to prevent cache stampede */
  private get cacheTtl(): number {
    const jitter = this.CACHE_TTL_BASE_MS * 0.2 * (Math.random() * 2 - 1);
    return Math.round(this.CACHE_TTL_BASE_MS + jitter);
  }

  /** Invalidate all meal-related caches (called on any write operation) */
  async invalidateMealCaches(): Promise<void> {
    await this.cacheManager.clear();
  }

  private async ensureMealExists(mealId: number): Promise<MealEntity> {
    const exists = await this.findById(mealId);
    if (!exists) {
      throw new NotFoundException(`Meal id with ${mealId} 不存在`);
    }
    return exists;
  }

  async findById(mealId: number) {
    return this.mealRepo.findOne({
      where: {
        id: mealId,
      },
      relations: {
        types: true,
        ingredients: true,
      },
    });
  }

  async findAllMatch(query: GetMealsDTO): Promise<any> {
    const { page = 1, limit = 10, type, keyword, mealPrep } = query;

    const queryBuilder = this.mealRepo
      .createQueryBuilder('mealsTable')
      .leftJoinAndSelect('mealsTable.types', 'types')
      .leftJoinAndSelect('mealsTable.ingredients', 'ingredients')
      .leftJoin('mealsTable.creator', 'creator')
      .addSelect(['creator.id', 'creator.username'])
      .addSelect('mealsTable.mealPrep'); // select: false on the column
    // 后面的.where会替换前面的.where, 所以要用.andWhere
    if (type) {
      queryBuilder.andWhere('types.name = :typeName', { typeName: type });
    }
    // 防御性 trim: findAllMatch 也可能绕过 ValidationPipe 被直接调用 (单测/其他调用方)
    const kw = keyword?.trim();
    if (kw) {
      // escape 后作为绑定参数传入: 用户输入的 % _ \ 按字面匹配, 且无 SQL 注入风险
      queryBuilder.andWhere('mealsTable.name LIKE :kw', {
        kw: `%${escapeLike(kw)}%`,
      });
    }
    // false 与不传一样: 不过滤 (勾选框只有"只看 meal prep"这一种过滤)
    if (mealPrep === true) {
      queryBuilder.andWhere('mealsTable.mealPrep = :mealPrep', { mealPrep });
    }

    const [data, total] = await queryBuilder
      .take(limit)
      .skip((page - 1) * limit)
      .getManyAndCount();

    return {
      meals: data,
      mealsTotalCount: total,
      currPage: Number(query.page ?? 1),
      currLimit: Number(query.limit ?? 10),
    };
  }

  /** Find meal options by type (cached) */
  async findOptionsByType(typeId?: number): Promise<MealEntity[]> {
    const cacheKey = `${this.CACHE_PREFIX}:options:type:${typeId ?? 'all'}`;
    const cached = await this.cacheManager.get<MealEntity[]>(cacheKey);
    if (cached) return cached;

    const queryBuilder = this.mealRepo
      .createQueryBuilder('meal')
      .select(['meal.id', 'meal.name'])
      .leftJoin('meal.types', 'type');

    if (typeId) {
      queryBuilder.where('type.id = :typeId', { typeId });
    }

    const result = await queryBuilder.getMany();
    await this.cacheManager.set(cacheKey, result, this.cacheTtl);
    return result;
  }

  async create(dto: CreateMealDTO) {
    const {
      name,
      videoUrl,
      imageUrl,
      types,
      ingredientIds,
      cuisine,
      mealPrep,
    } = dto;

    // 1. Types enum → entity
    const typeEntities = await this.typeRepo.find({
      where: types.map((t) => ({ name: t })),
    });

    // 2. Ingredient ids → entity
    const ingredientEntities = await this.ingredientRepo.findBy({
      id: In(ingredientIds),
    });

    // 3. Create Meal
    const meal = this.mealRepo.create({
      name,
      videoUrl,
      imageUrl,
      cuisine: cuisine ?? null,
      ...(mealPrep !== undefined && { mealPrep }),
      types: typeEntities,
      ingredients: ingredientEntities,
    });

    const saved = await this.mealRepo.save(meal);
    await this.invalidateMealCaches();
    return saved;
  }

  async update(mealId: number, dto: UpdateMealDTO) {
    const meal = await this.ensureMealExists(mealId);

    const {
      name,
      videoUrl,
      imageUrl,
      types,
      ingredientIds,
      cuisine,
      mealPrep,
    } = dto;

    // ===== update basic fields =====
    if (name !== undefined) meal.name = name;
    if (videoUrl !== undefined) meal.videoUrl = videoUrl;
    if (imageUrl !== undefined) meal.imageUrl = imageUrl;
    if (cuisine !== undefined) meal.cuisine = cuisine; // null clears it
    if (mealPrep !== undefined) meal.mealPrep = mealPrep;

    // ===== update types =====
    if (types) {
      const typeEntities = await this.typeRepo.find({
        where: types.map((t) => ({ name: t })),
      });
      meal.types = typeEntities;
    }

    // ===== update ingredients =====
    if (ingredientIds) {
      const ingredientEntities = await this.ingredientRepo.find({
        where: { id: In(ingredientIds) },
      });
      meal.ingredients = ingredientEntities;
    }

    const saved = await this.mealRepo.save(meal);
    await this.invalidateMealCaches();
    return saved;
  }

  async remove(mealId: number) {
    const foundMeal = await this.ensureMealExists(mealId);
    // 使用 remove 方法（而不是 delete）以触发 TypeORM 的级联逻辑
    const removed = await this.mealRepo.remove(foundMeal);
    await this.invalidateMealCaches();
    return removed;
  }

  // ================================
  // User-scoped meal methods
  // ================================

  /** Find only the user's own created meals with pagination */
  async findMyMeals(userId: number, query: GetMealsDTO, isAdmin = false) {
    // 与 GetMealsDTO 共用, 但有意忽略 keyword (不在本次功能范围内)
    const { page = 1, limit = 10, type } = query;

    const qb = this.mealRepo
      .createQueryBuilder('meal')
      .leftJoinAndSelect('meal.types', 'types')
      .leftJoinAndSelect('meal.ingredients', 'ingredients')
      .where('meal.creator_id = :userId', { userId });

    // select: false on the column; only the admin sees the meal-prep marker
    if (isAdmin) qb.addSelect('meal.mealPrep');

    if (type) {
      qb.andWhere('types.name = :typeName', { typeName: type });
    }

    const [data, total] = await qb
      .take(limit)
      .skip((page - 1) * limit)
      .getManyAndCount();

    return {
      meals: data,
      mealsTotalCount: total,
      currPage: Number(page),
      currLimit: Number(limit),
    };
  }

  /** Create a meal owned by a user */
  async createUserMeal(userId: number, dto: CreateMealDTO, isAdmin = false) {
    const {
      name,
      videoUrl,
      imageUrl,
      types,
      ingredientIds,
      cuisine,
      mealPrep,
    } = dto;

    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    const typeEntities = await this.typeRepo.find({
      where: types.map((t) => ({ name: t })),
    });

    const ingredientEntities = await this.ingredientRepo.findBy({
      id: In(ingredientIds),
    });

    const meal = this.mealRepo.create({
      name,
      videoUrl,
      imageUrl,
      cuisine: cuisine ?? null,
      ...(isAdmin && mealPrep !== undefined && { mealPrep }),
      types: typeEntities,
      ingredients: ingredientEntities,
      creator: user,
    });

    const saved = await this.mealRepo.save(meal);
    await this.invalidateMealCaches();
    this.slackService.notify(
      `Custom meal created: "${saved.name}" by userId #${userId}, username is ${user?.username}`,
    );
    return saved;
  }

  /** Update a meal only if the user owns it */
  async updateUserMeal(
    userId: number,
    mealId: number,
    dto: UpdateMealDTO,
    isAdmin = false,
  ) {
    const meal = await this.mealRepo.findOne({
      where: { id: mealId },
      relations: { creator: true, types: true, ingredients: true },
    });
    if (!meal) throw new NotFoundException(`Meal ${mealId} not found`);
    if (!meal.creator || meal.creator.id !== userId) {
      throw new ForbiddenException('You can only edit your own meals');
    }

    const {
      name,
      videoUrl,
      imageUrl,
      types,
      ingredientIds,
      cuisine,
      mealPrep,
    } = dto;
    if (name !== undefined) meal.name = name;
    if (videoUrl !== undefined) meal.videoUrl = videoUrl;
    if (imageUrl !== undefined) meal.imageUrl = imageUrl;
    if (cuisine !== undefined) meal.cuisine = cuisine; // null clears it
    if (isAdmin && mealPrep !== undefined) meal.mealPrep = mealPrep;

    if (types) {
      meal.types = await this.typeRepo.find({
        where: types.map((t) => ({ name: t })),
      });
    }
    if (ingredientIds) {
      meal.ingredients = await this.ingredientRepo.find({
        where: { id: In(ingredientIds) },
      });
    }

    const saved = await this.mealRepo.save(meal);
    await this.invalidateMealCaches();
    return saved;
  }

  /** Save an AI-suggested meal to the user's library (find-or-create ingredients by name) */
  async saveAiSuggestion(
    userId: number,
    typeId: number,
    name: string,
    ingredientNames: string[],
    cuisine: Cuisine | null = null,
  ) {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    const typeEntity = await this.typeRepo.findOne({ where: { id: typeId } });
    const trimmed = name.trim();

    // Find-or-create: the same idea saved twice (or on two days) is one dish
    const existing = await this.mealRepo
      .createQueryBuilder('meal')
      .leftJoinAndSelect('meal.types', 'type')
      .where('meal.creator_id = :userId', { userId })
      .andWhere('LOWER(meal.name) = LOWER(:name)', { name: trimmed })
      .getOne();
    if (existing) {
      const types = existing.types ?? [];
      let changed = false;
      if (typeEntity && !types.some((t) => t.id === typeEntity.id)) {
        // Offered for this meal type from now on, too
        existing.types = [...types, typeEntity];
        changed = true;
      }
      // Fill a missing cuisine; never overwrite one the user may have chosen
      if (cuisine && !existing.cuisine) {
        existing.cuisine = cuisine;
        changed = true;
      }
      if (changed) {
        await this.mealRepo.save(existing);
        await this.invalidateMealCaches();
      }
      return {
        id: existing.id,
        name: existing.name,
        imageUrl: existing.imageUrl,
      };
    }

    // Find-or-create each ingredient by name (name is unique)
    const ingredientEntities: IngredientEntity[] = await Promise.all(
      ingredientNames.map(async (n) => {
        const existing = await this.ingredientRepo.findOne({
          where: { name: n },
        });
        if (existing) return existing;
        // New ingredients stay unreviewed (reviewedAt null) until an admin tags them
        let created: IngredientEntity;
        try {
          created = await this.ingredientRepo.save(
            this.ingredientRepo.create({ name: n }),
          );
        } catch (e) {
          // a parallel save created it first (name is unique): use theirs
          if (!isDuplicateEntry(e)) throw e;
          const winner = await this.ingredientRepo.findOne({
            where: { name: n },
          });
          if (!winner) throw e;
          return winner;
        }
        this.slackService.notify(
          `New ingredient needs review: "${n}" (by ${user.username})`,
        );
        return created;
      }),
    );

    const youtubeSearchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(`how to cook ${trimmed}`)}`;
    const imageUrl = await fetchFoodImage(
      trimmed,
      this.configService.get<string>(ConfigEnum.UNSPLASH_ACCESS_KEY) ?? '',
    );

    const meal = this.mealRepo.create({
      name: trimmed,
      videoUrl: youtubeSearchUrl,
      imageUrl,
      cuisine,
      types: typeEntity ? [typeEntity] : [],
      ingredients: ingredientEntities,
      creator: user,
    });

    const saved = await this.mealRepo.save(meal);
    await this.invalidateMealCaches();
    return { id: saved.id, name: saved.name, imageUrl };
  }

  /** Delete a meal only if the user owns it */
  async removeUserMeal(userId: number, mealId: number) {
    const meal = await this.mealRepo.findOne({
      where: { id: mealId },
      relations: { creator: true },
    });
    if (!meal) throw new NotFoundException(`Meal ${mealId} not found`);
    if (!meal.creator || meal.creator.id !== userId) {
      throw new ForbiddenException('You can only delete your own meals');
    }

    const removed = await this.mealRepo.remove(meal);
    await this.invalidateMealCaches();
    return removed;
  }
}

/** MySQL rejected an insert because a unique key already holds the value */
const isDuplicateEntry = (e: unknown): boolean =>
  e instanceof QueryFailedError &&
  (e.driverError as { errno?: number } | undefined)?.errno === 1062;
