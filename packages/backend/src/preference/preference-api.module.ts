import { Module } from '@nestjs/common';
import { PreferenceModule } from './preference.module';
import { PlanModule } from 'src/plan/plan.module';
import { PreferenceController } from './preference.controller';
import { PreferenceSyncService } from './preference-sync.service';

@Module({
  imports: [PreferenceModule, PlanModule],
  controllers: [PreferenceController],
  providers: [PreferenceSyncService],
})
export class PreferenceApiModule {}
