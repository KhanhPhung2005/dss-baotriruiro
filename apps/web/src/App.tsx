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

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

const navIconProps = {
  width: 18,
  height: 18,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
};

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
        <NavLink
          to="/"
          className="brand"
          style={{ textDecoration: 'none', color: 'inherit' }}
        >
          <span className="brand-mark">B</span>
          <div>
            <strong>BẢO TRÌ THIẾT BỊ</strong>
            <small>Hỗ trợ quyết định</small>
          </div>
        </NavLink>
        <nav aria-label="Điều hướng chính">
          <NavLink to="/" end>
            <svg {...navIconProps}>
              <rect x="3" y="3" width="7" height="7" rx="1.5" />
              <rect x="14" y="3" width="7" height="7" rx="1.5" />
              <rect x="3" y="14" width="7" height="7" rx="1.5" />
              <rect x="14" y="14" width="7" height="7" rx="1.5" />
            </svg>
            <span>Tổng quan</span>
          </NavLink>
          <NavLink to="/assets">
            <svg {...navIconProps}>
              <rect x="4" y="4" width="16" height="16" rx="2" />
              <rect x="9" y="9" width="6" height="6" />
              <path d="M9 1v3M15 1v3M9 20v3M15 20v3M20 9h3M20 14h3M1 9h3M1 14h3" />
            </svg>
            <span>Thiết bị</span>
          </NavLink>
          <NavLink to="/risk">
            <svg {...navIconProps}>
              <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
              <line x1="12" y1="9" x2="12" y2="13" />
              <line x1="12" y1="17" x2="12.01" y2="17" />
            </svg>
            <span>Rủi ro</span>
          </NavLink>
          <NavLink to="/rule-sets">
            <svg {...navIconProps}>
              <line x1="4" y1="21" x2="4" y2="14" />
              <line x1="4" y1="10" x2="4" y2="3" />
              <line x1="12" y1="21" x2="12" y2="12" />
              <line x1="12" y1="8" x2="12" y2="3" />
              <line x1="20" y1="21" x2="20" y2="16" />
              <line x1="20" y1="12" x2="20" y2="3" />
              <line x1="1" y1="14" x2="7" y2="14" />
              <line x1="9" y1="8" x2="15" y2="8" />
              <line x1="17" y1="16" x2="23" y2="16" />
            </svg>
            <span>Quy tắc đánh giá</span>
          </NavLink>
          <NavLink to="/maintenance">
            <svg {...navIconProps}>
              <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
            </svg>
            <span>Bảo trì và báo cáo</span>
          </NavLink>
          <NavLink to="/resources">
            <svg {...navIconProps}>
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
              <path d="M16 3.13a4 4 0 0 1 0 7.75" />
            </svg>
            <span>Nguồn lực</span>
          </NavLink>
          <NavLink to="/sensor-monitoring">
            <svg {...navIconProps}>
              <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
            </svg>
            <span>Số đo bất thường</span>
          </NavLink>
          {manager && (
            <NavLink to="/imports">
              <svg {...navIconProps}>
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="17 8 12 3 7 8" />
                <line x1="12" y1="3" x2="12" y2="15" />
              </svg>
              <span>Nhập dữ liệu</span>
            </NavLink>
          )}
          {admin && (
            <NavLink to="/users">
              <svg {...navIconProps}>
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              </svg>
              <span>Người dùng</span>
            </NavLink>
          )}
          <NavLink to="/profile">
            <svg {...navIconProps}>
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
              <circle cx="12" cy="7" r="4" />
            </svg>
            <span>Tài khoản</span>
          </NavLink>
        </nav>
        <NavLink to="/profile" className="sidebar-profile">
          <span className="sidebar-avatar">
            {getInitials(displayDemoText(user.name))}
          </span>
          <span className="sidebar-user-info">
            <strong>{displayDemoText(user.name)}</strong>
            <small>
              <span className="status-dot" aria-hidden="true" />
              <span>
                {user.roles.map((role) => roleNames[role]).join(', ')}
              </span>
            </small>
          </span>
        </NavLink>
      </aside>
      <div className="main-column">
        <header className="topbar">
          <div>
            <span className="eyebrow">KHÔNG GIAN LÀM VIỆC</span>
            <strong>Nhà máy thí điểm</strong>
          </div>
          <div className="account">
            <span>{displayDemoText(user.name)}</span>
            <button
              className="ghost"
              onClick={() => void logout()}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
              <span>Đăng xuất</span>
            </button>
          </div>
        </header>
        <main className="content">
          {!!alerts.data?.length && (
            <p
              className="alert warning"
              role="alert"
              style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                style={{ flexShrink: 0 }}
              >
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
              </svg>
              <span>
                Có {alerts.data.length} cảnh báo an toàn đang mở.{' '}
                <NavLink to="/risk">Xem và xử lý ngay →</NavLink>
              </span>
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
