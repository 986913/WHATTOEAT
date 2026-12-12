import { Entity, PrimaryColumn, ManyToOne, JoinColumn } from 'typeorm';
import { FoodTag } from '../preference.constants';
import { UserPreferenceEntity } from './user-preference.entity';

@Entity('user_preferences_avoid_tags')
export class PreferenceAvoidTagEntity {
  @PrimaryColumn()
  preferenceId: number;

  @PrimaryColumn({ type: 'enum', enum: FoodTag })
  tag: FoodTag;

  @ManyToOne(() => UserPreferenceEntity, (p) => p.avoidTagLinks, {
    onDelete: 'CASCADE',
    orphanedRowAction: 'delete',
  })
  @JoinColumn({ name: 'preferenceId' })
  preference: UserPreferenceEntity;
}
