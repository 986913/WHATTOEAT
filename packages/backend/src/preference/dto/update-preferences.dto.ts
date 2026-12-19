import {
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsOptional,
  Matches,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  Cuisine,
  CuisineLevel,
  DietType,
  FoodTag,
  LISTED_CUISINES,
} from '../preference.constants';
import { LOCAL_DATE } from './hide-meal.dto';

export class CuisinePrefDTO {
  @IsEnum(Cuisine)
  @IsIn(LISTED_CUISINES, { message: 'cuisine cannot be rated: other' })
  cuisine: Cuisine;

  @IsEnum(CuisineLevel)
  level: CuisineLevel;
}

export class UpdatePreferencesDTO {
  @IsEnum(DietType)
  dietType: DietType;

  @IsArray()
  @IsEnum(FoodTag, { each: true })
  avoidTags: FoodTag[];

  /** Absent = leave the saved cuisines unchanged (onboarding never sends it) */
  @IsOptional()
  @IsArray()
  @ArrayUnique((c: CuisinePrefDTO) => c?.cuisine, {
    message: 'each cuisine can appear only once',
  })
  @ValidateNested({ each: true })
  @Type(() => CuisinePrefDTO)
  cuisines?: CuisinePrefDTO[];

  @IsOptional()
  @IsBoolean()
  completeOnboarding?: boolean;

  /** The browser's local date (YYYY-MM-DD): the saved-plan sync cutoff */
  @IsOptional()
  @Matches(LOCAL_DATE, { message: 'today must be YYYY-MM-DD' })
  today?: string;
}
