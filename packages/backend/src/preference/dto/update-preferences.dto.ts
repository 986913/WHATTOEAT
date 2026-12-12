import { IsArray, IsBoolean, IsEnum, IsInt, IsOptional } from 'class-validator';
import { DietType, FoodTag } from '../preference.constants';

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
}
