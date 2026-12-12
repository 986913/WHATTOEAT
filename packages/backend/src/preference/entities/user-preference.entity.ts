import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  OneToOne,
  OneToMany,
  ManyToMany,
  JoinColumn,
  JoinTable,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { UserEntity } from 'src/user/entities/user.entity';
import { IngredientEntity } from 'src/ingredient/entities/ingredient.entity';
import { MealEntity } from 'src/meal/entities/meal.entity';
import { DietType } from '../preference.constants';
import { PreferenceAvoidTagEntity } from './preference-avoid-tag.entity';

@Entity('user_preferences')
export class UserPreferenceEntity {
  @PrimaryGeneratedColumn()
  id: number;

  @OneToOne(() => UserEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: UserEntity;

  @Column({ type: 'enum', enum: DietType, default: DietType.NONE })
  dietType: DietType;

  @OneToMany(() => PreferenceAvoidTagEntity, (l) => l.preference, {
    cascade: true,
  })
  avoidTagLinks: PreferenceAvoidTagEntity[];

  @ManyToMany(() => IngredientEntity)
  @JoinTable({
    name: 'user_preferences_avoid_ingredients',
    joinColumn: { name: 'preferenceId' },
    inverseJoinColumn: { name: 'ingredientId' },
  })
  avoidIngredients: IngredientEntity[];

  @ManyToMany(() => MealEntity)
  @JoinTable({
    name: 'user_preferences_hidden_meals',
    joinColumn: { name: 'preferenceId' },
    inverseJoinColumn: { name: 'mealId' },
  })
  hiddenMeals: MealEntity[];

  @Column({ type: 'datetime', nullable: true })
  onboardingCompletedAt: Date | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
