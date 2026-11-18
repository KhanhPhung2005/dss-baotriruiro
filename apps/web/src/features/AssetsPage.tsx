import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { useAuth } from '../auth/AuthProvider';
import { canManageAssets, statusNames, displayDemoText } from '../shared';
import type { Asset, Page } from '../types';

const createSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9._-]{2,30}$/, 'Mã thiết bị phải có 2–30 ký tự hợp lệ'),
  name: z.string().trim().min(2, 'Tên thiết bị quá ngắn').max(150),
  location: z.string().trim().min(2, 'Vị trí quá ngắn').max(150),
  operatingSince: z.string(),
  operatingHours: z.string(),
  status: z.enum(['ACTIVE', 'STOPPED', 'RETIRED']),
});

export function AssetsPage() {
  const { request, user } = useAuth();
  const queryClient = useQueryClient();
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [offset, setOffset] = useState(0);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    code: '',
    name: '',
    location: '',
    operatingSince: '',
    operatingHours: '0',
    status: 'ACTIVE' as const,
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const manager = canManageAssets(user?.roles ?? []);
  const assets = useQuery({
    queryKey: ['assets', search, status, offset],
    queryFn: () => {
      const params = new URLSearchParams({
        limit: '20',
        offset: String(offset),
      });
      if (search) params.set('q', search);
      if (status) params.set('status', status);
      return request<Page<Asset>>(`/assets?${params}`);
    },
  });

  async function create(event: FormEvent) {
    event.preventDefault();
    const parsed = createSchema.safeParse(form);
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }
    const hours = Number(parsed.data.operatingHours);
    if (!Number.isFinite(hours) || hours < 0) {
      setError('Giờ vận hành phải là số không âm');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await request('/assets', {
        method: 'POST',
        body: JSON.stringify({
          code: parsed.data.code.toUpperCase(),
          name: parsed.data.name,
          location: parsed.data.location,
          status: parsed.data.status,
          operatingHours: hours,
          ...(parsed.data.operatingSince
            ? { operatingSince: parsed.data.operatingSince }
            : {}),
        }),
      });
      setForm({
        code: '',
        name: '',
        location: '',
        operatingSince: '',
        operatingHours: '0',
        status: 'ACTIVE',
      });
      setShowForm(false);
      await queryClient.invalidateQueries({ queryKey: ['assets'] });
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Không lưu được thiết bị',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">DỮ LIỆU NỀN</span>
          <h1>Thiết bị</h1>
          <p>Tìm kiếm tài sản, xem dạng hỏng và ghi nhận tình trạng.</p>
        </div>
        {manager && (
          <button
            onClick={() => {
              setShowForm(!showForm);
              setError('');
            }}
          >
            {showForm ? 'Đóng biểu mẫu' : '+ Thêm thiết bị'}
          </button>
        )}
      </div>
      {showForm && manager && (
        <section className="panel">
          <h2>Thêm thiết bị</h2>
          <form onSubmit={(event) => void create(event)} className="form-grid">
            <label>
              Mã thiết bị
              <input
                value={form.code}
                onChange={(event) =>
                  setForm({ ...form, code: event.target.value })
                }
                required
              />
            </label>
            <label>
              Tên thiết bị
              <input
                value={form.name}
                onChange={(event) =>
                  setForm({ ...form, name: event.target.value })
                }
                required
              />
            </label>
            <label>
              Vị trí
              <input
                value={form.location}
                onChange={(event) =>
                  setForm({ ...form, location: event.target.value })
                }
                required
              />
            </label>
            <label>
              Ngày vận hành
              <input
                type="date"
                value={form.operatingSince}
                onChange={(event) =>
                  setForm({ ...form, operatingSince: event.target.value })
                }
              />
            </label>
            <label>
              Giờ vận hành
              <input
                type="number"
                min="0"
                step="0.01"
                value={form.operatingHours}
                onChange={(event) =>
                  setForm({ ...form, operatingHours: event.target.value })
                }
              />
            </label>
            <label>
              Trạng thái
              <select
                value={form.status}
                onChange={(event) =>
                  setForm({
                    ...form,
                    status: event.target.value as typeof form.status,
                  })
                }
              >
                <option value="ACTIVE">Đang hoạt động</option>
                <option value="STOPPED">Đang dừng</option>
                <option value="RETIRED">Ngừng quản lý</option>
              </select>
            </label>
            {error && (
              <p className="alert error full" role="alert">
                {error}
              </p>
            )}
            <div className="full">
              <button disabled={busy}>
                {busy ? 'Đang lưu…' : 'Lưu thiết bị'}
              </button>
            </div>
          </form>
        </section>
      )}
      <section className="panel">
        <div className="toolbar">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              setOffset(0);
              setSearch(searchInput.trim());
            }}
          >
            <input
              aria-label="Tìm thiết bị"
              placeholder="Mã, tên hoặc vị trí…"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
            />
            <button type="submit">Tìm</button>
          </form>
          <select
            aria-label="Lọc trạng thái"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setOffset(0);
            }}
          >
            <option value="">Mọi trạng thái</option>
            <option value="ACTIVE">Đang hoạt động</option>
            <option value="STOPPED">Đang dừng</option>
            <option value="RETIRED">Ngừng quản lý</option>
          </select>
        </div>
        {assets.error && (
          <p className="alert error" role="alert">
            {assets.error.message}
          </p>
        )}
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Mã</th>
                <th>Tên thiết bị</th>
                <th>Vị trí</th>
                <th>Dạng hỏng</th>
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
                  <td>{asset.failureModeCount ?? 0}</td>
                  <td>
                    <span className={`badge ${asset.status.toLowerCase()}`}>
                      {statusNames[asset.status]}
                    </span>
                  </td>
                </tr>
              ))}
              {!assets.isLoading && !assets.data?.items.length && (
                <tr>
                  <td colSpan={5}>Không tìm thấy thiết bị.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="pager">
          <span>
            {assets.isLoading
              ? 'Đang tải…'
              : `${assets.data?.total ?? 0} thiết bị`}
          </span>
          <div>
            <button
              className="ghost"
              disabled={offset === 0}
              onClick={() => setOffset(Math.max(0, offset - 20))}
            >
              Trước
            </button>
            <button
              className="ghost"
              disabled={offset + 20 >= (assets.data?.total ?? 0)}
              onClick={() => setOffset(offset + 20)}
            >
              Sau
            </button>
          </div>
        </div>
      </section>
    </>
  );
}
