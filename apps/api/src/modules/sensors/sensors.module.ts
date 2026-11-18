import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { SensorsController } from './sensors.controller';
import { SensorsService } from './sensors.service';
import { AuthModule } from '../auth/auth.module';
import { MonitoringController } from './monitoring.controller';
import { MonitoringService } from './monitoring.service';

@Module({
  imports: [AuthModule, ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }])],
  controllers: [SensorsController, MonitoringController],
  providers: [SensorsService, MonitoringService],
})
export class SensorsModule {}
