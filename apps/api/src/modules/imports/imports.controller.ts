import {
  Controller,
  Get,
  Param,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { IdPipe } from '../../common/id.pipe';
import { ROLE_CODES, Roles } from '../../common/roles';
import { AuthGuard } from '../auth/auth.guard';
import { AuthenticatedRequest } from '../auth/principal';
import { RolesGuard } from '../auth/roles.guard';
import { ImportsService } from './imports.service';

@Controller('imports/assets')
@UseGuards(AuthGuard, RolesGuard)
@Roles(ROLE_CODES.RELIABILITY_EXPERT, ROLE_CODES.MAINTENANCE_MANAGER)
export class ImportsController {
  constructor(private readonly imports: ImportsService) {}

  @Post('preview')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 2 * 1024 * 1024, files: 1 },
    }),
  )
  preview(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.imports.preview(file, request.principal.id);
  }

  @Get(':id')
  detail(
    @Param('id', IdPipe) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.imports.detail(id, request.principal.id);
  }

  @Post(':id/commit')
  commit(
    @Param('id', IdPipe) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.imports.commit(id, request.principal.id);
  }
}
