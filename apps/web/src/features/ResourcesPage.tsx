import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../auth/AuthProvider';
import type { Asset, Page } from '../types';
import { formatDate, displayDemoText } from '../shared';

type Skill = { id: string; code: string; name: string };
type Technician = { id: string; name: string; employeeCode: string };
type Window = {
  id: string;
  assetId: string;
  assetCode: string;
  startAt: string;
  endAt: string;
  approvedBy: string | null;
};

export function ResourcesPage() {
  const { request, user } = useAuth();
  const cache = useQueryClient();
  const manager = user?.roles.includes('MAINTENANCE_MANAGER');
  const plant = user?.roles.includes('PLANT_MANAGER');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [skill, setSkill] = useState({ code: '', name: '' });
  const [userSkill, setUserSkill] = useState({
    userId: '',
    skillId: '',
    validUntil: '',
  });
  const [availability, setAvailability] = useState({
    userId: '',
    startAt: '',
    endAt: '',
    availableHours: '1',
  });
  const [window, setWindow] = useState({ assetId: '', startAt: '', endAt: '' });
  const skills = useQuery({
    queryKey: ['maintenance-skills'],
    queryFn: () => request<Skill[]>('/maintenance/skills'),
  });
  const technicians = useQuery({
    queryKey: ['maintenance-technicians'],
    queryFn: () => request<Technician[]>('/maintenance/technicians'),
  });
  const windows = useQuery({
    queryKey: ['maintenance-windows'],
    queryFn: () => request<Window[]>('/maintenance/windows'),
  });
  const assets = useQuery({
    queryKey: ['maintenance-assets'],
    queryFn: () => request<Page<Asset>>('/assets?limit=100&offset=0'),
  });

  async function act(label: string, callback: () => Promise<unknown>) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await callback();
      await cache.invalidateQueries({ queryKey: ['maintenance'] });
      setMessage(label);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Không lưu được dữ liệu',
      );
    } finally {
      setBusy(false);
    }
  }
  function submit(
    event: FormEvent,
    label: string,
    callback: () => Promise<unknown>,
  ) {
    event.preventDefault();
    void act(label, callback);
  }
  const toIso = (value: string) => new Date(value).toISOString();

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">NGUỒN LỰC BẢO TRÌ</span>
          <h1>Kỹ năng và lịch dừng máy</h1>
          <p>
            Kiểm tra người thực hiện và cửa sổ dừng máy trước khi gửi phương án
            duyệt.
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
        <h2>Kỹ năng kỹ thuật viên</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Mã</th>
                <th>Kỹ năng</th>
              </tr>
            </thead>
            <tbody>
              {skills.data?.map((item) => (
                <tr key={item.id}>
                  <td>{item.code}</td>
                  <td>{item.name}</td>
                </tr>
              ))}
              {!skills.data?.length && (
                <tr>
                  <td colSpan={2}>Chưa có kỹ năng.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {manager && (
          <div className="form-grid separated">
            <form
              className="stack"
              onSubmit={(event) =>
                submit(event, 'Đã tạo kỹ năng.', () =>
                  request('/maintenance/skills', {
                    method: 'POST',
                    body: JSON.stringify(skill),
                  }),
                )
              }
            >
              <h3>Tạo kỹ năng</h3>
              <label>
                Mã
                <input
                  required
                  value={skill.code}
                  onChange={(e) => setSkill({ ...skill, code: e.target.value })}
                />
              </label>
              <label>
                Tên
                <input
                  required
                  value={skill.name}
                  onChange={(e) => setSkill({ ...skill, name: e.target.value })}
                />
              </label>
              <button disabled={busy}>Lưu kỹ năng</button>
            </form>
            <form
              className="stack"
              onSubmit={(event) =>
                submit(event, 'Đã gán kỹ năng.', () =>
                  request('/maintenance/user-skills', {
                    method: 'POST',
                    body: JSON.stringify({
                      ...userSkill,
                      validUntil: userSkill.validUntil
                        ? `${userSkill.validUntil}T00:00:00Z`
                        : undefined,
                    }),
                  }),
                )
              }
            >
              <h3>Gán kỹ năng</h3>
              <label>
                Kỹ thuật viên
                <select
                  required
                  value={userSkill.userId}
                  onChange={(e) =>
                    setUserSkill({ ...userSkill, userId: e.target.value })
                  }
                >
                  <option value="">Chọn</option>
                  {technicians.data?.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Kỹ năng
                <select
                  required
                  value={userSkill.skillId}
                  onChange={(e) =>
                    setUserSkill({ ...userSkill, skillId: e.target.value })
                  }
                >
                  <option value="">Chọn</option>
                  {skills.data?.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Hiệu lực đến (để trống nếu vô thời hạn)
                <input
                  type="date"
                  value={userSkill.validUntil}
                  onChange={(e) =>
                    setUserSkill({ ...userSkill, validUntil: e.target.value })
                  }
                />
              </label>
              <button disabled={busy}>Gán kỹ năng</button>
            </form>
          </div>
        )}
      </section>
      <section className="panel">
        <h2>Giờ sẵn sàng</h2>
        <p className="note">
          Giờ sẵn sàng được xét theo khoảng thực hiện dự kiến khi gửi phiếu.
        </p>
        {manager && (
          <form
            className="form-grid"
            onSubmit={(event) =>
              submit(event, 'Đã ghi lịch sẵn sàng.', () =>
                request('/maintenance/availability', {
                  method: 'POST',
                  body: JSON.stringify({
                    ...availability,
                    startAt: toIso(availability.startAt),
                    endAt: toIso(availability.endAt),
                    availableHours: Number(availability.availableHours),
                  }),
                }),
              )
            }
          >
            <label>
              Kỹ thuật viên
              <select
                required
                value={availability.userId}
                onChange={(e) =>
                  setAvailability({ ...availability, userId: e.target.value })
                }
              >
                <option value="">Chọn</option>
                {technicians.data?.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Từ
              <input
                type="datetime-local"
                required
                value={availability.startAt}
                onChange={(e) =>
                  setAvailability({ ...availability, startAt: e.target.value })
                }
              />
            </label>
            <label>
              Đến
              <input
                type="datetime-local"
                required
                value={availability.endAt}
                onChange={(e) =>
                  setAvailability({ ...availability, endAt: e.target.value })
                }
              />
            </label>
            <label>
              Số giờ có thể làm
              <input
                type="number"
                min="0.01"
                step="0.01"
                required
                value={availability.availableHours}
                onChange={(e) =>
                  setAvailability({
                    ...availability,
                    availableHours: e.target.value,
                  })
                }
              />
            </label>
            <div className="full">
              <button disabled={busy}>Lưu lịch</button>
            </div>
          </form>
        )}
      </section>
      <section className="panel">
        <h2>Cửa sổ dừng máy</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Thiết bị</th>
                <th>Bắt đầu</th>
                <th>Kết thúc</th>
                <th>Trạng thái</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {windows.data?.map((item) => (
                <tr key={item.id}>
                  <td>{displayDemoText(item.assetCode)}</td>
                  <td>{formatDate(item.startAt)}</td>
                  <td>{formatDate(item.endAt)}</td>
                  <td>{item.approvedBy ? 'Đã duyệt' : 'Chờ duyệt'}</td>
                  <td>
                    {plant && !item.approvedBy && (
                      <button
                        disabled={busy}
                        onClick={() =>
                          void act('Đã duyệt cửa sổ dừng máy.', () =>
                            request(`/maintenance/windows/${item.id}/approve`, {
                              method: 'POST',
                            }),
                          )
                        }
                      >
                        Duyệt
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {!windows.data?.length && (
                <tr>
                  <td colSpan={5}>Chưa có lịch dừng máy.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {manager && (
          <form
            className="form-grid separated"
            onSubmit={(event) =>
              submit(event, 'Đã đề xuất cửa sổ dừng máy.', () =>
                request('/maintenance/windows', {
                  method: 'POST',
                  body: JSON.stringify({
                    assetId: window.assetId,
                    startAt: toIso(window.startAt),
                    endAt: toIso(window.endAt),
                  }),
                }),
              )
            }
          >
            <label>
              Thiết bị
              <select
                required
                value={window.assetId}
                onChange={(e) =>
                  setWindow({ ...window, assetId: e.target.value })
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
              Từ
              <input
                type="datetime-local"
                required
                value={window.startAt}
                onChange={(e) =>
                  setWindow({ ...window, startAt: e.target.value })
                }
              />
            </label>
            <label>
              Đến
              <input
                type="datetime-local"
                required
                value={window.endAt}
                onChange={(e) =>
                  setWindow({ ...window, endAt: e.target.value })
                }
              />
            </label>
            <div className="full">
              <button disabled={busy}>Đề xuất lịch</button>
            </div>
          </form>
        )}
      </section>
    </>
  );
}
