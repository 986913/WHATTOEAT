import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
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
    return this.dataSource.transaction(async (manager) => {
      const preferences = await this.preferenceService.upsert(
        userId,
        dto,
        manager,
      );
      const sync = await this.resync(userId, manager);
      return { preferences, sync };
    });
  }

  hide(
    userId: number,
    mealId: number,
  ): Promise<{ preferences: PreferencesView; sync: SyncResult }> {
    return this.dataSource.transaction(async (manager) => {
      const preferences = await this.preferenceService.hideMeal(
        userId,
        mealId,
        manager,
      );
      const sync = await this.resync(userId, manager);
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

  private async resync(
    userId: number,
    manager: Parameters<PreferenceService['resolveExclusions']>[1],
  ): Promise<SyncResult> {
    const exclusions = await this.preferenceService.resolveExclusions(
      userId,
      manager,
    );
    return this.planService.replaceConflictingSavedPlans(
      userId,
      exclusions,
      manager!,
    );
  }
}
