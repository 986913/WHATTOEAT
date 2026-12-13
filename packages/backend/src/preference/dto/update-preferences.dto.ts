import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  Matches,
} from 'class-validator';
import { DietType, FoodTag } from '../preference.constants';
import { LOCAL_DATE } from './hide-meal.dto';

export class UpdatePreferencesDTO {
  @IsEnum(DietType)
  dietType: DietType;

  @IsArray()
  @IsEnum(FoodTag, { each: true })
  avoidTags: FoodTag[];

  @IsArray()
  @IsInt({ each: true })
  avoidIngredientIds: number[];

  @IsOptional()
  @IsBoolean()
  completeOnboarding?: boolean;

  /** The browser's local date (YYYY-MM-DD): the saved-plan sync cutoff */
  @IsOptional()
  @Matches(LOCAL_DATE, { message: 'today must be YYYY-MM-DD' })
  today?: string;
}
