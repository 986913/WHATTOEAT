import { IsArray, IsEnum, IsInt } from 'class-validator';
import { DietType, FoodTag } from '../preference.constants';

export class PreviewCountDTO {
  @IsEnum(DietType)
  dietType: DietType;

  @IsArray()
  @IsEnum(FoodTag, { each: true })
  avoidTags: FoodTag[];

  @IsArray()
  @IsInt({ each: true })
  avoidIngredientIds: number[];
}
