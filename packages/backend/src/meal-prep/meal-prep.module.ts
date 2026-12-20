import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MealEntity } from 'src/meal/entities/meal.entity';
import { PlanEntity } from 'src/plan/entities/plan.entity';
import { TypeEntity } from 'src/type/entities/type.entity';
import { UserEntity } from 'src/user/entities/user.entity';
import { PreferenceModule } from 'src/preference/preference.module';
import { MealPrepWeekEntity } from './entities/meal-prep-week.entity';
import { MealPrepController } from './meal-prep.controller';
import { MealPrepService } from './meal-prep.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      MealPrepWeekEntity,
      MealEntity,
      PlanEntity,
      TypeEntity,
      UserEntity,
    ]),
    PreferenceModule,
  ],
  controllers: [MealPrepController],
  providers: [MealPrepService],
  exports: [MealPrepService],
})
export class MealPrepModule {}
