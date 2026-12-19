import { Entity, PrimaryColumn, Column, ManyToOne, JoinColumn } from 'typeorm';
import { Cuisine, CuisineLevel } from '../preference.constants';
import { UserPreferenceEntity } from './user-preference.entity';

/** Love / Never per cuisine. "Okay" is the absence of a row. */
@Entity('user_preferences_cuisines')
export class PreferenceCuisineEntity {
  @PrimaryColumn()
  preferenceId: number;

  @PrimaryColumn({ type: 'enum', enum: Cuisine })
  cuisine: Cuisine;

  @Column({ type: 'enum', enum: CuisineLevel })
  level: CuisineLevel;

  @ManyToOne(() => UserPreferenceEntity, (p) => p.cuisineLinks, {
    onDelete: 'CASCADE',
    orphanedRowAction: 'delete',
  })
  @JoinColumn({ name: 'preferenceId' })
  preference: UserPreferenceEntity;
}
