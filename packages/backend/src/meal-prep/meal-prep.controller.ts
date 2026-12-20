import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AdminGuard, AuthRequest } from 'src/guards/admin.guard';
import { JwtAuthenticationGuard } from 'src/guards/jwt.guard';
import { MealPrepService } from './meal-prep.service';
import { ConfirmMealDTO } from './dto/confirm-meal.dto';
import { RollDTO } from './dto/roll.dto';
import { SetEnabledDTO } from './dto/set-enabled.dto';
import { WeekStartPipe } from './dto/week-start';

// Admin-only dogfood feature: every route requires an admin.
@Controller('meal-prep')
@UseGuards(JwtAuthenticationGuard, AdminGuard)
export class MealPrepController {
  constructor(private readonly mealPrepService: MealPrepService) {}

  @Get('weeks/:weekStart')
  async getWeek(
    @Param('weekStart', WeekStartPipe) weekStart: string,
    @Req() req: AuthRequest,
  ) {
    const states = await this.mealPrepService.getStates(req.user.userID, [
      weekStart,
    ]);
    return states.get(weekStart);
  }

  @Post('roll')
  roll(@Body() dto: RollDTO, @Req() req: AuthRequest) {
    return this.mealPrepService.roll(
      req.user.userID,
      dto.weekStart,
      dto.excludeMealId,
    );
  }

  @Put('weeks/:weekStart/meal')
  confirm(
    @Param('weekStart', WeekStartPipe) weekStart: string,
    @Body() dto: ConfirmMealDTO,
    @Req() req: AuthRequest,
  ) {
    return this.mealPrepService.confirmMeal(
      req.user.userID,
      weekStart,
      dto.mealId,
      dto.today,
    );
  }

  @Put('weeks/:weekStart/enabled')
  setEnabled(
    @Param('weekStart', WeekStartPipe) weekStart: string,
    @Body() dto: SetEnabledDTO,
    @Req() req: AuthRequest,
  ) {
    return this.mealPrepService.setEnabled(
      req.user.userID,
      weekStart,
      dto.enabled,
      dto.today,
    );
  }
}
