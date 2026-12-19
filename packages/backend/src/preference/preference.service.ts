import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, Repository } from 'typeorm';
import { IngredientTagEntity } from 'src/ingredient/entities/ingredient-tag.entity';
import { MealEntity } from 'src/meal/entities/meal.entity';
import { UserEntity } from 'src/user/entities/user.entity';
import { UserPreferenceEntity } from './entities/user-preference.entity';
import { PreferenceAvoidTagEntity } from './entities/preference-avoid-tag.entity';
import { UpdatePreferencesDTO } from './dto/update-preferences.dto';
import { PreferenceCuisineEntity } from './entities/preference-cuisine.entity';
import {
  CUISINE_COPY,
  CUISINE_ORDER,
  Cuisine,
  CuisineLevel,
  DIET_COPY,
  DietType,
  FoodTag,
  LISTED_CUISINES,
  TAG_COPY,
  TAG_ORDER,
} from './preference.constants';
import {
  excludedTagsFor,
  MealExclusions,
  PromptConstraints,
} from './preference.rules';

export type CuisinePref = { cuisine: Cuisine; level: CuisineLevel };

export type PreferencesView = {
  dietType: DietType;
  avoidTags: FoodTag[];
  /** Love / Never only, in display order; Okay cuisines are absent */
  cuisines: CuisinePref[];
  hiddenMeals: { id: number; name: string; imageUrl: string }[];
  onboardingCompletedAt: Date | null;
};

export type PreferenceOptionsView = {
  dietTypes: {
    value: DietType;
    emoji: string;
    label: string;
    caption: string;
    excludedTags: FoodTag[];
  }[];
  tags: { value: FoodTag; emoji: string; label: string }[];
  cuisines: { value: Cuisine; emoji: string; label: string }[];
};

export type ExclusionInput = {
  dietType: DietType;
  avoidTags: FoodTag[];
  hiddenMealIds: number[];
  /** Absent = none (preview-count for onboarding sends none) */
  cuisines?: CuisinePref[];
};

const RELATIONS = {
  avoidTagLinks: true,
  cuisineLinks: true,
  hiddenMeals: true,
} as const;

const toView = (p: UserPreferenceEntity | null): PreferencesView => {
  if (!p) {
    return {
      dietType: DietType.NONE,
      avoidTags: [],
      cuisines: [],
      hiddenMeals: [],
      onboardingCompletedAt: null,
    };
  }
  const tags = new Set((p.avoidTagLinks ?? []).map((l) => l.tag));
  const levels = new Map(
    (p.cuisineLinks ?? []).map((l) => [l.cuisine, l.level] as const),
  );
  return {
    dietType: p.dietType,
    avoidTags: TAG_ORDER.filter((t) => tags.has(t)),
    cuisines: CUISINE_ORDER.filter((c) => levels.has(c)).map((cuisine) => ({
      cuisine,
      level: levels.get(cuisine)!,
    })),
    hiddenMeals: (p.hiddenMeals ?? []).map((m) => ({
      id: m.id,
      name: m.name,
      imageUrl: m.imageUrl,
    })),
    onboardingCompletedAt: p.onboardingCompletedAt ?? null,
  };
};

@Injectable()
export class PreferenceService {
  constructor(
    @InjectRepository(UserPreferenceEntity)
    private prefRepo: Repository<UserPreferenceEntity>,
    @InjectRepository(MealEntity)
    private mealRepo: Repository<MealEntity>,
    @InjectRepository(IngredientTagEntity)
    private tagRepo: Repository<IngredientTagEntity>,
  ) {}

  // With a manager, every query joins the caller's transaction
  private prefs(m?: EntityManager) {
    return m ? m.getRepository(UserPreferenceEntity) : this.prefRepo;
  }
  private meals(m?: EntityManager) {
    return m ? m.getRepository(MealEntity) : this.mealRepo;
  }
  private tags(m?: EntityManager) {
    return m ? m.getRepository(IngredientTagEntity) : this.tagRepo;
  }

  getOptions(): PreferenceOptionsView {
    return {
      dietTypes: Object.values(DietType).map((value) => ({
        value,
        ...DIET_COPY[value],
        excludedTags: excludedTagsFor(value, []),
      })),
      tags: TAG_ORDER.map((value) => ({ value, ...TAG_COPY[value] })),
      cuisines: LISTED_CUISINES.map((value) => ({
        value,
        ...CUISINE_COPY[value],
      })),
    };
  }

  private findRow(userId: number, m?: EntityManager) {
    return this.prefs(m).findOne({
      where: { user: { id: userId } },
      relations: RELATIONS,
    });
  }

  private newRow(userId: number): UserPreferenceEntity {
    return Object.assign(new UserPreferenceEntity(), {
      user: { id: userId } as UserEntity,
      dietType: DietType.NONE,
      avoidTagLinks: [],
      cuisineLinks: [],
      hiddenMeals: [],
      onboardingCompletedAt: null,
    });
  }

  async getMine(
    userId: number,
    manager?: EntityManager,
  ): Promise<PreferencesView> {
    return toView(await this.findRow(userId, manager));
  }

  async upsert(
    userId: number,
    dto: UpdatePreferencesDTO,
    manager?: EntityManager,
  ): Promise<PreferencesView> {
    const row = (await this.findRow(userId, manager)) ?? this.newRow(userId);
    row.dietType = dto.dietType;
    // preferenceId (when known) completes the composite PK so retained tags
    // match existing rows instead of insert + orphan-delete churn
    row.avoidTagLinks = [...new Set(dto.avoidTags)].map(
      (tag) => ({ tag, preferenceId: row.id }) as PreferenceAvoidTagEntity,
    );
    // Absent = unchanged: onboarding saves diet and tags without cuisines
    if (dto.cuisines !== undefined) {
      row.cuisineLinks = dto.cuisines.map(
        ({ cuisine, level }) =>
          ({ cuisine, level, preferenceId: row.id }) as PreferenceCuisineEntity,
      );
    }
    if (dto.completeOnboarding && !row.onboardingCompletedAt) {
      row.onboardingCompletedAt = new Date();
    }
    return toView(await this.prefs(manager).save(row));
  }

  async hideMeal(
    userId: number,
    mealId: number,
    manager?: EntityManager,
  ): Promise<PreferencesView> {
    const meal = await this.meals(manager).findOne({
      where: { id: mealId },
      relations: { creator: true },
    });
    if (!meal || (meal.creator && meal.creator.id !== userId)) {
      throw new NotFoundException(`Meal ${mealId} not found`);
    }
    const row = (await this.findRow(userId, manager)) ?? this.newRow(userId);
    if (!row.hiddenMeals.some((m) => m.id === mealId)) {
      row.hiddenMeals = [...row.hiddenMeals, meal];
      await this.prefs(manager).save(row);
    }
    return toView(row);
  }

  async unhideMeal(userId: number, mealId: number): Promise<PreferencesView> {
    const row = await this.findRow(userId);
    if (!row) return toView(null);
    if (row.hiddenMeals.some((m) => m.id === mealId)) {
      row.hiddenMeals = row.hiddenMeals.filter((m) => m.id !== mealId);
      await this.prefs().save(row);
    }
    return toView(row);
  }

  async exclusionsFor(
    input: ExclusionInput,
    manager?: EntityManager,
  ): Promise<MealExclusions> {
    const excludedIngredientIds = new Set<number>();
    const tags = excludedTagsFor(input.dietType, input.avoidTags);
    if (tags.length > 0) {
      const rows = await this.tags(manager).find({
        where: { tag: In(tags) },
      });
      rows.forEach((r) => excludedIngredientIds.add(r.ingredientId));
    }
    const cuisines = input.cuisines ?? [];
    const withLevel = (level: CuisineLevel) =>
      new Set(cuisines.filter((c) => c.level === level).map((c) => c.cuisine));
    return {
      excludedIngredientIds,
      hiddenMealIds: new Set(input.hiddenMealIds),
      neverCuisines: withLevel(CuisineLevel.NEVER),
      lovedCuisines: withLevel(CuisineLevel.LOVE),
    };
  }

  async resolveExclusions(
    userId: number,
    manager?: EntityManager,
  ): Promise<MealExclusions> {
    const view = await this.getMine(userId, manager);
    return this.exclusionsFor(
      {
        dietType: view.dietType,
        avoidTags: view.avoidTags,
        hiddenMealIds: view.hiddenMeals.map((m) => m.id),
        cuisines: view.cuisines,
      },
      manager,
    );
  }

  async describeForPrompt(userId: number): Promise<PromptConstraints | null> {
    const view = await this.getMine(userId);
    if (
      view.dietType === DietType.NONE &&
      view.avoidTags.length === 0 &&
      view.cuisines.length === 0
    ) {
      return null;
    }
    const lower = (tag: FoodTag) => TAG_COPY[tag].label.toLowerCase();
    const cuisineLabels = (level: CuisineLevel) =>
      view.cuisines
        .filter((c) => c.level === level)
        .map((c) => CUISINE_COPY[c.cuisine].label);
    return {
      dietLabel:
        view.dietType === DietType.NONE ? null : DIET_COPY[view.dietType].label,
      dietExcludedTagLabels: excludedTagsFor(view.dietType, []).map(lower),
      avoidLabels: view.avoidTags.map(lower),
      neverCuisineLabels: cuisineLabels(CuisineLevel.NEVER),
      lovedCuisineLabels: cuisineLabels(CuisineLevel.LOVE),
    };
  }
}
