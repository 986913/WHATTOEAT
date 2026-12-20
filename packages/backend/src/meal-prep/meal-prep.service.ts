import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, Repository } from 'typeorm';
import { MealEntity } from 'src/meal/entities/meal.entity';
import { Cuisine } from 'src/preference/preference.constants';
import { PreferenceService } from 'src/preference/preference.service';
import { filterEligible } from 'src/preference/preference.rules';
import { MealPrepWeekEntity } from './entities/meal-prep-week.entity';
import { avoidWindowStart, pickPrepMeal } from './meal-prep.rules';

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
}
