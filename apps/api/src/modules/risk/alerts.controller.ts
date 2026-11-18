import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { IdPipe } from '../../common/id.pipe';
import { ROLE_CODES, Roles } from '../../common/roles';
import { AuthGuard } from '../auth/auth.guard';
import { AuthenticatedRequest } from '../auth/principal';
import { RolesGuard } from '../auth/roles.guard';
import { AlertsService } from './alerts.service';

class CloseAlertDto {
  @IsString()
  @MinLength(10)
  @MaxLength(1000)
  evidence!: string;
}

@Controller('risk-alerts')
@UseGuards(AuthGuard, RolesGuard)
export class AlertsController {
  constructor(private readonly alerts: AlertsService) {}
  @Get() list() {
    return this.alerts.list();
  }
  @Post(':id/acknowledge')
  @Roles(ROLE_CODES.PLANT_MANAGER, ROLE_CODES.MAINTENANCE_MANAGER)
  acknowledge(
    @Param('id', IdPipe) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.alerts.acknowledge(id, request.principal.id);
  }
  @Post(':id/close')
  @Roles(ROLE_CODES.PLANT_MANAGER, ROLE_CODES.MAINTENANCE_MANAGER)
  close(
    @Param('id', IdPipe) id: string,
    @Body() input: CloseAlertDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.alerts.close(id, input.evidence, request.principal.id);
  }
}
