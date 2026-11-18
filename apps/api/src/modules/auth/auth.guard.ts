import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AuthService } from './auth.service';
import { AuthenticatedRequest } from './principal';

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly auth: AuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authorization = request.headers.authorization;
    if (!authorization?.startsWith('Bearer '))
      throw new UnauthorizedException('Thiếu mã truy cập');
    const token = authorization.slice(7);
    try {
      const payload = await this.jwt.verifyAsync<{ sub: string; sid: string }>(
        token,
        { issuer: 'risk-maintenance-dss' },
      );
      if (!payload.sub || !payload.sid)
        throw new Error('Missing session claims');
      request.principal = await this.auth.getPrincipalForSession(
        payload.sub,
        payload.sid,
      );
      return true;
    } catch {
      throw new UnauthorizedException(
        'Phiên đăng nhập không hợp lệ hoặc đã hết hạn',
      );
    }
  }
}
