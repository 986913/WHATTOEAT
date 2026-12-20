import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PlanEntity } from './entities/plan.entity';
import { TypeEntity } from 'src/type/entities/type.entity';
import { MealEntity } from 'src/meal/entities/meal.entity';
import { UserEntity } from 'src/user/entities/user.entity';
import { IngredientEntity } from 'src/ingredient/entities/ingredient.entity';
import { PlanController } from './plan.controller';
import { PlanService } from './plan.service';
import { PreferenceModule } from 'src/preference/preference.module';
import { MealPrepModule } from 'src/meal-prep/meal-prep.module';

@Module({
  //请 TypeORM 帮我在当前模块中注册PlanEntity实体的repository，否则我在PlanService里就没法用@InjectRepository(PlanEntity)
  imports: [
    TypeOrmModule.forFeature([
      PlanEntity,
      MealEntity,
      TypeEntity,
      UserEntity,
      IngredientEntity,
    ]),
    PreferenceModule,
    MealPrepModule,
  ],
  controllers: [PlanController],
  providers: [PlanService],
  exports: [PlanService],
})
export class PlanModule {}
