import { Entity, PrimaryColumn, ManyToOne, JoinColumn } from 'typeorm';
import { FoodTag } from 'src/preference/preference.constants';
import { IngredientEntity } from './ingredient.entity';

@Entity('ingredients_tags')
export class IngredientTagEntity {
  @PrimaryColumn()
  ingredientId: number;

  @PrimaryColumn({ type: 'enum', enum: FoodTag })
  tag: FoodTag;

  @ManyToOne(() => IngredientEntity, (i) => i.tagLinks, {
    onDelete: 'CASCADE',
    orphanedRowAction: 'delete',
  })
  @JoinColumn({ name: 'ingredientId' })
  ingredient: IngredientEntity;
}
