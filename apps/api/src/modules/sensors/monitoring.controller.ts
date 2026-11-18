import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { IdPipe } from '../../common/id.pipe';
import { ROLE_CODES, Roles } from '../../common/roles';
import { AuthGuard } from '../auth/auth.guard';
import { AuthenticatedRequest } from '../auth/principal';
import { RolesGuard } from '../auth/roles.guard';
import { ReviewAnomalyDto, ThresholdDto } from './monitoring.dto';
import { MonitoringService } from './monitoring.service';

@Controller('sensor-monitoring')
@UseGuards(AuthGuard, RolesGuard)
export class MonitoringController {
  constructor(private readonly monitoring: MonitoringService) {}
  @Get('thresholds') thresholds() {
    return this.monitoring.thresholds();
  }
  @Post('thresholds')
  @Roles(ROLE_CODES.RELIABILITY_EXPERT, ROLE_CODES.MAINTENANCE_MANAGER)
  addThreshold(@Body() input: ThresholdDto, @Req() req: AuthenticatedRequest) {
    return this.monitoring.addThreshold(input, req.principal.id);
  }
  @Post('thresholds/:id/deactivate')
  @Roles(ROLE_CODES.RELIABILITY_EXPERT, ROLE_CODES.MAINTENANCE_MANAGER)
  deactivate(
    @Param('id', IdPipe) id: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.monitoring.deactivate(id, req.principal.id);
  }
  @Get('anomalies') anomalies() {
    return this.monitoring.anomalies();
  }
  @Post('anomalies/:id/confirm')
  @Roles(ROLE_CODES.TECHNICIAN, ROLE_CODES.RELIABILITY_EXPERT)
  confirm(
    @Param('id', IdPipe) id: string,
    @Body() input: ReviewAnomalyDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.monitoring.review(
      id,
      'CONFIRMED',
      input.reason,
      req.principal.id,
    );
  }
  @Post('anomalies/:id/dismiss')
  @Roles(ROLE_CODES.TECHNICIAN, ROLE_CODES.RELIABILITY_EXPERT)
  dismiss(
    @Param('id', IdPipe) id: string,
    @Body() input: ReviewAnomalyDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.monitoring.review(
      id,
      'DISMISSED',
      input.reason,
      req.principal.id,
    );
  }
}
