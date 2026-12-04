import { useState, type FormEvent } from 'react';
import { z } from 'zod';
import { useAuth } from '../auth/AuthProvider';
import { roleNames, displayDemoText } from '../shared';

const schema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(12, 'Mật khẩu mới cần ít nhất 12 ký tự').max(128),
});

export function ProfilePage() {
  const { user, request, logout } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = schema.safeParse({ currentPassword, newPassword });
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }
    setBusy(true);
    setError('');
    try {
      await request('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      await logout();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Không đổi được mật khẩu',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">TÀI KHOẢN</span>
          <h1>Thông tin cá nhân</h1>
        </div>
      </div>
      <div className="profile-grid">
      <section className="panel narrow">
        <dl className="detail-list">
          <dt>Họ tên</dt>
          <dd>{displayDemoText(user?.name)}</dd>
          <dt>Mã nhân viên</dt>
          <dd>{displayDemoText(user?.employeeCode)}</dd>
          <dt>Tên đăng nhập</dt>
          <dd>{user?.username}</dd>
          <dt>Vai trò</dt>
          <dd>{user?.roles.map((role) => roleNames[role]).join(', ')}</dd>
        </dl>
      </section>
      <section className="panel narrow">
        <h2>Đổi mật khẩu</h2>
        <p className="note">
          Sau khi đổi mật khẩu, mọi phiên đăng nhập cũ sẽ bị thu hồi.
        </p>
        <form
          onSubmit={(event) => void submit(event)}
          className="form-grid single"
        >
          <label>
            Mật khẩu hiện tại
            <input
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
            />
          </label>
          <label>
            Mật khẩu mới
            <input
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
            />
          </label>
          {error && (
            <p className="alert error" role="alert">
              {error}
            </p>
          )}
          <button disabled={busy}>{busy ? 'Đang lưu…' : 'Đổi mật khẩu'}</button>
        </form>
      </section>
      </div>
    </>
  );
}
