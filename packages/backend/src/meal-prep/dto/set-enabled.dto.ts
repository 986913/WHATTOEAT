import { IsBoolean, IsOptional, IsString } from 'class-validator';

export class SetEnabledDTO {
  @IsBoolean()
  enabled: boolean;

  // the client's local date (YYYY-MM-DD); validated by resolveSyncToday
  @IsOptional()
  @IsString()
  today?: string;
}
