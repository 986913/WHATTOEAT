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
import { MealEntity } from 'src/meal/entities/meal.entity';
import { DietType } from '../preference.constants';
import { PreferenceAvoidTagEntity } from './preference-avoid-tag.entity';
import { PreferenceCuisineEntity } from './preference-cuisine.entity';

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

  @OneToMany(() => PreferenceCuisineEntity, (l) => l.preference, {
    cascade: true,
  })
  cuisineLinks: PreferenceCuisineEntity[];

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
