import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, Repository } from 'typeorm';
import { ConfigEnum } from 'src/enum/config.enum';
import { IngredientEntity } from 'src/ingredient/entities/ingredient.entity';
import { IngredientTagEntity } from 'src/ingredient/entities/ingredient-tag.entity';
import { MealEntity } from 'src/meal/entities/meal.entity';
import { UserEntity } from 'src/user/entities/user.entity';
import { UserPreferenceEntity } from './entities/user-preference.entity';
import { PreferenceAvoidTagEntity } from './entities/preference-avoid-tag.entity';
import { UpdatePreferencesDTO } from './dto/update-preferences.dto';
import {
  DIET_COPY,
  DietType,
  FoodTag,
  TAG_COPY,
  TAG_ORDER,
} from './preference.constants';
import {
  EMPTY_EXCLUSIONS,
  excludedTagsFor,
  MealExclusions,
  PromptConstraints,
} from './preference.rules';

export type PreferencesView = {
  dietType: DietType;
  avoidTags: FoodTag[];
  avoidIngredients: { id: number; name: string }[];
  hiddenMeals: { id: number; name: string; imageUrl: string }[];
  onboardingCompletedAt: Date | null;
};

export type PreferenceOptionsView = {
  enabled: boolean;
  dietTypes: {
    value: DietType;
    emoji: string;
    label: string;
    caption: string;
    excludedTags: FoodTag[];
  }[];
  tags: { value: FoodTag; emoji: string; label: string }[];
};

export type ExclusionInput = {
  dietType: DietType;
  avoidTags: FoodTag[];
  avoidIngredientIds: number[];
  hiddenMealIds: number[];
};

const RELATIONS = {
  avoidTagLinks: true,
  avoidIngredients: true,
  hiddenMeals: true,
} as const;

const toView = (p: UserPreferenceEntity | null): PreferencesView => {
  if (!p) {
    return {
      dietType: DietType.NONE,
      avoidTags: [],
      avoidIngredients: [],
      hiddenMeals: [],
      onboardingCompletedAt: null,
    };
  }
  const tags = new Set((p.avoidTagLinks ?? []).map((l) => l.tag));
  return {
    dietType: p.dietType,
    avoidTags: TAG_ORDER.filter((t) => tags.has(t)),
    avoidIngredients: (p.avoidIngredients ?? []).map((i) => ({
      id: i.id,
      name: i.name,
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
    @InjectRepository(IngredientEntity)
    private ingredientRepo: Repository<IngredientEntity>,
    @InjectRepository(MealEntity)
    private mealRepo: Repository<MealEntity>,
    @InjectRepository(IngredientTagEntity)
    private tagRepo: Repository<IngredientTagEntity>,
    private readonly configService: ConfigService,
  ) {}

  // With a manager, every query joins the caller's transaction
  private prefs(m?: EntityManager) {
    return m ? m.getRepository(UserPreferenceEntity) : this.prefRepo;
  }
  private ingredients(m?: EntityManager) {
    return m ? m.getRepository(IngredientEntity) : this.ingredientRepo;
  }
  private meals(m?: EntityManager) {
    return m ? m.getRepository(MealEntity) : this.mealRepo;
  }
  private tags(m?: EntityManager) {
    return m ? m.getRepository(IngredientTagEntity) : this.tagRepo;
  }

  isEnabled(): boolean {
    const v: unknown = this.configService.get(ConfigEnum.PREFERENCES_ENABLED);
    return v === true || v === 'true';
  }

  getOptions(): PreferenceOptionsView {
    return {
      enabled: this.isEnabled(),
      dietTypes: Object.values(DietType).map((value) => ({
        value,
        ...DIET_COPY[value],
        excludedTags: excludedTagsFor(value, []),
      })),
      tags: TAG_ORDER.map((value) => ({ value, ...TAG_COPY[value] })),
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
      avoidIngredients: [],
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
    const ids = [...new Set(dto.avoidIngredientIds)];
    const found = ids.length
      ? await this.ingredients(manager).find({ where: { id: In(ids) } })
      : [];
    const foundIds = new Set(found.map((i) => i.id));
    const unknown = ids.filter((id) => !foundIds.has(id));
    if (unknown.length > 0) {
      throw new BadRequestException(
        `Unknown ingredient ids: ${unknown.join(', ')}`,
      );
    }

    const row =
      (await this.findRow(userId, manager)) ?? this.newRow(userId);
    row.dietType = dto.dietType;
    // preferenceId (when known) completes the composite PK so retained tags
    // match existing rows instead of insert + orphan-delete churn
    row.avoidTagLinks = [...new Set(dto.avoidTags)].map(
      (tag) => ({ tag, preferenceId: row.id }) as PreferenceAvoidTagEntity,
    );
    row.avoidIngredients = found;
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
    const row =
      (await this.findRow(userId, manager)) ?? this.newRow(userId);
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
    if (!this.isEnabled()) return EMPTY_EXCLUSIONS;
    const excludedIngredientIds = new Set<number>(input.avoidIngredientIds);
    const tags = excludedTagsFor(input.dietType, input.avoidTags);
    if (tags.length > 0) {
      const rows = await this.tags(manager).find({
        where: { tag: In(tags) },
      });
      rows.forEach((r) => excludedIngredientIds.add(r.ingredientId));
    }
    return {
      excludedIngredientIds,
      hiddenMealIds: new Set(input.hiddenMealIds),
    };
  }

  async resolveExclusions(
    userId: number,
    manager?: EntityManager,
  ): Promise<MealExclusions> {
    if (!this.isEnabled()) return EMPTY_EXCLUSIONS;
    const view = await this.getMine(userId, manager);
    return this.exclusionsFor(
      {
        dietType: view.dietType,
        avoidTags: view.avoidTags,
        avoidIngredientIds: view.avoidIngredients.map((i) => i.id),
        hiddenMealIds: view.hiddenMeals.map((m) => m.id),
      },
      manager,
    );
  }

  async describeForPrompt(userId: number): Promise<PromptConstraints | null> {
    if (!this.isEnabled()) return null;
    const view = await this.getMine(userId);
    if (
      view.dietType === DietType.NONE &&
      view.avoidTags.length === 0 &&
      view.avoidIngredients.length === 0
    ) {
      return null;
    }
    const lower = (tag: FoodTag) => TAG_COPY[tag].label.toLowerCase();
    return {
      dietLabel:
        view.dietType === DietType.NONE ? null : DIET_COPY[view.dietType].label,
      dietExcludedTagLabels: excludedTagsFor(view.dietType, []).map(lower),
      avoidLabels: [
        ...view.avoidTags.map(lower),
        ...view.avoidIngredients.map((i) => i.name.toLowerCase()),
      ],
    };
  }
}
