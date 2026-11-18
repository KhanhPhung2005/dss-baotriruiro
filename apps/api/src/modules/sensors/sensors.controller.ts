import { Body, Controller, Headers, Post, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { SensorReadingDto } from './sensors.dto';
import { SensorsService } from './sensors.service';

@Controller('sensor-readings')
export class SensorsController {
  constructor(private readonly sensors: SensorsService) {}

  @Post()
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  ingest(
    @Headers('x-sensor-key') key: string | undefined,
    @Body() input: SensorReadingDto,
  ) {
    return this.sensors.ingest(key, input);
  }
}
