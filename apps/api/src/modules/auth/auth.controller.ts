import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { Request, Response } from 'express';
import { allowedWebOrigins, readEnvironment } from '../../config/env';
import { AuthGuard } from './auth.guard';
import { ChangePasswordDto, LoginDto } from './auth.dto';
import { AuthService } from './auth.service';
import { AuthenticatedRequest } from './principal';

const COOKIE_NAME = 'dss_refresh';
const COOKIE_PATH = '/api/v1/auth';

function assertTrustedOrigin(request: Request): void {
  const origin = request.headers.origin;
  if (origin && !allowedWebOrigins().includes(origin))
    throw new ForbiddenException('Nguồn yêu cầu không hợp lệ');
}

function setRefreshCookie(response: Response, token: string): void {
  response.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    secure: readEnvironment().NODE_ENV === 'production',
    sameSite: 'strict',
    path: COOKIE_PATH,
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

function clearRefreshCookie(response: Response): void {
  response.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    secure: readEnvironment().NODE_ENV === 'production',
    sameSite: 'strict',
    path: COOKIE_PATH,
  });
}

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('login')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async login(
    @Body() input: LoginDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    assertTrustedOrigin(request);
    const result = await this.auth.login(input);
    setRefreshCookie(response, result.refreshToken);
    return { accessToken: result.accessToken, user: result.user };
  }

  @Post('refresh')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    assertTrustedOrigin(request);
    const result = await this.auth.refresh(
      request.cookies?.[COOKIE_NAME] as string | undefined,
    );
    setRefreshCookie(response, result.refreshToken);
    return { accessToken: result.accessToken, user: result.user };
  }

  @Post('logout')
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    assertTrustedOrigin(request);
    await this.auth.logout(
      request.cookies?.[COOKIE_NAME] as string | undefined,
    );
    clearRefreshCookie(response);
    return { success: true };
  }

  @Get('me')
  @UseGuards(AuthGuard)
  me(@Req() request: AuthenticatedRequest) {
    return request.principal;
  }

  @Post('change-password')
  @UseGuards(AuthGuard)
  async changePassword(
    @Body() input: ChangePasswordDto,
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    await this.auth.changePassword(
      request.principal.id,
      input.currentPassword,
      input.newPassword,
    );
    clearRefreshCookie(response);
    return {
      success: true,
      message: 'Đã đổi mật khẩu; vui lòng đăng nhập lại',
    };
  }
}
