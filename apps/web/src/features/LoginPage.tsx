import { useState, type FormEvent } from 'react';
import { z } from 'zod';
import { useAuth } from '../auth/AuthProvider';

const schema = z.object({
  username: z.string().trim().min(3, 'Tên đăng nhập cần ít nhất 3 ký tự'),
  password: z.string().min(1, 'Nhập mật khẩu'),
});

export function LoginPage() {
  const { login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = schema.safeParse({ username, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }
    setBusy(true);
    setError('');
    try {
      await login(parsed.data.username, parsed.data.password);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Không đăng nhập được');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-screen">
      <section className="login-intro">
        <div className="brand-mark large">B</div>
        <span className="eyebrow">HỆ THỐNG HỖ TRỢ QUYẾT ĐỊNH</span>
        <h1>Bảo trì thiết bị theo mức độ rủi ro</h1>
        <p>Theo dõi thiết bị, số đo và đánh giá trên một hệ thống.</p>
      </section>
      <section className="login-card">
        <h2>Đăng nhập</h2>
        <p>Sử dụng tài khoản được quản trị hệ thống cấp.</p>
        <form onSubmit={(event) => void submit(event)}>
          <label>
            Tên đăng nhập
            <input
              autoComplete="username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
            />
          </label>
          <label>
            Mật khẩu
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>
          {error && (
            <p className="alert error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" disabled={busy}>
            {busy ? 'Đang đăng nhập…' : 'Đăng nhập'}
          </button>
        </form>
      </section>
    </main>
  );
}
