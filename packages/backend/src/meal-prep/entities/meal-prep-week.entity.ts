import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { UserEntity } from '../../user/entities/user.entity';
import { MealEntity } from '../../meal/entities/meal.entity';

/**
 * One row per (user, prep week). Admin-only feature.
 * No row = week is on with no dish; enabled=false = week is off (no prep this week).
 */
@Index(['user', 'weekStart'], { unique: true })
@Entity('meal_prep_weeks')
export class MealPrepWeekEntity {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => UserEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: UserEntity;

  // the Monday of the prep week, YYYY-MM-DD
  @Column({ name: 'week_start', type: 'date' })
  weekStart: string;

  @Column({ type: 'boolean', default: true })
  enabled: boolean;

  // null = no dish picked yet; the dish survives deletion as "no dish"
  @ManyToOne(() => MealEntity, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'meal_id' })
  meal: MealEntity | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
