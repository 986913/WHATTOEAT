import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { UserEntity } from 'src/user/entities/user.entity';
import { PlanService, SyncResult } from 'src/plan/plan.service';
import { PreferenceService, PreferencesView } from './preference.service';
import { UpdatePreferencesDTO } from './dto/update-preferences.dto';
import { PreviewCountDTO } from './dto/preview-count.dto';

const COUNTED_TYPE_IDS = [1, 2, 3] as const;

/**
 * Writes preferences and re-syncs saved future plans atomically. Lives outside
 * PreferenceModule so the core module never depends on PlanModule.
 */
@Injectable()
export class PreferenceSyncService {
  constructor(
    private dataSource: DataSource,
    private preferenceService: PreferenceService,
    private planService: PlanService,
  ) {}

  update(
    userId: number,
    dto: UpdatePreferencesDTO,
  ): Promise<{ preferences: PreferencesView; sync: SyncResult }> {
    const { today, ...prefs } = dto;
    return this.dataSource.transaction(async (manager) => {
      await this.lockUser(userId, manager);
      const preferences = await this.preferenceService.upsert(
        userId,
        prefs,
        manager,
      );
      const sync = await this.resync(userId, manager, today);
      return { preferences, sync };
    });
  }

  hide(
    userId: number,
    mealId: number,
    today?: string,
  ): Promise<{ preferences: PreferencesView; sync: SyncResult }> {
    return this.dataSource.transaction(async (manager) => {
      await this.lockUser(userId, manager);
      const preferences = await this.preferenceService.hideMeal(
        userId,
        mealId,
        manager,
      );
      const sync = await this.resync(userId, manager, today);
      return { preferences, sync };
    });
  }

  async unhide(
    userId: number,
    mealId: number,
  ): Promise<{ preferences: PreferencesView }> {
    return {
      preferences: await this.preferenceService.unhideMeal(userId, mealId),
    };
  }

  async previewCount(
    userId: number,
    dto: PreviewCountDTO,
  ): Promise<{ total: number; byType: Record<1 | 2 | 3, number> }> {
    const mine = await this.preferenceService.getMine(userId);
    const exclusions = await this.preferenceService.exclusionsFor({
      ...dto,
      hiddenMealIds: mine.hiddenMeals.map((m) => m.id),
    });
    const byType = { 1: 0, 2: 0, 3: 0 };
    const distinct = new Set<number>();
    for (const typeId of COUNTED_TYPE_IDS) {
      const meals = await this.planService.getEligibleMealsByType(
        typeId,
        userId,
        exclusions,
      );
      byType[typeId] = meals.length;
      meals.forEach((m) => distinct.add(m.id));
    }
    return { total: distinct.size, byType };
  }

  /**
   * Serializes one user's preference writes: the first statement of the
   * transaction is `SELECT … FOR UPDATE` on the user's row, so a concurrent
   * update/hide waits for this one to commit and then reads its result (no
   * duplicate-key insert of the preference row or its links, no double
   * resync of the same saved plans).
   */
  private async lockUser(userId: number, manager: EntityManager) {
    const user = await manager.findOne(UserEntity, {
      select: { id: true },
      where: { id: userId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!user) throw new NotFoundException(`User ${userId} not found`);
  }

  private async resync(
    userId: number,
    manager: EntityManager,
    today?: string,
  ): Promise<SyncResult> {
    const exclusions = await this.preferenceService.resolveExclusions(
      userId,
      manager,
    );
    return this.planService.replaceConflictingSavedPlans(
      userId,
      exclusions,
      manager,
      today,
    );
  }
}
