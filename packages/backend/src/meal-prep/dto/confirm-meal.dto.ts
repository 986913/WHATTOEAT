import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Min } from 'class-validator';

export class ConfirmMealDTO {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  mealId: number;

  // the client's local date (YYYY-MM-DD); validated by resolveSyncToday
  @IsOptional()
  @IsString()
  today?: string;
}
