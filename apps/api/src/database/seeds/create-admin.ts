import { randomBytes } from 'node:crypto';
import * as argon2 from 'argon2';
import { AppDataSource } from '../data-source';

async function createAdmin(): Promise<void> {
  await AppDataSource.initialize();
  try {
    const existing = (await AppDataSource.query(
      'SELECT id FROM users WHERE username = $1',
      ['admin'],
    )) as Array<{ id: string }>;
    if (existing.length) {
      process.stdout.write(
        'Tài khoản admin đã tồn tại. Không thay đổi mật khẩu.\n',
      );
      return;
    }
    const password = randomBytes(24).toString('base64url');
    const hash = await argon2.hash(password, { type: argon2.argon2id });
    await AppDataSource.transaction(async (manager) => {
      const [role] = (await manager.query(
        'SELECT id::text AS id FROM roles WHERE code = $1',
        ['SYSTEM_ADMIN'],
      )) as Array<{ id: string }>;
      if (!role)
        throw new Error(
          'Chưa có vai trò SYSTEM_ADMIN; hãy chạy npm run db:seed trước',
        );
      const [user] = (await manager.query(
        `INSERT INTO users(employee_code, name, username, password_hash)
         VALUES ($1, $2, $3, $4) RETURNING id::text AS id`,
        ['ADMIN-001', 'Quản trị hệ thống', 'admin', hash],
      )) as Array<{ id: string }>;
      await manager.query(
        'INSERT INTO user_roles(user_id, role_id) VALUES ($1, $2)',
        [user.id, role.id],
      );
    });
    process.stdout.write(
      `Tên đăng nhập: admin\nMật khẩu một lần: ${password}\nHãy lưu riêng và đổi mật khẩu sau khi đăng nhập.\n`,
    );
  } finally {
    await AppDataSource.destroy();
  }
}

createAdmin().catch((error: unknown) => {
  process.stderr.write(
    `Không tạo được admin: ${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exitCode = 1;
});
