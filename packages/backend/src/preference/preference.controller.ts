import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthRequest } from 'src/guards/admin.guard';
import { JwtAuthenticationGuard } from 'src/guards/jwt.guard';
import { PreferenceService } from './preference.service';
import { PreferenceSyncService } from './preference-sync.service';
import { UpdatePreferencesDTO } from './dto/update-preferences.dto';
import { PreviewCountDTO } from './dto/preview-count.dto';
import { HideMealDTO } from './dto/hide-meal.dto';

@Controller('preferences')
@UseGuards(JwtAuthenticationGuard)
export class PreferenceController {
  constructor(
    private preferenceService: PreferenceService,
    private syncService: PreferenceSyncService,
  ) {}

  @Get('options')
  getOptions() {
    return this.preferenceService.getOptions();
  }

  @Get('me')
  getMine(@Req() req: AuthRequest) {
    return this.preferenceService.getMine(req.user.userID);
  }

  @Put('me')
  update(@Req() req: AuthRequest, @Body() dto: UpdatePreferencesDTO) {
    return this.syncService.update(req.user.userID, dto);
  }

  @Post('me/hidden-meals/:mealId')
  hide(
    @Req() req: AuthRequest,
    @Param('mealId', ParseIntPipe) mealId: number,
    // The body is optional: an empty POST arrives as undefined
    @Body() dto: HideMealDTO = {},
  ) {
    return this.syncService.hide(req.user.userID, mealId, dto.today);
  }

  @Delete('me/hidden-meals/:mealId')
  unhide(
    @Req() req: AuthRequest,
    @Param('mealId', ParseIntPipe) mealId: number,
  ) {
    return this.syncService.unhide(req.user.userID, mealId);
  }

  @Post('preview-count')
  previewCount(@Req() req: AuthRequest, @Body() dto: PreviewCountDTO) {
    return this.syncService.previewCount(req.user.userID, dto);
  }
}
