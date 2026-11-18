import { useEffect, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { z } from 'zod';
import { useAuth } from '../auth/AuthProvider';
import {
  canManageAssets,
  canRecordReadings,
  canUpdateIncidents,
  formatDate,
  formatMoney,
  displayDemoText,
  statusNames,
} from '../shared';
import type { Asset, Incident, Page, Reading } from '../types';

function localNow(): string {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 16);
}
function isoFromLocal(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new Error('Ngày giờ không hợp lệ');
  return date.toISOString();
}

const modeSchema = z.object({
  description: z.string().trim().min(3).max(250),
  cause: z.string().max(250),
  consequence: z.string().max(300),
});
const readingSchema = z.object({
  parameter: z
    .string()
    .regex(
      /^[A-Z][A-Z0-9_]{1,39}$/,
      'Mã thông số dùng chữ in hoa và dấu gạch dưới',
    ),
  value: z.string(),
  unit: z.string().trim().min(1).max(20),
  measuredAt: z.string().min(1),
  quality: z.enum(['VALID', 'SUSPECT']),
});
const incidentSchema = z.object({
  failureModeId: z.string().min(1),
  startedAt: z.string().min(1),
  description: z.string().trim().min(5).max(500),
  confirmedLossVnd: z.string(),
});

export function AssetDetailPage() {
  const { id } = useParams();
  const { request, user } = useAuth();
  const queryClient = useQueryClient();
  const manager = canManageAssets(user?.roles ?? []);
  const recorder = canRecordReadings(user?.roles ?? []);
  const incidentEditor = canUpdateIncidents(user?.roles ?? []);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState({
    name: '',
    location: '',
    operatingSince: '',
    operatingHours: '0',
    status: 'ACTIVE',
  });
  const [mode, setMode] = useState({
    description: '',
    cause: '',
    consequence: '',
  });
  const [reading, setReading] = useState({
    parameter: 'TEMPERATURE',
    value: '',
    unit: '°C',
    measuredAt: localNow(),
    quality: 'VALID' as const,
  });
  const [incident, setIncident] = useState({
    failureModeId: '',
    startedAt: localNow(),
    description: '',
    confirmedLossVnd: '',
  });
  const asset = useQuery({
    queryKey: ['asset', id],
    queryFn: () => request<Asset>(`/assets/${id}`),
    enabled: !!id,
  });
  const readings = useQuery({
    queryKey: ['readings', id],
    queryFn: () => request<Page<Reading>>(`/readings?assetId=${id}&limit=50`),
    enabled: !!id,
  });
  const incidents = useQuery({
    queryKey: ['incidents', id],
    queryFn: () => request<Page<Incident>>(`/incidents?assetId=${id}&limit=50`),
    enabled: !!id,
  });

  useEffect(() => {
    if (!asset.data) return;
    setEdit({
      name: asset.data.name,
      location: asset.data.location,
      operatingSince: asset.data.operatingSince?.slice(0, 10) ?? '',
      operatingHours: asset.data.operatingHours,
      status: asset.data.status,
    });
  }, [asset.data]);

  async function saveAsset(event: FormEvent) {
    event.preventDefault();
    if (!id) return;
    const hours = Number(edit.operatingHours);
    if (
      edit.name.trim().length < 2 ||
      edit.location.trim().length < 2 ||
      !Number.isFinite(hours) ||
      hours < 0
    ) {
      setError('Kiểm tra tên, vị trí và giờ vận hành');
      return;
    }
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await request(`/assets/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: edit.name.trim(),
          location: edit.location.trim(),
          status: edit.status,
          operatingHours: hours,
          ...(edit.operatingSince
            ? { operatingSince: edit.operatingSince }
            : {}),
        }),
      });
      await queryClient.invalidateQueries({ queryKey: ['asset', id] });
      await queryClient.invalidateQueries({ queryKey: ['assets'] });
      setMessage('Đã cập nhật thiết bị.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Không lưu được');
    } finally {
      setBusy(false);
    }
  }

  async function addMode(event: FormEvent) {
    event.preventDefault();
    if (!id) return;
    const parsed = modeSchema.safeParse(mode);
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await request(`/assets/${id}/failure-modes`, {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      setMode({ description: '', cause: '', consequence: '' });
      await queryClient.invalidateQueries({ queryKey: ['asset', id] });
      setMessage('Đã thêm dạng hỏng.');
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Không thêm được dạng hỏng',
      );
    } finally {
      setBusy(false);
    }
  }

  async function toggleMode(modeId: string, active: boolean) {
    if (!id) return;
    setError('');
    setMessage('');
    try {
      await request(`/assets/${id}/failure-modes/${modeId}`, {
        method: 'PATCH',
        body: JSON.stringify({ active }),
      });
      await queryClient.invalidateQueries({ queryKey: ['asset', id] });
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Không cập nhật được dạng hỏng',
      );
    }
  }

  async function addReading(event: FormEvent) {
    event.preventDefault();
    if (!id) return;
    const parsed = readingSchema.safeParse(reading);
    const value = Number(reading.value);
    if (!parsed.success || !reading.value.trim() || !Number.isFinite(value)) {
      setError(
        parsed.success
          ? 'Giá trị đo phải là số'
          : parsed.error.issues[0].message,
      );
      return;
    }
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await request('/readings', {
        method: 'POST',
        body: JSON.stringify({
          assetId: id,
          parameter: parsed.data.parameter,
          value,
          unit: parsed.data.unit,
          measuredAt: isoFromLocal(parsed.data.measuredAt),
          quality: parsed.data.quality,
        }),
      });
      setReading({ ...reading, value: '', measuredAt: localNow() });
      await queryClient.invalidateQueries({ queryKey: ['readings', id] });
      setMessage('Đã ghi nhận số đo.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Không lưu được số đo');
    } finally {
      setBusy(false);
    }
  }

  async function addIncident(event: FormEvent) {
    event.preventDefault();
    if (!id) return;
    const parsed = incidentSchema.safeParse(incident);
    const loss = incident.confirmedLossVnd
      ? Number(incident.confirmedLossVnd)
      : null;
    if (
      !parsed.success ||
      (loss !== null && (!Number.isFinite(loss) || loss < 0))
    ) {
      setError(
        parsed.success
          ? 'Tổn thất phải là số không âm'
          : parsed.error.issues[0].message,
      );
      return;
    }
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await request('/incidents', {
        method: 'POST',
        body: JSON.stringify({
          failureModeId: parsed.data.failureModeId,
          startedAt: isoFromLocal(parsed.data.startedAt),
          description: parsed.data.description,
          ...(loss !== null ? { confirmedLossVnd: loss } : {}),
        }),
      });
      setIncident({
        failureModeId: '',
        startedAt: localNow(),
        description: '',
        confirmedLossVnd: '',
      });
      await queryClient.invalidateQueries({ queryKey: ['incidents', id] });
      setMessage('Đã ghi nhận sự cố.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Không lưu được sự cố');
    } finally {
      setBusy(false);
    }
  }

  async function restoreIncident(incidentId: string) {
    if (
      !window.confirm('Xác nhận thiết bị đã khôi phục tại thời điểm hiện tại?')
    )
      return;
    setError('');
    setMessage('');
    try {
      await request(`/incidents/${incidentId}`, {
        method: 'PATCH',
        body: JSON.stringify({ restoredAt: new Date().toISOString() }),
      });
      await queryClient.invalidateQueries({ queryKey: ['incidents', id] });
      setMessage('Đã cập nhật thời điểm khôi phục.');
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Không cập nhật được sự cố',
      );
    }
  }

  if (asset.isLoading) return <p>Đang tải thiết bị…</p>;
  if (asset.error)
    return (
      <p className="alert error" role="alert">
        {asset.error.message}
      </p>
    );
  if (!asset.data) return null;
  const current = asset.data;

  return (
    <>
      <div className="page-heading">
        <div>
          <Link className="back-link" to="/assets">
            ← Danh sách thiết bị
          </Link>
          <span className="eyebrow">{displayDemoText(current.code)}</span>
          <h1>{current.name}</h1>
          <p>
            {current.location} ·{' '}
            <span className={`badge ${current.status.toLowerCase()}`}>
              {statusNames[current.status]}
            </span>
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
        <h2>Hồ sơ thiết bị</h2>
        <div className="details-grid">
          <div>
            <span>Ngày vận hành</span>
            <strong>{current.operatingSince?.slice(0, 10) ?? 'Chưa có'}</strong>
          </div>
          <div>
            <span>Giờ vận hành</span>
            <strong>{current.operatingHours}</strong>
          </div>
          <div>
            <span>Số dạng hỏng</span>
            <strong>{current.failureModes?.length ?? 0}</strong>
          </div>
        </div>
        {manager && (
          <form
            onSubmit={(event) => void saveAsset(event)}
            className="form-grid separated"
          >
            <label>
              Tên thiết bị
              <input
                value={edit.name}
                onChange={(event) =>
                  setEdit({ ...edit, name: event.target.value })
                }
              />
            </label>
            <label>
              Vị trí
              <input
                value={edit.location}
                onChange={(event) =>
                  setEdit({ ...edit, location: event.target.value })
                }
              />
            </label>
            <label>
              Ngày vận hành
              <input
                type="date"
                value={edit.operatingSince}
                onChange={(event) =>
                  setEdit({ ...edit, operatingSince: event.target.value })
                }
              />
            </label>
            <label>
              Giờ vận hành
              <input
                type="number"
                min="0"
                step="0.01"
                value={edit.operatingHours}
                onChange={(event) =>
                  setEdit({ ...edit, operatingHours: event.target.value })
                }
              />
            </label>
            <label>
              Trạng thái
              <select
                value={edit.status}
                onChange={(event) =>
                  setEdit({ ...edit, status: event.target.value })
                }
              >
                <option value="ACTIVE">Đang hoạt động</option>
                <option value="STOPPED">Đang dừng</option>
                <option value="RETIRED">Ngừng quản lý</option>
              </select>
            </label>
            <div className="form-action">
              <button disabled={busy}>Lưu thay đổi</button>
            </div>
          </form>
        )}
      </section>
      <section className="panel">
        <div className="section-title">
          <h2>Dạng hỏng</h2>
          <span>{current.failureModes?.length ?? 0} mục</span>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Mô tả</th>
                <th>Nguyên nhân</th>
                <th>Hậu quả</th>
                <th>Hiệu lực</th>
                <th>Rủi ro</th>
                {manager && <th>Thao tác</th>}
              </tr>
            </thead>
            <tbody>
              {current.failureModes?.map((item) => (
                <tr key={item.id}>
                  <td>{displayDemoText(item.description)}</td>
                  <td>{item.cause || '—'}</td>
                  <td>{item.consequence || '—'}</td>
                  <td>{item.active ? 'Có' : 'Không'}</td>
                  <td>
                    {item.active ? (
                      <Link
                        to={`/risk?assetId=${current.id}&modeId=${item.id}`}
                      >
                        Xem đánh giá
                      </Link>
                    ) : (
                      'Không áp dụng'
                    )}
                  </td>
                  {manager && (
                    <td>
                      <button
                        className="text-button"
                        onClick={() => void toggleMode(item.id, !item.active)}
                      >
                        {item.active ? 'Ngừng dùng' : 'Kích hoạt'}
                      </button>
                    </td>
                  )}
                </tr>
              ))}
              {!current.failureModes?.length && (
                <tr>
                  <td colSpan={manager ? 6 : 5}>Chưa có dạng hỏng.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {manager && (
          <form
            onSubmit={(event) => void addMode(event)}
            className="form-grid separated"
          >
            <label>
              Mô tả dạng hỏng
              <input
                value={mode.description}
                onChange={(event) =>
                  setMode({ ...mode, description: event.target.value })
                }
                required
              />
            </label>
            <label>
              Nguyên nhân
              <input
                value={mode.cause}
                onChange={(event) =>
                  setMode({ ...mode, cause: event.target.value })
                }
              />
            </label>
            <label>
              Hậu quả
              <input
                value={mode.consequence}
                onChange={(event) =>
                  setMode({ ...mode, consequence: event.target.value })
                }
              />
            </label>
            <div className="form-action">
              <button disabled={busy}>Thêm dạng hỏng</button>
            </div>
          </form>
        )}
      </section>
      <section className="panel">
        <div className="section-title">
          <h2>Số đo tình trạng</h2>
          <span>{readings.data?.total ?? 0} bản ghi</span>
        </div>
        {readings.error && (
          <p className="alert error">{readings.error.message}</p>
        )}
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Thời điểm</th>
                <th>Thông số</th>
                <th>Giá trị</th>
                <th>Chất lượng</th>
                <th>Nguồn</th>
              </tr>
            </thead>
            <tbody>
              {readings.data?.items.map((item) => (
                <tr key={item.id}>
                  <td>{formatDate(item.measuredAt)}</td>
                  <td>{item.parameter}</td>
                  <td>
                    {item.value} {item.unit}
                  </td>
                  <td>
                    {item.quality === 'VALID' ? 'Hợp lệ' : 'Cần kiểm tra'}
                  </td>
                  <td>
                    {item.source === 'MANUAL' || item.source === 'DEMO'
                      ? 'Nhập dữ liệu'
                      : item.source}
                  </td>
                </tr>
              ))}
              {!readings.data?.items.length && (
                <tr>
                  <td colSpan={5}>Chưa có số đo.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {recorder && (
          <form
            onSubmit={(event) => void addReading(event)}
            className="form-grid separated"
          >
            <label>
              Thông số
              <input
                value={reading.parameter}
                onChange={(event) =>
                  setReading({
                    ...reading,
                    parameter: event.target.value.toUpperCase(),
                  })
                }
                required
              />
            </label>
            <label>
              Giá trị
              <input
                type="number"
                step="0.000001"
                value={reading.value}
                onChange={(event) =>
                  setReading({ ...reading, value: event.target.value })
                }
                required
              />
            </label>
            <label>
              Đơn vị
              <input
                value={reading.unit}
                onChange={(event) =>
                  setReading({ ...reading, unit: event.target.value })
                }
                required
              />
            </label>
            <label>
              Thời điểm đo
              <input
                type="datetime-local"
                value={reading.measuredAt}
                onChange={(event) =>
                  setReading({ ...reading, measuredAt: event.target.value })
                }
                required
              />
            </label>
            <label>
              Chất lượng
              <select
                value={reading.quality}
                onChange={(event) =>
                  setReading({
                    ...reading,
                    quality: event.target.value as typeof reading.quality,
                  })
                }
              >
                <option value="VALID">Hợp lệ</option>
                <option value="SUSPECT">Cần kiểm tra</option>
              </select>
            </label>
            <div className="form-action">
              <button disabled={busy}>Ghi số đo</button>
            </div>
          </form>
        )}
      </section>
      <section className="panel">
        <div className="section-title">
          <h2>Sự cố</h2>
          <span>{incidents.data?.total ?? 0} bản ghi</span>
        </div>
        {incidents.error && (
          <p className="alert error">{incidents.error.message}</p>
        )}
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Bắt đầu</th>
                <th>Dạng hỏng</th>
                <th>Mô tả</th>
                <th>Khôi phục</th>
                <th>Tổn thất</th>
                {incidentEditor && <th>Thao tác</th>}
              </tr>
            </thead>
            <tbody>
              {incidents.data?.items.map((item) => (
                <tr key={item.id}>
                  <td>{formatDate(item.startedAt)}</td>
                  <td>{item.failureMode}</td>
                  <td>{displayDemoText(item.description)}</td>
                  <td>{formatDate(item.restoredAt)}</td>
                  <td>{formatMoney(item.confirmedLossVnd)}</td>
                  {incidentEditor && (
                    <td>
                      {!item.restoredAt && (
                        <button
                          className="text-button"
                          onClick={() => void restoreIncident(item.id)}
                        >
                          Đã khôi phục
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
              {!incidents.data?.items.length && (
                <tr>
                  <td colSpan={incidentEditor ? 6 : 5}>Chưa ghi nhận sự cố.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {recorder && (
          <form
            onSubmit={(event) => void addIncident(event)}
            className="form-grid separated"
          >
            <label>
              Dạng hỏng
              <select
                value={incident.failureModeId}
                onChange={(event) =>
                  setIncident({
                    ...incident,
                    failureModeId: event.target.value,
                  })
                }
                required
              >
                <option value="">Chọn dạng hỏng</option>
                {current.failureModes
                  ?.filter((item) => item.active)
                  .map((item) => (
                    <option key={item.id} value={item.id}>
                      {displayDemoText(item.description)}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Thời điểm bắt đầu
              <input
                type="datetime-local"
                value={incident.startedAt}
                onChange={(event) =>
                  setIncident({ ...incident, startedAt: event.target.value })
                }
                required
              />
            </label>
            <label>
              Tổn thất xác nhận (VND)
              <input
                type="number"
                min="0"
                step="0.01"
                value={incident.confirmedLossVnd}
                onChange={(event) =>
                  setIncident({
                    ...incident,
                    confirmedLossVnd: event.target.value,
                  })
                }
              />
            </label>
            <label className="full">
              Mô tả sự cố
              <textarea
                value={incident.description}
                onChange={(event) =>
                  setIncident({ ...incident, description: event.target.value })
                }
                required
              />
            </label>
            <div className="full">
              <button
                disabled={
                  busy || !current.failureModes?.some((item) => item.active)
                }
              >
                Ghi sự cố
              </button>
            </div>
          </form>
        )}
      </section>
    </>
  );
}
