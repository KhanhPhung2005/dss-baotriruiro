import { createHash, randomBytes } from 'node:crypto';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectDataSource } from '@nestjs/typeorm';
import * as argon2 from 'argon2';
import { DataSource, EntityManager } from 'typeorm';
import { RoleCode } from '../../common/roles';
import { LoginDto } from './auth.dto';
import { Principal } from './principal';

interface UserRow {
  id: string;
  employeeCode: string;
  name: string;
  username: string;
  passwordHash: string;
  active: boolean;
  roles: RoleCode[];
}

function tokenHash(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

@Injectable()
export class AuthService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly jwt: JwtService,
  ) {}

  private async userById(
    id: string,
    manager: DataSource | EntityManager = this.db,
  ): Promise<UserRow | null> {
    const rows = (await manager.query(
      `SELECT u.id::text AS id, u.employee_code AS "employeeCode", u.name, u.username,
              u.password_hash AS "passwordHash", u.active,
              COALESCE(array_agg(r.code) FILTER (WHERE r.code IS NOT NULL), '{}') AS roles
       FROM users u LEFT JOIN user_roles ur ON ur.user_id = u.id
       LEFT JOIN roles r ON r.id = ur.role_id WHERE u.id = $1
       GROUP BY u.id`,
      [id],
    )) as UserRow[];
    return rows[0] ?? null;
  }

  async getPrincipal(id: string): Promise<Principal> {
    const user = await this.userById(id);
    if (!user?.active)
      throw new UnauthorizedException('Tài khoản không hoạt động');
    return {
      id: user.id,
      employeeCode: user.employeeCode,
      name: user.name,
      username: user.username,
      roles: user.roles,
    };
  }

  async getPrincipalForSession(
    userId: string,
    sessionId: string,
  ): Promise<Principal> {
    const sessions = await this.db.query(
      `SELECT id FROM auth_sessions WHERE id = $1 AND user_id = $2
       AND revoked_at IS NULL AND expires_at > now()`,
      [sessionId, userId],
    );
    if (!sessions.length)
      throw new UnauthorizedException('Phiên đăng nhập đã bị thu hồi');
    return this.getPrincipal(userId);
  }

  private async issueSession(
    user: Principal,
    manager: DataSource | EntityManager = this.db,
  ) {
    const refreshToken = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const [session] = (await manager.query(
      `INSERT INTO auth_sessions(user_id, refresh_token_hash, expires_at)
       VALUES ($1, $2, $3) RETURNING id::text AS id`,
      [user.id, tokenHash(refreshToken), expiresAt],
    )) as Array<{ id: string }>;
    const accessToken = await this.jwt.signAsync({
      sub: user.id,
      sid: session.id,
    });
    return { accessToken, user, refreshToken };
  }

  async login(input: LoginDto) {
    const rows = (await this.db.query(
      'SELECT id::text AS id, password_hash AS "passwordHash", active FROM users WHERE username = $1',
      [input.username.trim()],
    )) as Array<{ id: string; passwordHash: string; active: boolean }>;
    const user = rows[0];
    if (
      !user?.active ||
      !(await argon2.verify(user.passwordHash, input.password))
    ) {
      throw new UnauthorizedException('Tên đăng nhập hoặc mật khẩu không đúng');
    }
    return this.issueSession(await this.getPrincipal(user.id));
  }

  async refresh(refreshToken: string | undefined) {
    if (!refreshToken)
      throw new UnauthorizedException('Không có phiên đăng nhập');
    return this.db.transaction(async (manager) => {
      const rows = (await manager.query(
        `SELECT user_id::text AS "userId" FROM auth_sessions
         WHERE refresh_token_hash = $1 AND revoked_at IS NULL AND expires_at > now()
         FOR UPDATE`,
        [tokenHash(refreshToken)],
      )) as Array<{ userId: string }>;
      const user = rows[0]
        ? await this.userById(rows[0].userId, manager)
        : null;
      if (!user?.active)
        throw new UnauthorizedException(
          'Phiên đăng nhập hết hạn hoặc đã bị thu hồi',
        );
      await manager.query(
        'UPDATE auth_sessions SET revoked_at = now() WHERE refresh_token_hash = $1',
        [tokenHash(refreshToken)],
      );
      const principal: Principal = {
        id: user.id,
        employeeCode: user.employeeCode,
        name: user.name,
        username: user.username,
        roles: user.roles,
      };
      return this.issueSession(principal, manager);
    });
  }

  async logout(refreshToken: string | undefined): Promise<void> {
    if (!refreshToken) return;
    await this.db.query(
      'UPDATE auth_sessions SET revoked_at = now() WHERE refresh_token_hash = $1 AND revoked_at IS NULL',
      [tokenHash(refreshToken)],
    );
  }

  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    const user = await this.userById(userId);
    if (!user || !(await argon2.verify(user.passwordHash, currentPassword))) {
      throw new UnauthorizedException('Mật khẩu hiện tại không đúng');
    }
    const passwordHash = await argon2.hash(newPassword, {
      type: argon2.argon2id,
    });
    await this.db.transaction(async (manager) => {
      await manager.query('UPDATE users SET password_hash = $1 WHERE id = $2', [
        passwordHash,
        userId,
      ]);
      await manager.query(
        'UPDATE auth_sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL',
        [userId],
      );
    });
  }
}
