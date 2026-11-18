import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../auth/AuthProvider';
import type { Asset, FailureMode, Page } from '../types';
import { formatDate, displayDemoText } from '../shared';

type Threshold = {
  id: string;
  assetCode: string;
  parameter: string;
  unit: string;
  minValue: string | null;
  maxValue: string | null;
  severity: string;
  active: boolean;
};
type Anomaly = {
  id: string;
  status: 'NEW' | 'CONFIRMED' | 'DISMISSED';
  assetCode: string;
  parameter: string;
  value: string;
  unit: string;
  measuredAt: string;
  minValue: string | null;
  maxValue: string | null;
  severity: string;
  incidentId: string | null;
};

export function SensorMonitoringPage() {
  const { request, user } = useAuth();
  const cache = useQueryClient();
  const canConfigure = user?.roles.some(
    (role) => role === 'RELIABILITY_EXPERT' || role === 'MAINTENANCE_MANAGER',
  );
  const canReview = user?.roles.some(
    (role) => role === 'RELIABILITY_EXPERT' || role === 'TECHNICIAN',
  );
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    assetId: '',
    failureModeId: '',
    parameter: 'TEMP',
    unit: 'C',
    minValue: '',
    maxValue: '',
    severity: 'HIGH',
  });
  const [selectedAnomaly, setSelectedAnomaly] = useState('');
  const [reason, setReason] = useState('');
  const assets = useQuery({
    queryKey: ['monitor-assets'],
    queryFn: () => request<Page<Asset>>('/assets?limit=100&offset=0'),
  });
  const asset = useQuery({
    queryKey: ['monitor-asset', form.assetId],
    enabled: !!form.assetId,
    queryFn: () => request<Asset>(`/assets/${form.assetId}`),
  });
  const thresholds = useQuery({
    queryKey: ['monitor-thresholds'],
    queryFn: () => request<Threshold[]>('/sensor-monitoring/thresholds'),
  });
  const anomalies = useQuery({
    queryKey: ['monitor-anomalies'],
    queryFn: () => request<Anomaly[]>('/sensor-monitoring/anomalies'),
    refetchInterval: 30_000,
  });

  async function act(label: string, callback: () => Promise<unknown>) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await callback();
      await cache.invalidateQueries({ queryKey: ['monitor'] });
      await cache.invalidateQueries({ queryKey: ['risk-alerts'] });
      setMessage(label);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Không thực hiện được thao tác',
      );
    } finally {
      setBusy(false);
    }
  }
  function save(event: FormEvent) {
    event.preventDefault();
    void act('Đã lưu ngưỡng đo.', () =>
      request('/sensor-monitoring/thresholds', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          minValue: form.minValue === '' ? undefined : Number(form.minValue),
          maxValue: form.maxValue === '' ? undefined : Number(form.maxValue),
        }),
      }),
    );
  }
  function review(outcome: 'confirm' | 'dismiss') {
    void act(
      outcome === 'confirm' ? 'Đã xác nhận sự cố.' : 'Đã loại cảnh báo sai.',
      () =>
        request(`/sensor-monitoring/anomalies/${selectedAnomaly}/${outcome}`, {
          method: 'POST',
          body: JSON.stringify({ reason: reason.trim() }),
        }),
    );
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">GIÁM SÁT TÌNH TRẠNG</span>
          <h1>Số đo bất thường</h1>
          <p>
            Đặt ngưỡng theo thiết bị; người có chuyên môn xác minh trước khi ghi
            thành sự cố.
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
      <section className="panel">
        <h2>Ngưỡng đo</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Thiết bị</th>
                <th>Thông số</th>
                <th>Khoảng hợp lệ</th>
                <th>Mức</th>
                <th>Trạng thái</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {thresholds.data?.map((item) => (
                <tr key={item.id}>
                  <td>{displayDemoText(item.assetCode)}</td>
                  <td>
                    {item.parameter} ({item.unit})
                  </td>
                  <td>
                    {item.minValue ?? '—'} đến {item.maxValue ?? '—'}
                  </td>
                  <td>{item.severity}</td>
                  <td>{item.active ? 'Đang dùng' : 'Ngừng dùng'}</td>
                  <td>
                    {canConfigure && item.active && (
                      <button
                        className="text-button"
                        disabled={busy}
                        onClick={() =>
                          void act('Đã ngừng ngưỡng đo.', () =>
                            request(
                              `/sensor-monitoring/thresholds/${item.id}/deactivate`,
                              { method: 'POST' },
                            ),
                          )
                        }
                      >
                        Ngừng dùng
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {!thresholds.data?.length && (
                <tr>
                  <td colSpan={6}>Chưa cấu hình ngưỡng đo.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {canConfigure && (
          <form className="form-grid separated" onSubmit={save}>
            <label>
              Thiết bị
              <select
                required
                value={form.assetId}
                onChange={(e) =>
                  setForm({
                    ...form,
                    assetId: e.target.value,
                    failureModeId: '',
                  })
                }
              >
                <option value="">Chọn</option>
                {assets.data?.items.map((item) => (
                  <option key={item.id} value={item.id}>
                    {displayDemoText(item.code)} · {item.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Dạng hỏng
              <select
                required
                value={form.failureModeId}
                onChange={(e) =>
                  setForm({ ...form, failureModeId: e.target.value })
                }
              >
                <option value="">Chọn</option>
                {asset.data?.failureModes
                  ?.filter((mode: FailureMode) => mode.active)
                  .map((mode) => (
                    <option key={mode.id} value={mode.id}>
                      {displayDemoText(mode.description)}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Thông số
              <input
                required
                value={form.parameter}
                onChange={(e) =>
                  setForm({ ...form, parameter: e.target.value.toUpperCase() })
                }
              />
            </label>
            <label>
              Đơn vị
              <input
                required
                value={form.unit}
                onChange={(e) => setForm({ ...form, unit: e.target.value })}
              />
            </label>
            <label>
              Giới hạn dưới
              <input
                type="number"
                step="0.000001"
                value={form.minValue}
                onChange={(e) => setForm({ ...form, minValue: e.target.value })}
              />
            </label>
            <label>
              Giới hạn trên
              <input
                type="number"
                step="0.000001"
                value={form.maxValue}
                onChange={(e) => setForm({ ...form, maxValue: e.target.value })}
              />
            </label>
            <label>
              Mức cảnh báo
              <select
                value={form.severity}
                onChange={(e) => setForm({ ...form, severity: e.target.value })}
              >
                <option value="HIGH">Cao</option>
                <option value="URGENT">Khẩn</option>
              </select>
            </label>
            <div className="full">
              <button disabled={busy}>Lưu ngưỡng</button>
            </div>
          </form>
        )}
      </section>
      <section className="panel">
        <h2>Danh sách bất thường</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Thời điểm đo</th>
                <th>Thiết bị</th>
                <th>Thông số</th>
                <th>Giá trị</th>
                <th>Trạng thái</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {anomalies.data?.map((item) => (
                <tr key={item.id}>
                  <td>{formatDate(item.measuredAt)}</td>
                  <td>{displayDemoText(item.assetCode)}</td>
                  <td>{item.parameter}</td>
                  <td>
                    {item.value} {item.unit}
                  </td>
                  <td>
                    {item.status === 'NEW'
                      ? 'Cần xác minh'
                      : item.status === 'CONFIRMED'
                        ? 'Đã xác nhận sự cố'
                        : 'Báo sai'}
                  </td>
                  <td>
                    {canReview && item.status === 'NEW' && (
                      <button
                        className="text-button"
                        onClick={() => setSelectedAnomaly(item.id)}
                      >
                        Xác minh
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {!anomalies.data?.length && (
                <tr>
                  <td colSpan={6}>Chưa có số đo vượt ngưỡng.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {canReview && selectedAnomaly && (
          <div className="form-grid separated">
            <h3 className="full">Xác minh bất thường #{selectedAnomaly}</h3>
            <label className="full">
              Kết quả kiểm tra thực tế
              <textarea
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
            <div className="full">
              <button
                disabled={busy || reason.trim().length < 10}
                onClick={() => review('confirm')}
              >
                Xác nhận sự cố
              </button>{' '}
              <button
                className="ghost"
                disabled={busy || reason.trim().length < 10}
                onClick={() => review('dismiss')}
              >
                Báo sai
              </button>
            </div>
          </div>
        )}
      </section>
    </>
  );
}
