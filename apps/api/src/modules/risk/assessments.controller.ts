import {
  Body,
  Controller,
  Get,
  Param,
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
import { AssessmentsService } from './assessments.service';
import { AssessmentQueryDto, CreateAssessmentDto } from './risk.dto';

@Controller('risk-assessments')
@UseGuards(AuthGuard, RolesGuard)
export class AssessmentsController {
  constructor(private readonly assessments: AssessmentsService) {}

  @Get('overview') overview() {
    return this.assessments.overview();
  }
  @Get() list(@Query() query: AssessmentQueryDto) {
    return this.assessments.list(query);
  }
  @Get(':id') detail(@Param('id', IdPipe) id: string) {
    return this.assessments.detail(id);
  }

  @Post()
  @Roles(ROLE_CODES.RELIABILITY_EXPERT)
  create(
    @Body() input: CreateAssessmentDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.assessments.create(input, request.principal.id);
  }

  @Post(':id/confirm')
  @Roles(ROLE_CODES.RELIABILITY_EXPERT)
  confirm(
    @Param('id', IdPipe) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.assessments.confirm(id, request.principal.id);
  }
}
