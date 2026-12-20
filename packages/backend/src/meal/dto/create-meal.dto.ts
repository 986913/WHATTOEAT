import { MealType } from '../../type/entities/type.entity';
import {
  IsOptional,
  IsString,
  IsNotEmpty,
  IsUrl,
  IsArray,
  ArrayUnique,
  IsEnum,
  IsBoolean,
  ArrayNotEmpty,
  IsInt,
  ValidateIf,
} from 'class-validator';
import { isLinkGiven } from './link';
import { Type } from 'class-transformer';
import { Cuisine } from 'src/preference/preference.constants';

export class CreateMealDTO {
  @IsNotEmpty()
  @IsString()
  name: string;

  @ValidateIf(isLinkGiven)
  @IsUrl()
  videoUrl?: string;

  @ValidateIf(isLinkGiven)
  @IsUrl()
  imageUrl?: string;

  // types 必须是非空数组，且数组每个元素必须是 MealType 枚举中的值
  @IsNotEmpty()
  @IsArray()
  @ArrayUnique()
  @IsEnum(MealType, { each: true })
  types: MealType[]; // enum safe

  // ingredientIds 必须是非空数组，且每个元素为整数（使用 class-transformer 将字符串转为 number）
  @IsNotEmpty()
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @Type(() => Number)
  @IsInt({ each: true })
  ingredientIds: number[]; // ✅关键：引用已有 ingredient

  // Optional; null = not classified (treated as Okay by every filter)
  @IsOptional()
  @IsEnum(Cuisine)
  cuisine?: Cuisine | null;

  // Admin-only marker: suitable for Sunday meal prep (ignored for non-admins)
  @IsOptional()
  @IsBoolean()
  mealPrep?: boolean;
}
