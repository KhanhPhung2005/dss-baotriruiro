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
  AssetQueryDto,
  CreateAssetDto,
  CreateFailureModeDto,
  UpdateAssetDto,
  UpdateFailureModeDto,
} from './assets.dto';
import { AssetsService } from './assets.service';

@Controller('assets')
@UseGuards(AuthGuard, RolesGuard)
export class AssetsController {
  constructor(private readonly assets: AssetsService) {}

  @Get()
  list(@Query() query: AssetQueryDto) {
    return this.assets.list(query);
  }

  @Get(':id')
  detail(@Param('id', IdPipe) id: string) {
    return this.assets.detail(id);
  }

  @Post()
  @Roles(ROLE_CODES.RELIABILITY_EXPERT, ROLE_CODES.MAINTENANCE_MANAGER)
  create(@Body() input: CreateAssetDto, @Req() request: AuthenticatedRequest) {
    return this.assets.create(input, request.principal.id);
  }

  @Patch(':id')
  @Roles(ROLE_CODES.RELIABILITY_EXPERT, ROLE_CODES.MAINTENANCE_MANAGER)
  update(
    @Param('id', IdPipe) id: string,
    @Body() input: UpdateAssetDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.assets.update(id, input, request.principal.id);
  }

  @Post(':id/failure-modes')
  @Roles(ROLE_CODES.RELIABILITY_EXPERT, ROLE_CODES.MAINTENANCE_MANAGER)
  createFailureMode(
    @Param('id', IdPipe) id: string,
    @Body() input: CreateFailureModeDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.assets.createFailureMode(id, input, request.principal.id);
  }

  @Patch(':id/failure-modes/:modeId')
  @Roles(ROLE_CODES.RELIABILITY_EXPERT, ROLE_CODES.MAINTENANCE_MANAGER)
  updateFailureMode(
    @Param('id', IdPipe) id: string,
    @Param('modeId', IdPipe) modeId: string,
    @Body() input: UpdateFailureModeDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.assets.updateFailureMode(
      id,
      modeId,
      input,
      request.principal.id,
    );
  }
}
