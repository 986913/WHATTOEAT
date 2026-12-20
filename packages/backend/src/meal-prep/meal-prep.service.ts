import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { MealEntity } from 'src/meal/entities/meal.entity';
import { PlanEntity } from 'src/plan/entities/plan.entity';
import { resolveSyncToday } from 'src/plan/sync-today';
import { UserEntity } from 'src/user/entities/user.entity';
import { Cuisine } from 'src/preference/preference.constants';
import { PreferenceService } from 'src/preference/preference.service';
import { filterEligible } from 'src/preference/preference.rules';
import { MealPrepWeekEntity } from './entities/meal-prep-week.entity';
import {
  avoidWindowStart,
  pickPrepMeal,
  prepWeekdays,
} from './meal-prep.rules';

const BREAKFAST_TYPE_ID = 1;
const LUNCH_TYPE_ID = 2;

export type PrepMealView = {
  id: number;
  name: string;
  imageUrl: string;
  videoUrl: string;
  cuisine: Cuisine | null;
};

export type PrepWeekState = { enabled: boolean; meal: PrepMealView | null };

export function toPrepMealView(m: MealEntity): PrepMealView {
  return {
    id: m.id,
    name: m.name,
    imageUrl: m.imageUrl,
    videoUrl: m.videoUrl,
    cuisine: m.cuisine ?? null,
  };
}

@Injectable()
export class MealPrepService {
  constructor(
    @InjectRepository(MealPrepWeekEntity)
    private readonly weekRepo: Repository<MealPrepWeekEntity>,
    @InjectRepository(MealEntity)
    private readonly mealRepo: Repository<MealEntity>,
    private readonly preferenceService: PreferenceService,
    private readonly dataSource: DataSource,
  ) {}

  /** Every requested week start is present; a missing row = on, no dish. */
  async getStates(
    userId: number,
    weekStarts: string[],
    manager?: EntityManager,
  ): Promise<Map<string, PrepWeekState>> {
    const states = new Map<string, PrepWeekState>();
    for (const w of weekStarts) states.set(w, { enabled: true, meal: null });
    if (weekStarts.length === 0) return states;

    const repo = manager?.getRepository(MealPrepWeekEntity) ?? this.weekRepo;
    const rows = await repo.find({
      where: { user: { id: userId }, weekStart: In(weekStarts) },
      relations: ['meal'],
    });
    for (const row of rows) {
      states.set(row.weekStart, {
        enabled: row.enabled,
        meal: row.meal ? toPrepMealView(row.meal) : null,
      });
    }
    return states;
  }

  async roll(
    userId: number,
    weekStart: string,
    excludeMealId?: number,
  ): Promise<{ meal: PrepMealView | null }> {
    const exclusions = await this.preferenceService.resolveExclusions(userId);

    const pool = await this.mealRepo
      .createQueryBuilder('meal')
      .leftJoin('meal.creator', 'creator')
      .leftJoinAndSelect('meal.ingredients', 'ingredients')
      .where('meal.meal_prep = 1')
      .andWhere('(meal.creator_id IS NULL OR meal.creator_id = :userId)', {
        userId,
      })
      .select([
        'meal.id',
        'meal.name',
        'meal.imageUrl',
        'meal.videoUrl',
        'meal.cuisine',
        'creator.id',
        'ingredients.id',
      ])
      .getMany();
    const eligible = filterEligible(pool, exclusions);

    const recent = await this.weekRepo
      .createQueryBuilder('w')
      .select('w.meal_id', 'mealId')
      .where('w.user_id = :userId', { userId })
      .andWhere('w.week_start >= :from', { from: avoidWindowStart(weekStart) })
      .andWhere('w.week_start < :to', { to: weekStart })
      .andWhere('w.meal_id IS NOT NULL')
      .getRawMany<{ mealId: number | string }>();
    const recentIds = new Set(recent.map((r) => Number(r.mealId)));

    const picked = pickPrepMeal(
      eligible,
      recentIds,
      excludeMealId,
      exclusions.lovedCuisines,
    );
    return { meal: picked ? toPrepMealView(picked) : null };
  }

  /**
   * Picks `mealId` as the week's dish and writes a locked lunch for every
   * Mon–Fri date >= today, clearing breakfasts and any existing lunch there.
   */
  confirmMeal(
    userId: number,
    weekStart: string,
    mealId: number,
    clientToday?: string,
  ): Promise<PrepWeekState> {
    const today = resolveSyncToday(clientToday);
    return this.dataSource.transaction(async (manager) => {
      await this.lockUser(userId, manager);

      const meal = await manager.findOne(MealEntity, {
        where: { id: mealId },
        // meal_prep is select:false, so it is requested explicitly
        select: {
          id: true,
          name: true,
          imageUrl: true,
          videoUrl: true,
          cuisine: true,
          mealPrep: true,
        },
        relations: { creator: true },
      });
      const visible = !meal?.creator || meal.creator.id === userId;
      if (!meal || !meal.mealPrep || !visible) {
        throw new NotFoundException(`Meal prep dish ${mealId} not found`);
      }

      await this.upsertWeek(userId, weekStart, true, meal, manager);

      const dates = this.futureDates(weekStart, today);
      if (dates.length > 0) {
        await this.deletePlans(
          manager,
          userId,
          dates,
          'type_id IN (:...typeIds)',
          {
            typeIds: [BREAKFAST_TYPE_ID, LUNCH_TYPE_ID],
          },
        );
        for (const date of dates) {
          await manager.save(
            PlanEntity,
            manager.create(PlanEntity, {
              date,
              locked: true,
              user: { id: userId } as UserEntity,
              meal: { id: meal.id } as MealEntity,
              type: { id: LUNCH_TYPE_ID },
            }),
          );
        }
      }
      return (await this.getStates(userId, [weekStart], manager)).get(
        weekStart,
      )!;
    });
  }

  /**
   * Off: drop the week's dish and its locked future lunches.
   * On (only when currently off; a no-op otherwise): drop the future breakfasts / unlocked lunches that a
   * prep week must not carry, so the week is re-planned as prep.
   */
  setEnabled(
    userId: number,
    weekStart: string,
    enabled: boolean,
    clientToday?: string,
  ): Promise<PrepWeekState> {
    const today = resolveSyncToday(clientToday);
    return this.dataSource.transaction(async (manager) => {
      await this.lockUser(userId, manager);
      if (enabled) {
        // Already on (no row, or enabled=true): keep the dish and its locked
        // lunches. Only an off week flips on.
        const existing = await manager.findOne(MealPrepWeekEntity, {
          where: { user: { id: userId }, weekStart },
        });
        if (!existing || existing.enabled) {
          return (await this.getStates(userId, [weekStart], manager)).get(
            weekStart,
          )!;
        }
      }
      await this.upsertWeek(userId, weekStart, enabled, null, manager);

      const dates = this.futureDates(weekStart, today);
      if (dates.length > 0) {
        if (enabled) {
          await this.deletePlans(
            manager,
            userId,
            dates,
            `(type_id = ${BREAKFAST_TYPE_ID} OR (type_id = ${LUNCH_TYPE_ID} AND locked = false))`,
          );
        } else {
          await this.deletePlans(
            manager,
            userId,
            dates,
            'type_id = :typeId AND locked = :locked',
            { typeId: LUNCH_TYPE_ID, locked: true },
          );
        }
      }
      return (await this.getStates(userId, [weekStart], manager)).get(
        weekStart,
      )!;
    });
  }

  private futureDates(weekStart: string, today: string): string[] {
    return prepWeekdays(weekStart).filter((d) => d >= today);
  }

  private async deletePlans(
    manager: EntityManager,
    userId: number,
    dates: string[],
    condition: string,
    params: Record<string, unknown> = {},
  ) {
    await manager
      .createQueryBuilder()
      .delete()
      .from(PlanEntity)
      .where('user_id = :userId', { userId })
      .andWhere('date IN (:...dates)', { dates })
      .andWhere(condition, params)
      .execute();
  }

  private async upsertWeek(
    userId: number,
    weekStart: string,
    enabled: boolean,
    meal: MealEntity | null,
    manager: EntityManager,
  ) {
    const existing = await manager.findOne(MealPrepWeekEntity, {
      where: { user: { id: userId }, weekStart },
    });
    await manager.save(
      MealPrepWeekEntity,
      manager.create(MealPrepWeekEntity, {
        ...(existing ? { id: existing.id } : {}),
        user: { id: userId } as UserEntity,
        weekStart,
        enabled,
        meal: meal ? ({ id: meal.id } as MealEntity) : null,
      }),
    );
  }

  /** `SELECT … FOR UPDATE` on the user row serializes one user's prep writes. */
  private async lockUser(userId: number, manager: EntityManager) {
    const user = await manager.findOne(UserEntity, {
      select: { id: true },
      where: { id: userId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!user) throw new NotFoundException(`User ${userId} not found`);
  }
}
