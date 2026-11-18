import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { IdPipe } from '../../common/id.pipe';
import { ROLE_CODES, Roles } from '../../common/roles';
import { AuthGuard } from '../auth/auth.guard';
import { AuthenticatedRequest } from '../auth/principal';
import { RolesGuard } from '../auth/roles.guard';
import {
  ApproveRuleSetDto,
  CreateRuleSetDto,
  UpdateCriterionDto,
  UpdateRuleSetDto,
} from './risk.dto';
import { RuleSetsService } from './rule-sets.service';

@Controller('rule-sets')
@UseGuards(AuthGuard, RolesGuard)
export class RuleSetsController {
  constructor(private readonly rules: RuleSetsService) {}

  @Get() list() {
    return this.rules.list();
  }
  @Get(':id') detail(@Param('id', IdPipe) id: string) {
    return this.rules.detail(id);
  }

  @Post()
  @Roles(ROLE_CODES.RELIABILITY_EXPERT)
  create(
    @Body() input: CreateRuleSetDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.rules.create(input, request.principal.id);
  }

  @Patch(':id')
  @Roles(ROLE_CODES.RELIABILITY_EXPERT)
  update(
    @Param('id', IdPipe) id: string,
    @Body() input: UpdateRuleSetDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.rules.update(id, input, request.principal.id);
  }

  @Patch(':id/criteria/:criterionId')
  @Roles(ROLE_CODES.RELIABILITY_EXPERT)
  updateCriterion(
    @Param('id', IdPipe) id: string,
    @Param('criterionId', IdPipe) criterionId: string,
    @Body() input: UpdateCriterionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.rules.updateCriterion(
      id,
      criterionId,
      input,
      request.principal.id,
    );
  }

  @Post(':id/approve')
  @Roles(ROLE_CODES.PLANT_MANAGER)
  approve(
    @Param('id', IdPipe) id: string,
    @Body() input: ApproveRuleSetDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.rules.approve(id, input, request.principal.id);
  }
}
