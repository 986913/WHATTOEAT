import { Type } from 'class-transformer';
import {
  IsArray,
  ArrayNotEmpty,
  ValidateNested,
  IsInt,
  Min,
  Max,
  IsDateString,
  IsOptional,
} from 'class-validator';

export class WeeklyPreviewDTO {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  userId?: number;

  @IsOptional()
  @IsDateString({}, { message: 'startDate must be YYYY-MM-DD' })
  startDate?: string; // e.g. '2026-03-14', sent by frontend to avoid timezone mismatch

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(14)
  days?: number; // how many days to plan from startDate (default 7)

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  startOffset?: number; // fallback: 0 = today, 1 = tomorrow (uses server time)
}

// export class WeeklyCommitDTO {
//   plans: {
//     date: string;
//     typeId: number;
//     mealId: number;
//     userId?: number;
//   }[];
// }
export class WeeklyCommitDTO {
  /** optional range to replace; widens (never narrows) the dates in `plans` */
  @IsOptional()
  @IsDateString({}, { message: 'startDate must be YYYY-MM-DD' })
  startDate?: string;

  @IsOptional()
  @IsDateString({}, { message: 'endDate must be YYYY-MM-DD' })
  endDate?: string;

  @IsArray()
  @ArrayNotEmpty({ message: 'plans must be a non-empty array' })
  @ValidateNested({ each: true })
  @Type(() => WeeklyPlanItemDTO)
  plans: WeeklyPlanItemDTO[];
}

export class ReplaceMealDTO {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  typeId: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  excludeMealId?: number;
}

export class WeeklyPlanItemDTO {
  @IsDateString({}, { message: 'date must be a valid ISO date string' })
  date: string;

  @Type(() => Number)
  @IsInt({ message: 'typeId must be an integer' })
  @Min(1)
  typeId: number;

  @Type(() => Number)
  @IsInt({ message: 'mealId must be an integer' })
  @Min(1)
  mealId: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'userId must be an integer' })
  @Min(1)
  userId?: number;
}

export class UpsertSlotDTO {
  @IsDateString({}, { message: 'date must be a valid ISO date string' })
  date: string;

  @Type(() => Number)
  @IsInt({ message: 'typeId must be an integer' })
  @Min(1)
  typeId: number;

  @Type(() => Number)
  @IsInt({ message: 'mealId must be an integer' })
  @Min(1)
  mealId: number;
}
