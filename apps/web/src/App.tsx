import { NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from './auth/AuthProvider';
import { LoginPage } from './features/LoginPage';
import { DashboardPage } from './features/DashboardPage';
import { AssetsPage } from './features/AssetsPage';
import { AssetDetailPage } from './features/AssetDetailPage';
import { ImportPage } from './features/ImportPage';
import { UsersPage } from './features/UsersPage';
import { ProfilePage } from './features/ProfilePage';
import { RiskPage } from './features/RiskPage';
import { RuleSetsPage } from './features/RuleSetsPage';
import { MaintenancePage } from './features/MaintenancePage';
import { ResourcesPage } from './features/ResourcesPage';
import { SensorMonitoringPage } from './features/SensorMonitoringPage';
import { canManageAssets, roleNames, displayDemoText } from './shared';
import type { RiskAlert } from './types';

export function App() {
  const { user, loading, logout, request } = useAuth();
  const alerts = useQuery({
    queryKey: ['risk-alerts'],
    enabled: !!user,
    queryFn: () => request<RiskAlert[]>('/risk-alerts'),
    refetchInterval: 30_000,
  });
  if (loading)
    return <div className="center-screen">Đang kiểm tra phiên đăng nhập…</div>;
  if (!user) return <LoginPage />;
  const manager = canManageAssets(user.roles);
  const admin = user.roles.includes('SYSTEM_ADMIN');

  return (
    <div className="app-frame">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">B</span>
          <div>
            <strong>BẢO TRÌ THIẾT BỊ</strong>
            <small>Hỗ trợ quyết định</small>
          </div>
        </div>
        <nav aria-label="Điều hướng chính">
          <NavLink to="/" end>
            Tổng quan
          </NavLink>
          <NavLink to="/assets">Thiết bị</NavLink>
          <NavLink to="/risk">Rủi ro</NavLink>
          <NavLink to="/rule-sets">Quy tắc đánh giá</NavLink>
          <NavLink to="/maintenance">Bảo trì và báo cáo</NavLink>
          <NavLink to="/resources">Nguồn lực</NavLink>
          <NavLink to="/sensor-monitoring">Số đo bất thường</NavLink>
          {manager && <NavLink to="/imports">Nhập dữ liệu</NavLink>}
          {admin && <NavLink to="/users">Người dùng</NavLink>}
          <NavLink to="/profile">Tài khoản</NavLink>
        </nav>
      </aside>
      <div className="main-column">
        <header className="topbar">
          <div>
            <span className="eyebrow">KHÔNG GIAN LÀM VIỆC</span>
            <strong>Nhà máy thí điểm</strong>
          </div>
          <div className="account">
            <span>
              {displayDemoText(user.name)}
              <small>
                {user.roles.map((role) => roleNames[role]).join(', ')}
              </small>
            </span>
            <button className="ghost" onClick={() => void logout()}>
              Đăng xuất
            </button>
          </div>
        </header>
        <main className="content">
          {!!alerts.data?.length && (
            <p className="alert warning" role="alert">
              Có {alerts.data.length} cảnh báo an toàn đang mở.{' '}
              <NavLink to="/risk">Xem và xử lý ngay →</NavLink>
            </p>
          )}
          <Routes>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/assets" element={<AssetsPage />} />
            <Route path="/assets/:id" element={<AssetDetailPage />} />
            <Route path="/risk" element={<RiskPage />} />
            <Route path="/rule-sets" element={<RuleSetsPage />} />
            <Route path="/maintenance" element={<MaintenancePage />} />
            <Route path="/resources" element={<ResourcesPage />} />
            <Route
              path="/sensor-monitoring"
              element={<SensorMonitoringPage />}
            />
            <Route
              path="/imports"
              element={manager ? <ImportPage /> : <Navigate to="/" replace />}
            />
            <Route
              path="/users"
              element={admin ? <UsersPage /> : <Navigate to="/" replace />}
            />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}
