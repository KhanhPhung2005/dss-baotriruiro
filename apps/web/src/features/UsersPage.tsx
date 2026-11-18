import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { useAuth } from '../auth/AuthProvider';
import { roleNames, displayDemoText } from '../shared';
import type { RoleCode, UserRecord } from '../types';

const roles = Object.keys(roleNames) as RoleCode[];
const schema = z.object({
  employeeCode: z
    .string()
    .regex(/^[A-Za-z0-9_-]{2,30}$/, 'Mã nhân viên không hợp lệ'),
  name: z.string().trim().min(2).max(120),
  username: z
    .string()
    .regex(/^[A-Za-z0-9._-]{3,80}$/, 'Tên đăng nhập không hợp lệ'),
  password: z.string().min(12, 'Mật khẩu cần ít nhất 12 ký tự').max(128),
  roles: z.array(z.enum(roles)).min(1, 'Chọn ít nhất một vai trò'),
});

export function UsersPage() {
  const { request, user } = useAuth();
  const queryClient = useQueryClient();
  const users = useQuery({
    queryKey: ['users'],
    queryFn: () => request<UserRecord[]>('/users'),
  });
  const [form, setForm] = useState({
    employeeCode: '',
    name: '',
    username: '',
    password: '',
    roles: [] as RoleCode[],
  });
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [oneTimePassword, setOneTimePassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingRoles, setEditingRoles] = useState<RoleCode[]>([]);

  async function create(event: FormEvent) {
    event.preventDefault();
    const parsed = schema.safeParse(form);
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }
    setBusy(true);
    setError('');
    setMessage('');
    setOneTimePassword('');
    try {
      await request('/users', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      setForm({
        employeeCode: '',
        name: '',
        username: '',
        password: '',
        roles: [],
      });
      await queryClient.invalidateQueries({ queryKey: ['users'] });
      setMessage('Đã tạo nhân viên.');
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Không tạo được nhân viên',
      );
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(record: UserRecord) {
    setError('');
    setMessage('');
    setOneTimePassword('');
    try {
      await request(`/users/${record.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: !record.active }),
      });
      await queryClient.invalidateQueries({ queryKey: ['users'] });
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Không cập nhật được tài khoản',
      );
    }
  }

  async function resetPassword(record: UserRecord) {
    if (
      !window.confirm(
        `Tạo mật khẩu mới cho ${record.username}? Mọi phiên cũ sẽ bị thu hồi.`,
      )
    )
      return;
    setError('');
    setOneTimePassword('');
    try {
      const result = await request<{ password: string }>(
        `/users/${record.id}/reset-password`,
        { method: 'POST' },
      );
      setOneTimePassword(
        `Mật khẩu mới của ${record.username}: ${result.password}`,
      );
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Không đặt lại được mật khẩu',
      );
    }
  }

  async function saveRoles(event: FormEvent) {
    event.preventDefault();
    if (!editingId) return;
    if (!editingRoles.length) {
      setError('Chọn ít nhất một vai trò.');
      return;
    }
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await request(`/users/${editingId}`, {
        method: 'PATCH',
        body: JSON.stringify({ roles: editingRoles }),
      });
      setEditingId(null);
      await queryClient.invalidateQueries({ queryKey: ['users'] });
      setMessage(
        'Đã cập nhật vai trò. Các phiên cũ của tài khoản này đã bị thu hồi.',
      );
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Không cập nhật được vai trò',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">QUẢN TRỊ</span>
          <h1>Nhân viên và quyền</h1>
          <p>
            Tài khoản quản trị chỉ quản lý người dùng; quyền chuyên môn được cấp
            theo vai trò.
          </p>
        </div>
      </div>
      {error && (
        <p className="alert error" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="alert success" role="status">
          {message}
        </p>
      )}
      {oneTimePassword && (
        <p className="alert warning" role="status">
          {oneTimePassword}
          <br />
          Hãy chuyển riêng cho người dùng và không lưu trong tài liệu công khai.
        </p>
      )}
      <section className="panel">
        <h2>Thêm nhân viên</h2>
        <form onSubmit={(event) => void create(event)} className="form-grid">
          <label>
            Mã nhân viên
            <input
              value={form.employeeCode}
              onChange={(event) =>
                setForm({ ...form, employeeCode: event.target.value })
              }
              required
            />
          </label>
          <label>
            Họ tên
            <input
              value={form.name}
              onChange={(event) =>
                setForm({ ...form, name: event.target.value })
              }
              required
            />
          </label>
          <label>
            Tên đăng nhập
            <input
              value={form.username}
              onChange={(event) =>
                setForm({ ...form, username: event.target.value })
              }
              required
            />
          </label>
          <label>
            Mật khẩu ban đầu
            <input
              type="password"
              autoComplete="new-password"
              value={form.password}
              onChange={(event) =>
                setForm({ ...form, password: event.target.value })
              }
              required
            />
          </label>
          <fieldset className="full">
            <legend>Vai trò</legend>
            <div className="checks">
              {roles.map((role) => (
                <label key={role}>
                  <input
                    type="checkbox"
                    checked={form.roles.includes(role)}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        roles: event.target.checked
                          ? [...form.roles, role]
                          : form.roles.filter((item) => item !== role),
                      })
                    }
                  />
                  {roleNames[role]}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="full">
            <button disabled={busy}>
              {busy ? 'Đang lưu…' : 'Tạo nhân viên'}
            </button>
          </div>
        </form>
      </section>
      <section className="panel">
        <h2>Danh sách tài khoản</h2>
        {users.error && <p className="alert error">{users.error.message}</p>}
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Mã</th>
                <th>Họ tên</th>
                <th>Tên đăng nhập</th>
                <th>Vai trò</th>
                <th>Trạng thái</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {users.data?.map((record) => (
                <tr key={record.id}>
                  <td>{displayDemoText(record.employeeCode)}</td>
                  <td>{displayDemoText(record.name)}</td>
                  <td>{record.username}</td>
                  <td>
                    {record.roles.map((role) => roleNames[role]).join(', ')}
                  </td>
                  <td>{record.active ? 'Đang dùng' : 'Đã khóa'}</td>
                  <td>
                    <button
                      className="text-button"
                      disabled={record.id === user?.id}
                      onClick={() => {
                        setEditingId(record.id);
                        setEditingRoles([...record.roles]);
                      }}
                    >
                      Sửa quyền
                    </button>{' '}
                    <button
                      className="text-button"
                      disabled={record.id === user?.id}
                      onClick={() => void toggleActive(record)}
                    >
                      {record.active ? 'Khóa' : 'Mở khóa'}
                    </button>{' '}
                    <button
                      className="text-button"
                      onClick={() => void resetPassword(record)}
                    >
                      Đặt lại mật khẩu
                    </button>
                  </td>
                </tr>
              ))}
              {!users.data?.length && (
                <tr>
                  <td colSpan={6}>Chưa có tài khoản.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {editingId && (
          <form onSubmit={(event) => void saveRoles(event)} className="stack">
            <h3>
              Sửa vai trò:{' '}
              {users.data?.find((record) => record.id === editingId)?.username}
            </h3>
            <div className="checks">
              {roles.map((role) => (
                <label key={role}>
                  <input
                    type="checkbox"
                    checked={editingRoles.includes(role)}
                    onChange={(event) =>
                      setEditingRoles(
                        event.target.checked
                          ? [...editingRoles, role]
                          : editingRoles.filter((item) => item !== role),
                      )
                    }
                  />
                  {roleNames[role]}
                </label>
              ))}
            </div>
            <div className="actions">
              <button disabled={busy}>Lưu vai trò</button>
              <button
                type="button"
                className="secondary"
                onClick={() => setEditingId(null)}
              >
                Hủy
              </button>
            </div>
          </form>
        )}
      </section>
    </>
  );
}
