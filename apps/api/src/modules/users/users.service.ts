import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import * as argon2 from 'argon2';
import { randomBytes } from 'node:crypto';
import { DataSource, EntityManager } from 'typeorm';
import { writeAudit } from '../../common/audit';
import { RoleCode } from '../../common/roles';
import { CreateUserDto, UpdateUserDto } from './users.dto';

export interface UserListRow {
  id: string;
  employeeCode: string;
  name: string;
  username: string;
  active: boolean;
  roles: RoleCode[];
}

@Injectable()
export class UsersService {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  private async get(
    id: string,
    manager: DataSource | EntityManager = this.db,
  ): Promise<UserListRow> {
    const rows = (await manager.query(
      `SELECT u.id::text AS id, u.employee_code AS "employeeCode", u.name, u.username, u.active,
              COALESCE(array_agg(r.code) FILTER (WHERE r.code IS NOT NULL), '{}') AS roles
       FROM users u LEFT JOIN user_roles ur ON ur.user_id = u.id
       LEFT JOIN roles r ON r.id = ur.role_id WHERE u.id = $1 GROUP BY u.id`,
      [id],
    )) as UserListRow[];
    if (!rows[0]) throw new NotFoundException('Không tìm thấy nhân viên');
    return rows[0];
  }

  async list(): Promise<UserListRow[]> {
    return (await this.db.query(
      `SELECT u.id::text AS id, u.employee_code AS "employeeCode", u.name, u.username, u.active,
              COALESCE(array_agg(r.code) FILTER (WHERE r.code IS NOT NULL), '{}') AS roles
       FROM users u LEFT JOIN user_roles ur ON ur.user_id = u.id
       LEFT JOIN roles r ON r.id = ur.role_id GROUP BY u.id ORDER BY u.name`,
    )) as UserListRow[];
  }

  private async setRoles(
    manager: EntityManager,
    userId: string,
    roles: RoleCode[],
  ): Promise<void> {
    const unique = [...new Set(roles)];
    const rows = (await manager.query(
      'SELECT id::text AS id, code FROM roles WHERE code = ANY($1::text[])',
      [unique],
    )) as Array<{ id: string; code: string }>;
    if (rows.length !== unique.length)
      throw new ConflictException(
        'Có vai trò không tồn tại trong cơ sở dữ liệu',
      );
    await manager.query('DELETE FROM user_roles WHERE user_id = $1', [userId]);
    for (const role of rows)
      await manager.query(
        'INSERT INTO user_roles(user_id, role_id) VALUES ($1, $2)',
        [userId, role.id],
      );
  }

  async create(input: CreateUserDto, actorId: string): Promise<UserListRow> {
    const hash = await argon2.hash(input.password, { type: argon2.argon2id });
    try {
      return await this.db.transaction(async (manager) => {
        const [row] = (await manager.query(
          `INSERT INTO users(employee_code, name, username, password_hash)
           VALUES ($1, $2, $3, $4) RETURNING id::text AS id`,
          [
            input.employeeCode.trim(),
            input.name.trim(),
            input.username.trim(),
            hash,
          ],
        )) as Array<{ id: string }>;
        await this.setRoles(manager, row.id, input.roles);
        const created = await this.get(row.id, manager);
        await writeAudit(
          manager,
          actorId,
          'USER',
          row.id,
          'CREATE',
          null,
          created,
        );
        return created;
      });
    } catch (error) {
      if ((error as { code?: string }).code === '23505')
        throw new ConflictException(
          'Mã nhân viên hoặc tên đăng nhập đã tồn tại',
        );
      throw error;
    }
  }

  async update(
    id: string,
    input: UpdateUserDto,
    actorId: string,
  ): Promise<UserListRow> {
    return this.db.transaction(async (manager) => {
      await manager.query('SELECT pg_advisory_xact_lock(710261)');
      await manager.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [
        id,
      ]);
      const before = await this.get(id, manager);
      if (
        id === actorId &&
        (input.active === false ||
          (input.roles && !input.roles.includes('SYSTEM_ADMIN')))
      ) {
        throw new BadRequestException(
          'Không thể tự khóa hoặc tự bỏ quyền quản trị',
        );
      }
      if (
        before.active &&
        before.roles.includes('SYSTEM_ADMIN') &&
        (input.active === false ||
          (input.roles && !input.roles.includes('SYSTEM_ADMIN')))
      ) {
        const [count] = await manager.query(
          `SELECT count(*)::int AS total FROM users u JOIN user_roles ur ON ur.user_id = u.id
           JOIN roles r ON r.id = ur.role_id WHERE u.active AND r.code = 'SYSTEM_ADMIN'`,
        );
        if (count.total <= 1)
          throw new BadRequestException(
            'Phải giữ ít nhất một tài khoản quản trị đang hoạt động',
          );
      }
      if (input.name !== undefined)
        await manager.query('UPDATE users SET name = $1 WHERE id = $2', [
          input.name.trim(),
          id,
        ]);
      if (input.active !== undefined)
        await manager.query('UPDATE users SET active = $1 WHERE id = $2', [
          input.active,
          id,
        ]);
      if (input.roles !== undefined)
        await this.setRoles(manager, id, input.roles);
      if (input.active === false || input.roles !== undefined)
        await manager.query(
          'UPDATE auth_sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL',
          [id],
        );
      const updated = await this.get(id, manager);
      await writeAudit(manager, actorId, 'USER', id, 'UPDATE', before, updated);
      return updated;
    });
  }

  async resetPassword(
    id: string,
    actorId: string,
  ): Promise<{ password: string }> {
    const password = randomBytes(18).toString('base64url');
    const hash = await argon2.hash(password, { type: argon2.argon2id });
    await this.db.transaction(async (manager) => {
      await this.get(id, manager);
      await manager.query('UPDATE users SET password_hash = $1 WHERE id = $2', [
        hash,
        id,
      ]);
      await manager.query(
        'UPDATE auth_sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL',
        [id],
      );
      await writeAudit(manager, actorId, 'USER', id, 'RESET_PASSWORD', null, {
        sessionsRevoked: true,
      });
    });
    return { password };
  }
}
