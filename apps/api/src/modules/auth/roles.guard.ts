import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY, RoleCode } from '../../common/roles';
import { AuthenticatedRequest } from './principal';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const allowed = this.reflector.getAllAndOverride<RoleCode[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!allowed?.length) return true;
    const { principal } = context
      .switchToHttp()
      .getRequest<AuthenticatedRequest>();
    if (principal.roles.some((role) => allowed.includes(role))) return true;
    throw new ForbiddenException('Bạn không có quyền thực hiện thao tác này');
  }
}
