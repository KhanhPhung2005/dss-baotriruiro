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
import { CreateUserDto, UpdateUserDto } from './users.dto';
import { UsersService } from './users.service';

@Controller('users')
@UseGuards(AuthGuard, RolesGuard)
@Roles(ROLE_CODES.SYSTEM_ADMIN)
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  list() {
    return this.users.list();
  }

  @Post()
  create(@Body() input: CreateUserDto, @Req() request: AuthenticatedRequest) {
    return this.users.create(input, request.principal.id);
  }

  @Patch(':id')
  update(
    @Param('id', IdPipe) id: string,
    @Body() input: UpdateUserDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.users.update(id, input, request.principal.id);
  }

  @Post(':id/reset-password')
  resetPassword(
    @Param('id', IdPipe) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.users.resetPassword(id, request.principal.id);
  }
}
