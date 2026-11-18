import {
  Body,
  Controller,
  Get,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ROLE_CODES, Roles } from '../../common/roles';
import { AuthGuard } from '../auth/auth.guard';
import { AuthenticatedRequest } from '../auth/principal';
import { RolesGuard } from '../auth/roles.guard';
import { CreateReadingDto, ReadingQueryDto } from './observations.dto';
import { ObservationsService } from './observations.service';

@Controller('readings')
@UseGuards(AuthGuard, RolesGuard)
export class ObservationsController {
  constructor(private readonly observations: ObservationsService) {}

  @Get()
  list(@Query() query: ReadingQueryDto) {
    return this.observations.list(query);
  }

  @Post()
  @Roles(
    ROLE_CODES.OPERATOR,
    ROLE_CODES.TECHNICIAN,
    ROLE_CODES.RELIABILITY_EXPERT,
  )
  create(
    @Body() input: CreateReadingDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.observations.create(input, request.principal.id);
  }
}
