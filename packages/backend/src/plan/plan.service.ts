import {
  Injectable,
  Inject,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import {
  Repository,
  DataSource,
  EntityManager,
  MoreThanOrEqual,
  Between,
} from 'typeorm';
import { InjectRepository } from '@nestjs/typeorm';
import { PlanEntity } from './entities/plan.entity';
import { MealEntity } from 'src/meal/entities/meal.entity';
import { TypeEntity } from 'src/type/entities/type.entity';
import { UserEntity } from 'src/user/entities/user.entity';
import { CreatePlanDTO } from './dto/create-plan.dto';
import { DraftPlan } from './model/draft-plan.type';
import { WeeklyCommitDTO, UpsertSlotDTO } from './dto/create-weekly-plan.dto';
import { PreferenceService } from 'src/preference/preference.service';
import {
  MealExclusions,
  filterEligible,
  isMealEligible,
  mealWeight,
  pickWeighted,
} from 'src/preference/preference.rules';
import * as dayjs from 'dayjs';
import { resolveSyncToday } from './sync-today';
import { MealPrepService } from 'src/meal-prep/meal-prep.service';
import { prepWeekdays, weekStartOf } from 'src/meal-prep/meal-prep.rules';

const BREAKFAST_TYPE_ID = 1;
const LUNCH_TYPE_ID = 2;

export type SlotReplacement = {
  planId: number;
  date: string;
  typeId: number;
  previousMealId: number;
  /** null = the row was removed because no eligible meal exists */
  newMeal: DraftPlan | null;
};

export type SyncResult = {
  replacedPlans: number;
  removedPlans: number;
  replacements: SlotReplacement[];
};

@Injectable()
export class PlanService {
  constructor(
    @InjectRepository(PlanEntity)
    private planRepo: Repository<PlanEntity>,
    @InjectRepository(MealEntity)
    private mealRepo: Repository<MealEntity>,
    @InjectRepository(TypeEntity)
    private typeRepo: Repository<TypeEntity>,
    @InjectRepository(UserEntity)
    private userRepo: Repository<UserEntity>,
    private dataSource: DataSource,
    @Inject(CACHE_MANAGER)
    private cacheManager: Cache,
    private preferenceService: PreferenceService,
    private mealPrepService: MealPrepService,
  ) {}

  // ================================
  // Cache helpers
  // ================================
  private readonly CACHE_TTL_BASE_MS = 2 * 60 * 1000; // 2 minutes

  /** Add ±20% jitter to prevent cache stampede */
  private get cacheTtl(): number {
    const jitter = this.CACHE_TTL_BASE_MS * 0.2 * (Math.random() * 2 - 1);
    return Math.round(this.CACHE_TTL_BASE_MS + jitter);
  }

  /** Fetch meals by type for a user, with Redis cache-aside */
  public async getMealsByTypeForUser(
    typeId: number,
    userId: number,
  ): Promise<MealEntity[]> {
    const cacheKey = `meals:byType:${typeId}:user:${userId}`;
    const cached = await this.cacheManager.get<MealEntity[]>(cacheKey);
    if (cached) return cached;

    const meals = await this.mealRepo
      .createQueryBuilder('meal')
      .leftJoin('meal.types', 'type')
      .leftJoinAndSelect('meal.ingredients', 'ingredients')
      .where('type.id = :typeId', { typeId })
      .andWhere('(meal.creator_id IS NULL OR meal.creator_id = :userId)', {
        userId,
      })
      .leftJoin('meal.creator', 'creator')
      .select([
        'meal.id',
        'meal.name',
        'meal.videoUrl',
        'meal.imageUrl',
        'meal.cuisine',
        'creator.id',
        'ingredients.id',
        'ingredients.name',
      ])
      .getMany();

    if (meals.length > 0) {
      await this.cacheManager.set(cacheKey, meals, this.cacheTtl);
    }
    return meals;
  }

  /** Cached per-type pool, narrowed to meals that fit the user's preferences */
  public async getEligibleMealsByType(
    typeId: number,
    userId: number,
    exclusions?: MealExclusions,
  ): Promise<MealEntity[]> {
    const ex =
      exclusions ?? (await this.preferenceService.resolveExclusions(userId));
    const meals = await this.getMealsByTypeForUser(typeId, userId);
    return filterEligible(meals, ex);
  }

  private toDraftPlan(
    meal: MealEntity,
    typeId: number,
  ): Omit<DraftPlan, 'date'> {
    return {
      typeId,
      mealId: meal.id,
      mealName: meal.name,
      mealVideoUrl: meal.videoUrl,
      mealImageUrl: meal.imageUrl,
      mealIngredients: meal.ingredients?.map((ing) => ({
        id: ing.id,
        name: ing.name,
      })),
      isOwnMeal: !!meal.creator,
    };
  }

  private async ensurePlanExists(planId: number): Promise<PlanEntity> {
    const exists = await this.findById(planId);
    if (!exists) {
      throw new NotFoundException(`Plan with ${planId} 不存在`);
    }
    return exists;
  }

  private getNextDays(startDate?: string, count = 7): string[] {
    const start = startDate ? dayjs(startDate) : dayjs();
    const dates: string[] = [];
    for (let i = 0; i < count; i++) {
      dates.push(start.add(i, 'day').format('YYYY-MM-DD'));
    }
    return dates;
  }

  findById(planId: number) {
    return this.planRepo.findOne({
      where: { id: planId },
    });
  }

  findAll() {
    return this.planRepo.find({
      relations: {
        type: true,
        user: true,
        meal: true,
      },
      order: {
        date: 'DESC',
        type: {
          id: 'ASC',
        },
      },
    });
  }

  async findAllGroupedByUser() {
    const plans = await this.planRepo
      .createQueryBuilder('plan')
      .leftJoinAndSelect('plan.user', 'user')
      .leftJoinAndSelect('plan.type', 'type')
      .leftJoinAndSelect('plan.meal', 'meal')
      .orderBy('user.id', 'ASC')
      .addOrderBy('plan.date', 'DESC')
      .getMany();

    const grouped = new Map<
      number,
      { user: UserEntity; plans: PlanEntity[] }
    >();

    for (const plan of plans) {
      const userId = plan.user.id;
      let group = grouped.get(userId);
      if (!group) {
        group = {
          user: plan.user,
          plans: [],
        };
        grouped.set(userId, group);
      }
      group.plans.push(plan);
    }

    return Array.from(grouped.values());
  }

  findByUser(
    userId: number,
    from?: string,
    to?: string,
    sort?: 'ASC' | 'DESC',
    page?: number,
    limit?: number,
    mealName?: string,
  ) {
    const qb = this.planRepo
      .createQueryBuilder('plan')
      .leftJoinAndSelect('plan.type', 'type')
      .leftJoinAndSelect('plan.meal', 'meal')
      .leftJoinAndSelect('meal.ingredients', 'ingredients')
      .leftJoin('meal.creator', 'creator')
      .addSelect('creator.id')
      .where('plan.user_id = :userId', { userId });

    if (from) {
      qb.andWhere('plan.date >= :from', { from });
    }
    if (to) {
      qb.andWhere('plan.date <= :to', { to });
    }
    if (mealName) {
      qb.andWhere('meal.name LIKE :mealName', {
        mealName: `%${mealName}%`,
      });
    }

    qb.orderBy('plan.date', sort === 'ASC' ? 'ASC' : 'DESC').addOrderBy(
      'type.id',
      'ASC',
    );

    const addOwnMealFlag = (plans: PlanEntity[]) =>
      plans.map((p) => ({
        ...p,
        meal: {
          ...p.meal,
          isOwnMeal: !!p.meal?.creator,
          creator: undefined,
        },
      }));

    // 如果传了分页参数，返回分页结果
    if (page && limit) {
      return qb
        .skip((page - 1) * limit)
        .take(limit)
        .getManyAndCount()
        .then(([data, total]) => ({
          data: addOwnMealFlag(data),
          total,
          page,
          limit,
        }));
    }

    return qb.getMany().then(addOwnMealFlag);
  }

  async create(plan: CreatePlanDTO) {
    // userId 将来一定要改成 current user
    const { date, mealId, typeId, userId = 1 } = plan;

    // 1. type must exist
    const typeEntity = await this.typeRepo.findOne({
      where: { id: Number(typeId) },
    });
    if (!typeEntity) {
      throw new NotFoundException(`type id ${typeId} 不存在`);
    }

    // 2. meal must exist + load its types
    const mealEntity = await this.mealRepo.findOne({
      where: { id: Number(mealId) },
      relations: {
        types: true, // ✅关键
      },
    });
    if (!mealEntity) {
      throw new NotFoundException(`meal id ${mealId} 不存在`);
    }

    // 3. user must exist
    const userEntity = await this.userRepo.findOne({
      where: { id: Number(userId) },
    });
    if (!userEntity) {
      throw new NotFoundException(`user id ${userId} 不存在`);
    }

    // 4. ✅ restriction check
    const allowed = mealEntity.types.some((t) => t.id === typeEntity.id);

    if (!allowed) {
      throw new BadRequestException(
        `Meal "${mealEntity.name}" 不属于 type "${typeEntity.name}"`,
      );
    }
    const existing = await this.planRepo.findOne({
      where: {
        date,
        type: typeEntity,
        user: userEntity,
      },
    });
    if (existing) {
      throw new ConflictException(
        `For User (${userEntity.username}), Plan already exists for ${date} (${typeEntity.name})`,
      );
    }

    // 5. create plan
    const newPlan = this.planRepo.create({
      date,
      type: typeEntity,
      meal: mealEntity,
      user: userEntity,
    });
    return this.planRepo.save(newPlan);
  }

  async remove(planId: number) {
    const foundPlan = await this.ensurePlanExists(planId);
    // 使用 remove 方法（而不是 delete）以触发 TypeORM 的级联逻辑
    return this.planRepo.remove(foundPlan);
  }

  // ================================
  // Weekly Preview (Draft Only)
  // ================================
  async generateWeeklyPreview(
    userId: number,
    startDate?: string,
    days = 7,
    isAdmin = false,
  ) {
    const user = await this.userRepo.findOne({
      where: { id: userId },
    });
    if (!user) {
      throw new BadRequestException(`User ${userId} not found`);
    }

    const dates = this.getNextDays(startDate, days);
    const mealTypeIds = [1, 2, 3]; // breakfast/lunch/dinner

    // Resolve exclusions once, then pre-fetch eligible meals for all 3 types
    const exclusions = await this.preferenceService.resolveExclusions(userId);
    const mealsByType = new Map<number, MealEntity[]>();
    for (const typeId of mealTypeIds) {
      mealsByType.set(
        typeId,
        await this.getEligibleMealsByType(typeId, userId, exclusions),
      );
    }

    // Admin: Mon–Fri slots of an "on" prep week
    const prepSlot = isAdmin
      ? await this.resolvePrepSlots(userId, dates)
      : () => null;

    // Build draft plans using pre-fetched data (0 DB queries)
    const draftPlans: DraftPlan[] = [];
    for (const date of dates) {
      for (const typeId of mealTypeIds) {
        const prep = prepSlot(date, typeId);
        if (prep) {
          draftPlans.push(prep);
          continue;
        }
        const meals = mealsByType.get(typeId)!;
        if (meals.length === 0) {
          draftPlans.push({ date, typeId, mealId: null, noMatch: true });
          continue;
        }
        const randomMeal = pickWeighted(meals, (m) =>
          mealWeight(m, exclusions.lovedCuisines),
        );
        draftPlans.push({ date, ...this.toDraftPlan(randomMeal, typeId) });
      }
    }

    return {
      userId,
      draftPlans,
      total: draftPlans.length,
    };
  }

  /**
   * For the Mon–Fri dates of "on" prep weeks, the fixed slot to show instead
   * of a random draft: breakfast skipped; lunch locked (saved prep row) or
   * pending (no dish yet). Null = draft the slot normally.
   */
  private async resolvePrepSlots(
    userId: number,
    dates: string[],
  ): Promise<(date: string, typeId: number) => DraftPlan | null> {
    const isPrepWeekday = (date: string) =>
      prepWeekdays(weekStartOf(date)).includes(date);
    const weekStarts = [
      ...new Set(dates.filter(isPrepWeekday).map(weekStartOf)),
    ];
    if (weekStarts.length === 0) return () => null;

    const states = await this.mealPrepService.getStates(userId, weekStarts);
    if (![...states.values()].some((s) => s.enabled)) return () => null;

    const lockedPlans = await this.planRepo.find({
      where: {
        user: { id: userId },
        locked: true,
        date: Between(dates[0], dates[dates.length - 1]),
      },
      relations: { type: true, meal: { ingredients: true, creator: true } },
    });
    const lockedLunchByDate = new Map(
      lockedPlans
        .filter((p) => p.type.id === LUNCH_TYPE_ID)
        .map((p) => [p.date, p]),
    );

    return (date, typeId) => {
      if (!isPrepWeekday(date)) return null;
      const state = states.get(weekStartOf(date));
      if (!state?.enabled) return null;
      if (typeId === BREAKFAST_TYPE_ID) {
        return { date, typeId, mealId: null, prep: 'skipped' };
      }
      if (typeId !== LUNCH_TYPE_ID) return null;
      const locked = lockedLunchByDate.get(date);
      if (locked) {
        return {
          date,
          ...this.toDraftPlan(locked.meal, typeId),
          prep: 'locked',
        };
      }
      if (state.meal === null) {
        return { date, typeId, mealId: null, prep: 'pending' };
      }
      return null; // dish set, but this day was changed by hand
    };
  }

  // ================================
  // Replace Single Meal (Draft)
  // ================================
  async getRandomReplacementMeal(
    typeId: number,
    excludeMealId?: number,
    userId?: number,
  ): Promise<Omit<DraftPlan, 'date'>> {
    // Use cached, preference-filtered meal list, then filter excludeMealId in memory.
    // Resolved once here: the same preferences filter the pool and weight the pick.
    const exclusions = await this.preferenceService.resolveExclusions(
      userId ?? 0,
    );
    const eligible = await this.getEligibleMealsByType(
      typeId,
      userId ?? 0,
      exclusions,
    );

    // Nothing fits at all → the no-match slot
    if (eligible.length === 0) {
      return { typeId, mealId: null, noMatch: true };
    }

    const meals = excludeMealId
      ? eligible.filter((m) => m.id !== excludeMealId)
      : eligible;

    // The current meal is the only one that fits: keep it (the client shows
    // an error and leaves the card as is) instead of emptying a valid slot
    if (meals.length === 0) {
      throw new BadRequestException(
        `No other meals available for type ${typeId}`,
      );
    }

    const randomMeal = pickWeighted(meals, (m) =>
      mealWeight(m, exclusions.lovedCuisines),
    );
    return this.toDraftPlan(randomMeal, typeId);
  }

  // ================================
  // Upsert Single Slot (write)
  // ================================
  async upsertSlot(userId: number, dto: UpsertSlotDTO): Promise<DraftPlan> {
    const { date, typeId, mealId } = dto;

    const type = await this.typeRepo.findOne({ where: { id: typeId } });
    if (!type) {
      throw new NotFoundException(`type id ${typeId} 不存在`);
    }

    // Visibility only (system or own). Preference filtering is intentionally
    // skipped so Undo can restore a meal that was just un-hidden.
    const meal = await this.mealRepo.findOne({
      where: { id: mealId },
      relations: { types: true, ingredients: true, creator: true },
    });
    if (!meal || (meal.creator && meal.creator.id !== userId)) {
      throw new NotFoundException(`meal id ${mealId} 不存在`);
    }

    if (!meal.types.some((t) => t.id === type.id)) {
      throw new BadRequestException(
        `Meal "${meal.name}" not allowed for type "${type.name}"`,
      );
    }

    const existing = await this.planRepo.findOne({
      where: { date, user: { id: userId }, type: { id: type.id } },
    });
    // A direct write to a slot makes it a normal plan (unlocks a prep lunch)
    if (existing) {
      existing.meal = meal;
      existing.locked = false;
      await this.planRepo.save(existing);
    } else {
      await this.planRepo.save(
        this.planRepo.create({
          date,
          user: { id: userId } as UserEntity,
          type,
          meal,
          locked: false,
        }),
      );
    }

    return { date, ...this.toDraftPlan(meal, type.id) };
  }

  /**
   * Swap out saved plans (today or later) whose meal no longer fits the user's
   * preferences. Plan writes go through the caller's transaction `manager`.
   * `clientToday` is the browser's local date (see `resolveSyncToday`).
   */
  async replaceConflictingSavedPlans(
    userId: number,
    exclusions: MealExclusions,
    manager: EntityManager,
    clientToday?: string,
  ): Promise<SyncResult> {
    const today = resolveSyncToday(clientToday);
    const plans = await manager.getRepository(PlanEntity).find({
      // locked = confirmed prep lunch: never swapped by a preference change
      where: {
        user: { id: userId },
        date: MoreThanOrEqual(today),
        locked: false,
      },
      relations: { meal: { ingredients: true }, type: true },
      order: { date: 'ASC', type: { id: 'ASC' } },
    });

    const usedByDate = new Map<string, Set<number>>();
    for (const plan of plans) {
      if (!usedByDate.has(plan.date)) usedByDate.set(plan.date, new Set());
      usedByDate.get(plan.date)!.add(plan.meal.id);
    }

    const poolByType = new Map<number, MealEntity[]>();
    const replacements: SlotReplacement[] = [];
    let replacedPlans = 0;
    let removedPlans = 0;

    for (const plan of plans) {
      if (isMealEligible(plan.meal, exclusions)) continue;

      const typeId = plan.type.id;
      if (!poolByType.has(typeId)) {
        poolByType.set(
          typeId,
          await this.getEligibleMealsByType(typeId, userId, exclusions),
        );
      }
      const pool = poolByType.get(typeId)!;
      const base = {
        planId: plan.id,
        date: plan.date,
        typeId,
        previousMealId: plan.meal.id,
      };

      if (pool.length === 0) {
        await manager.remove(plan);
        removedPlans++;
        replacements.push({ ...base, newMeal: null });
        continue;
      }

      const used = usedByDate.get(plan.date)!;
      const fresh = pool.filter((m) => !used.has(m.id));
      const candidates = fresh.length > 0 ? fresh : pool;
      const pick = pickWeighted(candidates, (m) =>
        mealWeight(m, exclusions.lovedCuisines),
      );

      used.add(pick.id);
      plan.meal = pick;
      await manager.save(plan);
      replacedPlans++;
      replacements.push({
        ...base,
        newMeal: { date: plan.date, ...this.toDraftPlan(pick, typeId) },
      });
    }

    return { replacedPlans, removedPlans, replacements };
  }

  async commitWeeklyPlans(
    userId: number,
    dto: WeeklyCommitDTO,
    isAdmin = false,
  ) {
    const { plans } = dto;
    if (!plans || plans.length === 0) {
      throw new BadRequestException('No weekly plans provided');
    }

    return await this.dataSource.transaction(async (manager) => {
      /** =========================
     * 1. Resolve user
     ========================= */
      const currUserId = userId ?? plans[0].userId;
      const user = await manager.findOne(UserEntity, {
        where: { id: currUserId },
      });
      if (!user) {
        throw new BadRequestException(`User ${userId} not found`);
      }

      /** =========================
     * 2. Resolve date range
     ========================= */
      const dates = plans.map((p) => p.date).sort();
      if (dto.startDate) dates.push(dto.startDate);
      if (dto.endDate) dates.push(dto.endDate);
      dates.sort();
      const startDate = dates[0];
      const endDate = dates[dates.length - 1];

      /** =========================
     * 3. Resolve locked (prep) slots (only admins have them)
     ========================= */
      const lockedPlans = isAdmin
        ? await manager.find(PlanEntity, {
            where: {
              user: { id: userId },
              locked: true,
              date: Between(startDate, endDate),
            },
            relations: { type: true, meal: true },
          })
        : [];
      const slotKey = (date: string, typeId: number) => `${date}|${typeId}`;
      const lockedBySlot = new Map(
        lockedPlans.map((p) => [slotKey(p.date, p.type.id), p]),
      );
      const unlockedIds: number[] = [];
      let toInsert = plans.filter((p) => {
        const locked = lockedBySlot.get(slotKey(p.date, p.typeId));
        if (!locked) return true;
        if (locked.meal.id === p.mealId) return false; // unchanged: keep row
        unlockedIds.push(locked.id); // changed: becomes a normal plan
        return true;
      });

      /** =========================
     * 4. Admin: no Mon–Fri breakfast in an "on" prep week
     ========================= */
      if (isAdmin) {
        const isPrepWeekday = (date: string) =>
          prepWeekdays(weekStartOf(date)).includes(date);
        const weekStarts = [
          ...new Set(
            toInsert
              .filter(
                (p) => p.typeId === BREAKFAST_TYPE_ID && isPrepWeekday(p.date),
              )
              .map((p) => weekStartOf(p.date)),
          ),
        ];
        if (weekStarts.length > 0) {
          const states = await this.mealPrepService.getStates(
            userId,
            weekStarts,
            manager,
          );
          toInsert = toInsert.filter(
            (p) =>
              !(
                p.typeId === BREAKFAST_TYPE_ID &&
                isPrepWeekday(p.date) &&
                states.get(weekStartOf(p.date))?.enabled
              ),
          );
        }
      }

      /** =========================
     * 5. Replace-week (delete old, keep locked)
     ========================= */
      await manager
        .createQueryBuilder()
        .delete()
        .from(PlanEntity)
        .where('user_id = :userId', { userId })
        .andWhere('date BETWEEN :start AND :end', {
          start: startDate,
          end: endDate,
        })
        .andWhere('locked = false')
        .execute();
      if (unlockedIds.length > 0) {
        await manager.delete(PlanEntity, unlockedIds);
      }

      /** =========================
     * 6. Preload types & meals
     ========================= */
      const typeIds = [...new Set(toInsert.map((p) => p.typeId))];
      const mealIds = [...new Set(toInsert.map((p) => p.mealId))];

      // an empty where would match every row
      const types =
        typeIds.length > 0
          ? await manager.find(TypeEntity, {
              where: typeIds.map((id) => ({ id })),
            })
          : [];

      const meals =
        mealIds.length > 0
          ? await manager.find(MealEntity, {
              where: mealIds.map((id) => ({ id })),
              relations: { types: true },
            })
          : [];

      const typeMap = new Map(types.map((t) => [t.id, t]));
      const mealMap = new Map(meals.map((m) => [m.id, m]));

      /** =========================
     * 7. Build Plan entities
     ========================= */
      const entities: PlanEntity[] = [];

      for (const p of toInsert) {
        const type = typeMap.get(p.typeId);
        const meal = mealMap.get(p.mealId);

        if (!type || !meal) {
          throw new BadRequestException(
            `Invalid typeId or mealId (${p.typeId}, ${p.mealId})`,
          );
        }

        // restriction check
        const allowed = meal.types.some((t) => t.id === type.id);
        if (!allowed) {
          throw new BadRequestException(
            `Meal "${meal.name}" not allowed for type "${type.name}"`,
          );
        }

        entities.push(
          manager.create(PlanEntity, {
            date: p.date,
            user,
            type,
            meal,
            locked: false,
          }),
        );
      }

      /** =========================
     * 8. Bulk save
     ========================= */
      await manager.save(entities);

      /** =========================
     * 9. Fetch saved plans (for UI)
     ========================= */
      const savedPlans = await manager
        .createQueryBuilder(PlanEntity, 'plan')
        .leftJoinAndSelect('plan.type', 'type')
        .leftJoinAndSelect('plan.meal', 'meal')
        .leftJoinAndSelect('meal.ingredients', 'ingredients') //也就是plan.meal.ingredients
        .where('plan.user_id = :userId', { userId })
        .andWhere('plan.date BETWEEN :start AND :end', {
          start: startDate,
          end: endDate,
        })
        .orderBy('plan.date', 'ASC')
        .addOrderBy('type.id', 'ASC')
        .getMany();

      return {
        count: entities.length,
        plans: savedPlans,
        startDate,
        endDate,
      };
    });
  }
}
