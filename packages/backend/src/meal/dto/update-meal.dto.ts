import { MealType } from 'src/type/entities/type.entity';
import {
  IsOptional,
  IsString,
  IsNotEmpty,
  IsUrl,
  IsArray,
  ArrayUnique,
  IsEnum,
  IsBoolean,
  IsInt,
  ValidateIf,
} from 'class-validator';
import { isLinkGiven } from './link';
import { Type } from 'class-transformer';
import { Cuisine } from 'src/preference/preference.constants';

export class UpdateMealDTO {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  name?: string;

  @ValidateIf(isLinkGiven)
  @IsUrl()
  videoUrl?: string;

  @ValidateIf(isLinkGiven)
  @IsUrl()
  imageUrl?: string;

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsEnum(MealType, {
    each: true,
    message: `type must be one of: ${Object.values(MealType).join(', ')}`,
  })
  types?: MealType[];

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @Type(() => Number)
  @IsInt({ each: true, message: 'Each ingredientId must be an integer' })
  ingredientIds?: number[];

  // Optional; null = not classified (treated as Okay by every filter)
  @IsOptional()
  @IsEnum(Cuisine)
  cuisine?: Cuisine | null;

  // Admin-only marker: suitable for Sunday meal prep (ignored for non-admins)
  @IsOptional()
  @IsBoolean()
  mealPrep?: boolean;
}
