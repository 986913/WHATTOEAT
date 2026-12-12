import { MealType } from '../../type/entities/type.entity';
import {
  IsOptional,
  IsNotEmpty,
  IsEnum,
  Min,
  IsInt,
  IsString,
  MaxLength,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';

export class GetMealsDTO {
  @IsNotEmpty()
  @Type(() => Number)
  @Min(1)
  @IsInt()
  page: number;

  @Type(() => Number)
  @IsInt()
  @IsOptional()
  limit?: number;

  @IsOptional()
  @IsEnum(MealType, {
    message: `type must be one of: ${Object.values(MealType).join(', ')}`,
  })
  type?: MealType; // 前端呈现的select下拉框, 值是 “breakfast”， “lunch”， “dinner”, "snack"

  // 按 meal name 模糊搜索（子串, 大小写不敏感）
  // @Transform 会生效: 全局 ValidationPipe 开了 whitelist → 校验后返回 classToPlain(实例),
  // controller 拿到的已是 trim 过的值
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(50)
  keyword?: string;
}
