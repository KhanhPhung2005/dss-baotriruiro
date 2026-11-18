import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../auth/AuthProvider';
import { displayDemoText } from '../shared';
import type { ReadingRequirement, RuleSet } from '../types';

function parseRequirements(text: string): ReadingRequirement[] {
  const result = text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [parameter, age] = line.split(':').map((part) => part.trim());
      const maxAgeHours = Number(age);
      if (
        !/^[A-Z][A-Z0-9_]{1,39}$/.test(parameter) ||
        !Number.isInteger(maxAgeHours) ||
        maxAgeHours < 1 ||
        maxAgeHours > 8760
      )
        throw new Error('Mỗi dòng cần dạng THONG_SO:GIO, ví dụ TEMP:24.');
      return { parameter, maxAgeHours };
    });
  if (!result.length) throw new Error('Cần ít nhất một thông số đo bắt buộc.');
  if (new Set(result.map((item) => item.parameter)).size !== result.length)
    throw new Error('Thông số đo bị trùng.');
  return result;
}

export function RuleSetsPage() {
  const { user, request } = useAuth();
  const queryClient = useQueryClient();
  const expert = user?.roles.includes('RELIABILITY_EXPERT');
  const approver = user?.roles.includes('PLANT_MANAGER');
  const rules = useQuery({
    queryKey: ['rule-sets'],
    queryFn: () => request<RuleSet[]>('/rule-sets'),
  });
  const [selectedId, setSelectedId] = useState('');
  const detail = useQuery({
    queryKey: ['rule-set', selectedId],
    enabled: !!selectedId,
    queryFn: () => request<RuleSet>(`/rule-sets/${selectedId}`),
  });
  const [version, setVersion] = useState('');
  const [sourceId, setSourceId] = useState('');
  const [requirements, setRequirements] = useState('TEMP:24');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const selected = detail.data;

  async function create(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const created = await request<{ id: string }>('/rule-sets', {
        method: 'POST',
        body: JSON.stringify({
          version: version.trim(),
          sourceRuleSetId: sourceId,
          requiredReadings: parseRequirements(requirements),
        }),
      });
      await queryClient.invalidateQueries({ queryKey: ['rule-sets'] });
      setSelectedId(created.id);
      setVersion('');
      setShowCreate(false);
      setMessage('Đã tạo bản nháp. Kiểm tra thang điểm trước khi trình duyệt.');
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Không tạo được quy tắc',
      );
    } finally {
      setBusy(false);
    }
  }

  async function saveRequirements() {
    if (!selected) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await request(`/rule-sets/${selected.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          requiredReadings: parseRequirements(requirements),
        }),
      });
      await queryClient.invalidateQueries({
        queryKey: ['rule-set', selected.id],
      });
      setMessage('Đã cập nhật điều kiện dữ liệu mới.');
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Không lưu được điều kiện',
      );
    } finally {
      setBusy(false);
    }
  }

  async function editCriterion(id: string, current: string[]) {
    if (!selected) return;
    const text = window.prompt(
      'Nhập đúng 5 mức, mỗi mức một dòng:',
      current.join('\n'),
    );
    if (text === null) return;
    const scaleDefinition = text.split('\n').map((line) => line.trim());
    if (
      scaleDefinition.length !== 5 ||
      scaleDefinition.some((line) => line.length < 2)
    ) {
      setError('Cần đúng 5 mô tả, mỗi mức ít nhất 2 ký tự.');
      return;
    }
    setError('');
    setMessage('');
    try {
      await request(`/rule-sets/${selected.id}/criteria/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ scaleDefinition }),
      });
      await queryClient.invalidateQueries({
        queryKey: ['rule-set', selected.id],
      });
      setMessage('Đã cập nhật thang điểm.');
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Không lưu được thang điểm',
      );
    }
  }

  async function approve() {
    if (
      !selected ||
      !window.confirm(
        `Phê duyệt phiên bản ${selected.version}? Sau duyệt không thể sửa quy tắc.`,
      )
    )
      return;
    setError('');
    setMessage('');
    try {
      await request(`/rule-sets/${selected.id}/approve`, {
        method: 'POST',
        body: JSON.stringify({ effectiveFrom: new Date().toISOString() }),
      });
      await queryClient.invalidateQueries({ queryKey: ['rule-sets'] });
      await queryClient.invalidateQueries({
        queryKey: ['rule-set', selected.id],
      });
      setMessage('Đã phê duyệt bộ quy tắc.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Không phê duyệt được');
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">MÔ HÌNH ĐÁNH GIÁ</span>
          <h1>Bộ quy tắc rủi ro</h1>
          <p>
            Chuyên gia soạn thảo; quản lý nhà máy phê duyệt phiên bản trước khi
            chấm điểm.
          </p>
        </div>
        {expert && (
          <button onClick={() => setShowCreate((value) => !value)}>
            {showCreate ? 'Đóng' : '+ Tạo phiên bản'}
          </button>
        )}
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
      {expert && showCreate && (
        <section className="panel">
          <h2>Tạo phiên bản mới</h2>
          <p className="note">
            Sao chép bốn thang điểm từ bản hiện có. Bản mẫu chỉ dùng để tham
            khảo, không được phê duyệt trực tiếp.
          </p>
          <form className="form-grid" onSubmit={(event) => void create(event)}>
            <label>
              Phiên bản
              <input
                value={version}
                onChange={(event) => setVersion(event.target.value)}
                placeholder="PILOT-1"
                required
              />
            </label>
            <label>
              Sao chép từ
              <select
                value={sourceId}
                onChange={(event) => setSourceId(event.target.value)}
                required
              >
                <option value="">Chọn bản nguồn</option>
                {rules.data?.map((rule) => (
                  <option key={rule.id} value={rule.id}>
                    {displayDemoText(rule.version)}
                  </option>
                ))}
              </select>
            </label>
            <label className="full">
              Số đo bắt buộc và số giờ còn mới, mỗi dòng dạng THONG_SO:GIO
              <textarea
                value={requirements}
                onChange={(event) => setRequirements(event.target.value)}
                rows={3}
              />
            </label>
            <div className="full">
              <button disabled={busy}>Tạo bản nháp</button>
            </div>
          </form>
        </section>
      )}
      <section className="panel">
        <h2>Các phiên bản</h2>
        {rules.error && <p className="alert error">{rules.error.message}</p>}
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Phiên bản</th>
                <th>Trạng thái</th>
                <th>Hiệu lực</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {rules.data?.map((rule) => (
                <tr key={rule.id}>
                  <td>{displayDemoText(rule.version)}</td>
                  <td>{rule.approvedAt ? 'Đã duyệt' : 'Bản nháp'}</td>
                  <td>
                    {rule.effectiveFrom
                      ? new Date(rule.effectiveFrom).toLocaleString('vi-VN')
                      : '—'}
                  </td>
                  <td>
                    <button
                      className="text-button"
                      onClick={() => {
                        setSelectedId(rule.id);
                        setRequirements(
                          (rule.classificationConfig.requiredReadings ?? [])
                            .map(
                              (item) => `${item.parameter}:${item.maxAgeHours}`,
                            )
                            .join('\n'),
                        );
                      }}
                    >
                      Xem chi tiết
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {selected && (
        <section className="panel">
          <h2>{displayDemoText(selected.version)}</h2>
          <p>
            Chân trời: {selected.horizonDays} ngày.{' '}
            {selected.approvedAt
              ? 'Đã duyệt, nội dung được khóa.'
              : 'Đang soạn thảo.'}
          </p>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Tiêu chí</th>
                  <th>Thang 1–5</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {selected.criteria?.map((criterion) => (
                  <tr key={criterion.id}>
                    <td>
                      {criterion.name} ({criterion.code})
                    </td>
                    <td>
                      <ol>
                        {criterion.scaleDefinition.map((level, index) => (
                          <li key={index}>{level}</li>
                        ))}
                      </ol>
                    </td>
                    <td>
                      {expert && !selected.approvedAt && (
                        <button
                          className="text-button"
                          onClick={() =>
                            void editCriterion(
                              criterion.id,
                              criterion.scaleDefinition,
                            )
                          }
                        >
                          Sửa
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <h3>Điều kiện dữ liệu mới</h3>
          {selected.classificationConfig.requiredReadings?.map((item) => (
            <p key={item.parameter}>
              {item.parameter}: tối đa {item.maxAgeHours} giờ
            </p>
          ))}
          {expert && !selected.approvedAt && (
            <div className="stack">
              <label>
                Chỉnh điều kiện dữ liệu
                <textarea
                  value={requirements}
                  onChange={(event) => setRequirements(event.target.value)}
                  rows={3}
                />
              </label>
              <div>
                <button disabled={busy} onClick={() => void saveRequirements()}>
                  Lưu điều kiện
                </button>
              </div>
            </div>
          )}
          {approver &&
            !selected.approvedAt &&
            selected.classificationConfig.versionPurpose !== 'DEMO_ONLY' && (
              <div className="stack">
                <button onClick={() => void approve()}>
                  Phê duyệt và cho hiệu lực ngay
                </button>
              </div>
            )}
        </section>
      )}
    </>
  );
}
