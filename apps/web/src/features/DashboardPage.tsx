import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { riskLevelNames, statusNames, displayDemoText } from '../shared';
import type { Asset, Page, RiskAlert, RiskOverview } from '../types';

const levels = (score: number) =>
  score <= 4
    ? 'low'
    : score <= 9
      ? 'medium'
      : score <= 16
        ? 'high'
        : 'very-high';

export function DashboardPage() {
  const { request } = useAuth();
  const assets = useQuery({
    queryKey: ['assets', 'summary-all'],
    queryFn: () => request<Page<Asset>>('/assets?limit=6'),
  });
  const active = useQuery({
    queryKey: ['assets', 'summary-active'],
    queryFn: () => request<Page<Asset>>('/assets?status=ACTIVE&limit=1'),
  });
  const risk = useQuery({
    queryKey: ['risk-overview'],
    queryFn: () => request<RiskOverview>('/risk-assessments/overview'),
  });
  const alerts = useQuery({
    queryKey: ['risk-alerts'],
    queryFn: () => request<RiskAlert[]>('/risk-alerts'),
  });
  const assessed = risk.data?.items.filter((item) => item.governing) ?? [];
  const highRiskCount = assessed.filter(
    (item) =>
      item.governing &&
      ['HIGH', 'VERY_HIGH'].includes(item.governing.baseLevel),
  ).length;
  const countAt = (l: number, c: number) =>
    assessed.filter((item) => item.governing?.l === l && item.governing.c === c)
      .length;

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">TỔNG QUAN</span>
          <h1>Chỉ số rủi ro và quyết định bảo trì</h1>
          <p>Theo dõi thiết bị cần đánh giá và các trường hợp cần ưu tiên.</p>
        </div>
        <Link className="button-link" to="/risk">
          Xem rủi ro
        </Link>
      </div>
      <div className="stats dashboard-stats">
        <div>
          <span>Cảnh báo an toàn</span>
          <strong>{alerts.data?.length ?? '—'}</strong>
          <small>Cần xem và xử lý</small>
        </div>
        <div>
          <span>Cần đánh giá</span>
          <strong>{risk.data?.incompleteAssets ?? '—'}</strong>
          <small>Thiết bị thiếu kết quả</small>
        </div>
        <div>
          <span>Rủi ro cao</span>
          <strong>{risk.data ? highRiskCount : '—'}</strong>
          <small>Mức cao hoặc rất cao</small>
        </div>
        <div>
          <span>Đang hoạt động</span>
          <strong>{active.data?.total ?? '—'}</strong>
          <small>Trên {assets.data?.total ?? '—'} thiết bị</small>
        </div>
      </div>
      {(assets.error || risk.error || alerts.error) && (
        <p className="alert error" role="alert">
          {assets.error?.message ??
            risk.error?.message ??
            alerts.error?.message}
        </p>
      )}
      <div className="dashboard-grid">
        <section className="panel">
          <div className="section-title">
            <div>
              <h2>Ma trận rủi ro 5 × 5</h2>
              <p>Mỗi thiết bị được đếm một lần theo dạng hỏng chi phối.</p>
            </div>
          </div>
          <div className="matrix-wrap">
            <table
              className="risk-matrix"
              aria-label="Ma trận rủi ro theo khả năng hỏng và hậu quả"
            >
              <thead>
                <tr>
                  <th scope="col">C \ L</th>
                  {[1, 2, 3, 4, 5].map((l) => (
                    <th scope="col" key={l}>
                      {l}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[5, 4, 3, 2, 1].map((c) => (
                  <tr key={c}>
                    <th scope="row">{c}</th>
                    {[1, 2, 3, 4, 5].map((l) => (
                      <td
                        key={l}
                        className={`matrix-${levels(l * c)}`}
                        title={`L=${l}, C=${c}, R=${l * c}`}
                      >
                        <strong>{countAt(l, c)}</strong>
                        <small>R {l * c}</small>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="note">
            L: khả năng hỏng · C: hậu quả. Cờ an toàn được theo dõi riêng.
          </p>
        </section>
        <section className="panel">
          <div className="section-title">
            <div>
              <h2>Ưu tiên hiện tại</h2>
              <p>Kết quả đã được chuyên gia xác nhận.</p>
            </div>
            <Link to="/risk">Xem tất cả →</Link>
          </div>
          <div className="priority-list">
            {assessed.slice(0, 5).map((item, index) => (
              <div className="priority-item" key={item.assetId}>
                <span className="priority-index">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <div>
                  <Link to={`/assets/${item.assetId}`}>
                    {displayDemoText(item.assetCode)}
                  </Link>
                  <small>{item.assetName}</small>
                </div>
                <span
                  className={`risk-tag ${item.governing?.safetyOverride ? 'safety' : levels(item.governing?.r ?? 1)}`}
                >
                  {item.governing?.safetyOverride
                    ? 'An toàn ngay'
                    : riskLevelNames[item.governing?.baseLevel ?? '']}
                </span>
              </div>
            ))}
            {!assessed.length && (
              <p className="empty-state">
                Chưa có đánh giá được xác nhận. Mở trang Rủi ro để bắt đầu.
              </p>
            )}
          </div>
          {!!risk.data?.incompleteAssets && (
            <p className="note">
              {risk.data.incompleteAssets} thiết bị còn dạng hỏng chưa có đánh
              giá xác nhận.
            </p>
          )}
        </section>
      </div>
      <section className="panel">
        <div className="section-title">
          <h2>Thiết bị</h2>
          <Link to="/assets">Xem tất cả →</Link>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Mã thiết bị</th>
                <th>Tên thiết bị</th>
                <th>Vị trí</th>
                <th>Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              {assets.data?.items.map((asset) => (
                <tr key={asset.id}>
                  <td>
                    <Link to={`/assets/${asset.id}`}>
                      {displayDemoText(asset.code)}
                    </Link>
                  </td>
                  <td>{asset.name}</td>
                  <td>{asset.location}</td>
                  <td>
                    <span className={`badge ${asset.status.toLowerCase()}`}>
                      {statusNames[asset.status]}
                    </span>
                  </td>
                </tr>
              ))}
              {!assets.isLoading && !assets.data?.items.length && (
                <tr>
                  <td colSpan={4}>Chưa có thiết bị.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
