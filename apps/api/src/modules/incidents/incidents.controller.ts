import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { IdPipe } from '../../common/id.pipe';
import { ROLE_CODES, Roles } from '../../common/roles';
import { AuthGuard } from '../auth/auth.guard';
import { AuthenticatedRequest } from '../auth/principal';
import { RolesGuard } from '../auth/roles.guard';
import {
  CreateIncidentDto,
  IncidentQueryDto,
  UpdateIncidentDto,
} from './incidents.dto';
import { IncidentsService } from './incidents.service';

@Controller('incidents')
@UseGuards(AuthGuard, RolesGuard)
export class IncidentsController {
  constructor(private readonly incidents: IncidentsService) {}

  @Get()
  list(@Query() query: IncidentQueryDto) {
    return this.incidents.list(query);
  }

  @Post()
  @Roles(
    ROLE_CODES.OPERATOR,
    ROLE_CODES.TECHNICIAN,
    ROLE_CODES.RELIABILITY_EXPERT,
  )
  create(
    @Body() input: CreateIncidentDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.incidents.create(input, request.principal.id);
  }

  @Patch(':id')
  @Roles(
    ROLE_CODES.TECHNICIAN,
    ROLE_CODES.RELIABILITY_EXPERT,
    ROLE_CODES.MAINTENANCE_MANAGER,
  )
  update(
    @Param('id', IdPipe) id: string,
    @Body() input: UpdateIncidentDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.incidents.update(id, input, request.principal.id);
  }
}
