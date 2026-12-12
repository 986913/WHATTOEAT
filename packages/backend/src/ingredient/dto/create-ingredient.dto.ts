import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsArray,
  IsEnum,
} from 'class-validator';
import { FoodTag } from 'src/preference/preference.constants';

export class CreateIngredientDTO {
  @IsNotEmpty()
  @IsString()
  name: string;

  @IsOptional()
  @IsArray()
  @IsEnum(FoodTag, { each: true })
  tags?: FoodTag[];
}
