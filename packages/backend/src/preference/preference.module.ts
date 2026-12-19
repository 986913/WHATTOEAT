import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserPreferenceEntity } from './entities/user-preference.entity';
import { PreferenceAvoidTagEntity } from './entities/preference-avoid-tag.entity';
import { PreferenceCuisineEntity } from './entities/preference-cuisine.entity';
import { IngredientTagEntity } from 'src/ingredient/entities/ingredient-tag.entity';
import { MealEntity } from 'src/meal/entities/meal.entity';
import { PreferenceService } from './preference.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      UserPreferenceEntity,
      PreferenceAvoidTagEntity,
      PreferenceCuisineEntity,
      IngredientTagEntity,
      MealEntity,
    ]),
  ],
  providers: [PreferenceService],
  exports: [PreferenceService],
})
export class PreferenceModule {}
