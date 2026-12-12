import { Injectable } from '@nestjs/common';
import { Repository } from 'typeorm';
import { InjectRepository } from '@nestjs/typeorm';
import { IngredientEntity } from './entities/ingredient.entity';
import { IngredientTagEntity } from './entities/ingredient-tag.entity';
import { CreateIngredientDTO } from './dto/create-ingredient.dto';
import { UpdateIngredientDTO } from './dto/update-ingredient.dto';
import { SlackService } from 'src/slack/slack.service';
import { FoodTag } from 'src/preference/preference.constants';

export type IngredientView = {
  id: number;
  name: string;
  tags: FoodTag[];
  reviewedAt: Date | null;
};

export type IngredientActor = {
  userId: number;
  username: string;
  isAdmin: boolean;
};

const toView = (i: IngredientEntity): IngredientView => ({
  id: i.id,
  name: i.name,
  tags: (i.tagLinks ?? []).map((l) => l.tag),
  reviewedAt: i.reviewedAt ?? null,
});

// ingredientId (when known) completes the composite PK so TypeORM matches
// retained tags to existing rows instead of insert + orphan-delete churn
const toLinks = (
  tags: FoodTag[],
  ingredientId?: number,
): IngredientTagEntity[] =>
  [...new Set(tags)].map(
    (tag) => ({ tag, ingredientId }) as IngredientTagEntity,
  );

@Injectable()
export class IngredientService {
  constructor(
    @InjectRepository(IngredientEntity)
    private ingredientRepo: Repository<IngredientEntity>,
    private readonly slackService: SlackService,
  ) {}

  async findAll(): Promise<IngredientView[]> {
    const rows = await this.ingredientRepo.find({
      relations: { tagLinks: true },
    });
    return rows.map(toView);
  }

  async create(
    dto: CreateIngredientDTO,
    actor: IngredientActor,
  ): Promise<IngredientView> {
    const normalized = dto.name.trim().toLowerCase();
    const existing = await this.ingredientRepo
      .createQueryBuilder('ing')
      .leftJoinAndSelect('ing.tagLinks', 'tagLinks')
      .where('LOWER(ing.name) = :name', { name: normalized })
      .getOne();

    if (existing) return toView(existing);

    const name = dto.name.trim();
    // Only admins can tag/approve; everyone else lands in the review queue
    const ingredient = this.ingredientRepo.create({
      name,
      tagLinks: actor.isAdmin ? toLinks(dto.tags ?? []) : [],
      reviewedAt: actor.isAdmin ? new Date() : null,
    });

    const saved = await this.ingredientRepo.save(ingredient);

    if (!actor.isAdmin) {
      this.slackService.notify(
        `New ingredient needs review: "${name}" (by ${actor.username})`,
      );
    }
    return toView(saved);
  }

  async update(id: number, dto: UpdateIngredientDTO): Promise<IngredientView> {
    const ingredient = await this.ingredientRepo.findOne({
      where: { id },
      relations: { tagLinks: true },
    });
    if (!ingredient) throw new Error('Ingredient not found');

    ingredient.name = dto.name.trim();
    if (dto.tags) ingredient.tagLinks = toLinks(dto.tags, id);
    ingredient.reviewedAt = new Date();
    return toView(await this.ingredientRepo.save(ingredient));
  }

  async remove(id: number) {
    return this.ingredientRepo.delete(id);
  }
}
