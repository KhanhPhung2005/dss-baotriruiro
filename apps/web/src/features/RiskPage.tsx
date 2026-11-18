import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import {
  assessmentStatusNames,
  formatDate,
  riskLevelNames,
  displayDemoText,
} from '../shared';
import type {
  Assessment,
  Incident,
  Page,
  Reading,
  RiskAlert,
  RiskOverview,
  RuleSet,
} from '../types';

const scoreFields = [
  { code: 'L', label: 'L – Khả năng hỏng' },
  { code: 'C_SAFETY', label: 'C – An toàn' },
  { code: 'C_PRODUCTION', label: 'C – Sản xuất' },
  { code: 'C_FINANCIAL', label: 'C – Tài chính' },
] as const;
type ScoreCode = (typeof scoreFields)[number]['code'];
type ScoreForm = {
  score: number;
  evidence: string;
  confidence: 'LOW' | 'MEDIUM' | 'HIGH';
};
const initialScores = Object.fromEntries(
  scoreFields.map((field) => [
    field.code,
    { score: 1, evidence: '', confidence: 'MEDIUM' },
  ]),
) as Record<ScoreCode, ScoreForm>;

export function RiskPage() {
  const { request, user } = useAuth();
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const assetId = params.get('assetId') ?? '';
  const modeId = params.get('modeId') ?? '';
  const expert = user?.roles.includes('RELIABILITY_EXPERT');
  const canAcknowledge = user?.roles.some(
    (role) => role === 'PLANT_MANAGER' || role === 'MAINTENANCE_MANAGER',
  );
  const overview = useQuery({
    queryKey: ['risk-overview'],
    queryFn: () => request<RiskOverview>('/risk-assessments/overview'),
  });
  const alerts = useQuery({
    queryKey: ['risk-alerts'],
    queryFn: () => request<RiskAlert[]>('/risk-alerts'),
  });
  const rules = useQuery({
    queryKey: ['rule-sets'],
    queryFn: () => request<RuleSet[]>('/rule-sets'),
  });
  const history = useQuery({
    queryKey: ['risk-history', modeId],
    enabled: !!modeId,
    queryFn: () =>
      request<Page<Assessment>>(`/risk-assessments?failureModeId=${modeId}`),
  });
  const readings = useQuery({
    queryKey: ['readings', assetId],
    enabled: !!assetId,
    queryFn: () =>
      request<Page<Reading>>(`/readings?assetId=${assetId}&limit=10`),
  });
  const incidents = useQuery({
    queryKey: ['incidents', assetId],
    enabled: !!assetId,
    queryFn: () =>
      request<Page<Incident>>(`/incidents?assetId=${assetId}&limit=10`),
  });
  const [ruleSetId, setRuleSetId] = useState('');
  const [scores, setScores] = useState<Record<ScoreCode, ScoreForm>>(() =>
    structuredClone(initialScores),
  );
  const [manualNote, setManualNote] = useState('');
  const [immediateDanger, setImmediateDanger] = useState(false);
  const [dangerReason, setDangerReason] = useState('');
  const [selectedAssessmentId, setSelectedAssessmentId] = useState('');
  const detail = useQuery({
    queryKey: ['risk-assessment', selectedAssessmentId],
    enabled: !!selectedAssessmentId,
    queryFn: () =>
      request<Assessment>(`/risk-assessments/${selectedAssessmentId}`),
  });
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [closeEvidence, setCloseEvidence] = useState('');
  const [showAssessmentForm, setShowAssessmentForm] = useState(false);
  const selectedAsset = overview.data?.items.find(
    (item) => item.assetId === assetId,
  );
  const selectedMode = overview.data?.items
    .find((item) => item.assetId === assetId)
    ?.modes.find((mode) => mode.failureModeId === modeId);
  const approvedRules =
    rules.data?.filter(
      (rule) =>
        rule.approvedAt &&
        rule.effectiveFrom &&
        new Date(rule.effectiveFrom) <= new Date(),
    ) ?? [];
  const l = scores.L.score;
  const c = Math.max(
    scores.C_SAFETY.score,
    scores.C_PRODUCTION.score,
    scores.C_FINANCIAL.score,
  );
  const r = l * c;
  const safety = scores.C_SAFETY.score === 5 || immediateDanger;

  async function create(event: FormEvent) {
    event.preventDefault();
    if (
      manualNote.trim().length < 5 ||
      scoreFields.some((field) => scores[field.code].evidence.trim().length < 5)
    ) {
      setError('Cần giải trình ít nhất 5 ký tự cho mỗi điểm và ghi chú nguồn.');
      return;
    }
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const result = await request<{
        id: string;
        status: string;
        message?: string;
        freshness: Array<{ parameter: string; status: string }>;
      }>('/risk-assessments', {
        method: 'POST',
        body: JSON.stringify({
          failureModeId: modeId,
          ruleSetId,
          dataCutoffAt: new Date().toISOString(),
          immediateDanger,
          ...(immediateDanger ? { dangerReason } : {}),
          scores: scoreFields.map((field) => ({
            code: field.code,
            ...scores[field.code],
            evidence: scores[field.code].evidence.trim(),
          })),
          sources: [{ type: 'MANUAL', note: manualNote.trim() }],
        }),
      });
      setSelectedAssessmentId(result.id);
      await queryClient.invalidateQueries({
        queryKey: ['risk-history', modeId],
      });
      await queryClient.invalidateQueries({ queryKey: ['risk-alerts'] });
      setMessage(
        result.message ??
          (result.status === 'WAITING_DATA'
            ? 'Đã lưu phiên chờ dữ liệu. Hãy bổ sung số đo và tạo phiên mới với thời điểm chốt mới.'
            : 'Đã lưu bản đánh giá để chuyên gia xác nhận.'),
      );
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Không tạo được đánh giá',
      );
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    if (
      !selectedAssessmentId ||
      !window.confirm(
        'Xác nhận điểm đánh giá này? Phiên đã xác nhận sẽ được lưu lịch sử.',
      )
    )
      return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await request(`/risk-assessments/${selectedAssessmentId}/confirm`, {
        method: 'POST',
      });
      await queryClient.invalidateQueries({
        queryKey: ['risk-assessment', selectedAssessmentId],
      });
      await queryClient.invalidateQueries({
        queryKey: ['risk-history', modeId],
      });
      await queryClient.invalidateQueries({ queryKey: ['risk-overview'] });
      setMessage('Đã xác nhận điểm rủi ro và cập nhật danh sách ưu tiên.');
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Không xác nhận được đánh giá',
      );
    } finally {
      setBusy(false);
    }
  }

  async function acknowledgeAlert(id: string) {
    setError('');
    try {
      await request(`/risk-alerts/${id}/acknowledge`, { method: 'POST' });
      await queryClient.invalidateQueries({ queryKey: ['risk-alerts'] });
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Không tiếp nhận được cảnh báo',
      );
    }
  }

  async function closeAlert(id: string) {
    setError('');
    try {
      await request(`/risk-alerts/${id}/close`, {
        method: 'POST',
        body: JSON.stringify({ evidence: closeEvidence.trim() }),
      });
      setCloseEvidence('');
      await queryClient.invalidateQueries({ queryKey: ['risk-alerts'] });
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Không đóng được cảnh báo',
      );
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">HỖ TRỢ QUYẾT ĐỊNH</span>
          <h1>Đánh giá rủi ro</h1>
          <p>
            Đơn vị đánh giá là một dạng hỏng. Điểm thiết bị lấy từ dạng hỏng chi
            phối; thiếu đánh giá được ghi rõ.
          </p>
        </div>
        <Link className="button-link" to="/rule-sets">
          Bộ quy tắc
        </Link>
      </div>
      {error && (
        <p className="alert error" role="alert">
          {error}
        </p>
      )}
      {!!alerts.data?.length && (
        <section className="panel">
          <h2>Cảnh báo an toàn đang mở</h2>
          <p className="alert warning">
            Ưu tiên xử lý an toàn theo quy trình của đơn vị. Tiếp nhận cảnh báo
            không đồng nghĩa đã khắc phục nguy cơ.
          </p>
          {alerts.data.map((alert) => (
            <div key={alert.id} className="alert-row">
              <div>
                <strong>{displayDemoText(alert.assetCode)}</strong> —{' '}
                {displayDemoText(alert.message)}
                <br />
                <small>
                  {formatDate(alert.detectedAt)} ·{' '}
                  {alert.status === 'NEW' ? 'Chưa tiếp nhận' : 'Đã tiếp nhận'}
                </small>
              </div>
              {canAcknowledge && alert.status === 'NEW' && (
                <button onClick={() => void acknowledgeAlert(alert.id)}>
                  Tiếp nhận
                </button>
              )}
              {canAcknowledge && alert.status !== 'NEW' && (
                <div className="stack">
                  <label>
                    Bằng chứng đã xử lý
                    <input
                      value={closeEvidence}
                      onChange={(event) => setCloseEvidence(event.target.value)}
                      minLength={10}
                    />
                  </label>
                  <button
                    disabled={closeEvidence.trim().length < 10}
                    onClick={() => void closeAlert(alert.id)}
                  >
                    Đóng cảnh báo
                  </button>
                </div>
              )}
            </div>
          ))}
        </section>
      )}
      {message && (
        <p className={`alert ${safety ? 'warning' : 'success'}`} role="status">
          {message}
        </p>
      )}
      {overview.error && (
        <p className="alert error">{overview.error.message}</p>
      )}
      <div className="stats stats-three">
        <div>
          <span>Thiết bị có dạng hỏng</span>
          <strong>{overview.data?.totalAssets ?? '—'}</strong>
        </div>
        <div>
          <span>Thiếu đánh giá xác nhận</span>
          <strong>{overview.data?.incompleteAssets ?? '—'}</strong>
        </div>
        <div>
          <span>Ưu tiên an toàn</span>
          <strong>
            {overview.data?.items.filter(
              (item) => item.governing?.safetyOverride,
            ).length ?? '—'}
          </strong>
        </div>
      </div>
      <section className="panel">
        <h2>Ưu tiên theo thiết bị</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Thiết bị</th>
                <th>Dạng hỏng chi phối</th>
                <th>R</th>
                <th>Ưu tiên</th>
                <th>Dữ liệu</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {overview.data?.items.map((item) => (
                <tr key={item.assetId}>
                  <td>
                    <Link to={`/assets/${item.assetId}`}>
                      {displayDemoText(item.assetCode)}
                    </Link>
                    <br />
                    {item.assetName}
                  </td>
                  <td>
                    {displayDemoText(item.governing?.failureMode) ||
                      'Chưa xác nhận'}
                  </td>
                  <td>{item.governing?.r ?? '—'}</td>
                  <td>
                    {item.governing
                      ? item.governing.safetyOverride
                        ? riskLevelNames.SAFETY_IMMEDIATE
                        : riskLevelNames[item.governing.baseLevel]
                      : 'Chưa xác định'}
                  </td>
                  <td>
                    {item.incomplete
                      ? 'Còn dạng hỏng chưa đánh giá'
                      : 'Đủ dạng hỏng'}
                  </td>
                  <td>
                    <button
                      className="text-button"
                      onClick={() => {
                        setParams({ assetId: item.assetId });
                        setSelectedAssessmentId('');
                        setShowAssessmentForm(false);
                      }}
                    >
                      Xem dạng hỏng
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="note">
          Mỗi thiết bị chỉ xuất hiện một dòng. Mức ưu tiên an toàn được hiển thị
          riêng và không thay đổi R.
        </p>
      </section>
      {assetId && (
        <section className="panel">
          <h2>Dạng hỏng của {selectedAsset?.assetCode ?? 'thiết bị'}</h2>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Thiết bị</th>
                  <th>Dạng hỏng</th>
                  <th>Đánh giá hiện hành</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {overview.data?.items
                  .filter((item) => item.assetId === assetId)
                  .flatMap((item) =>
                    item.modes.map((mode) => (
                      <tr key={mode.failureModeId}>
                        <td>{displayDemoText(item.assetCode)}</td>
                        <td>{displayDemoText(mode.failureMode)}</td>
                        <td>
                          {mode.assessmentId
                            ? `R=${mode.r}; ${mode.safetyOverride ? riskLevelNames.SAFETY_IMMEDIATE : riskLevelNames[mode.baseLevel ?? '']}`
                            : 'Chưa xác nhận'}
                        </td>
                        <td>
                          <button
                            className="text-button"
                            onClick={() => {
                              setParams({
                                assetId: item.assetId,
                                modeId: mode.failureModeId,
                              });
                              setSelectedAssessmentId(mode.assessmentId ?? '');
                              setShowAssessmentForm(false);
                            }}
                          >
                            Mở hồ sơ
                          </button>
                        </td>
                      </tr>
                    )),
                  )}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {modeId && (
        <section className="panel">
          <h2>
            Hồ sơ dạng hỏng:{' '}
            {displayDemoText(selectedMode?.failureMode) || modeId}
          </h2>
          <p className="note">
            Thời điểm chốt dữ liệu được ghi khi lưu. Số đo sau thời điểm đó chỉ
            dùng cho phiên đánh giá mới.
          </p>
          <h3>Lịch sử</h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Thời điểm chốt</th>
                  <th>Quy tắc</th>
                  <th>Trạng thái</th>
                  <th>R</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {history.data?.items.map((item) => (
                  <tr key={item.id}>
                    <td>{formatDate(item.dataCutoffAt)}</td>
                    <td>{item.ruleVersion}</td>
                    <td>{assessmentStatusNames[item.status]}</td>
                    <td>
                      {item.status === 'CONFIRMED' ||
                      item.status === 'SUPERSEDED'
                        ? item.r
                        : 'Chưa công bố'}
                    </td>
                    <td>
                      <button
                        className="text-button"
                        onClick={() => setSelectedAssessmentId(item.id)}
                      >
                        Xem bằng chứng
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {detail.data && (
            <div className="stack">
              <h3>
                Phiên #{detail.data.id}:{' '}
                {assessmentStatusNames[detail.data.status]}
              </h3>
              {detail.data.status === 'EMERGENCY_ESCALATED' && (
                <p className="alert warning">
                  Ưu tiên an toàn ngay. Thực hiện quy trình an toàn và thông báo
                  người phụ trách; không chờ phê duyệt ngân sách.
                </p>
              )}
              {detail.data.r != null && (
                <p>
                  <strong>
                    L={detail.data.l}, C={detail.data.c}, R={detail.data.r}
                  </strong>{' '}
                  — {riskLevelNames[detail.data.finalPriority ?? '']}. Độ tin
                  cậy: {detail.data.confidence}.
                </p>
              )}
              <p>
                Phiên bản quy tắc: {detail.data.ruleVersion}; thời điểm chốt:{' '}
                {formatDate(detail.data.dataCutoffAt)}.
              </p>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Tiêu chí</th>
                      <th>Điểm</th>
                      <th>Giải trình</th>
                      <th>Độ tin cậy</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.data.scores?.map((score) => (
                      <tr key={score.code}>
                        <td>{score.name}</td>
                        <td>{score.score}</td>
                        <td>{displayDemoText(score.evidence)}</td>
                        <td>{score.confidence}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <h3>Độ mới dữ liệu tại thời điểm chốt</h3>
              {detail.data.freshness?.map((item) => (
                <p key={item.parameter}>
                  {item.parameter}:{' '}
                  {item.status === 'FRESH'
                    ? 'Còn mới'
                    : item.status === 'STALE'
                      ? 'Quá hạn'
                      : 'Thiếu'}
                  ; mẫu cuối {formatDate(item.latestAt)}; giới hạn{' '}
                  {item.maxAgeHours} giờ.
                </p>
              ))}
              <h3>Nguồn bằng chứng</h3>
              {detail.data.sources?.map((source) => (
                <p key={source.id}>
                  {source.type} {source.sourceId ? `#${source.sourceId}` : ''}:{' '}
                  {displayDemoText(source.note)} (
                  {formatDate(source.capturedAt)})
                </p>
              ))}
              {expert &&
                ['DRAFT', 'WAITING_DATA', 'EMERGENCY_ESCALATED'].includes(
                  detail.data.status,
                ) && (
                  <button
                    disabled={
                      busy ||
                      detail.data.freshness?.some(
                        (item) => item.status !== 'FRESH',
                      )
                    }
                    onClick={() => void confirm()}
                  >
                    Xác nhận đánh giá
                  </button>
                )}
            </div>
          )}
        </section>
      )}
      {modeId && expert && !showAssessmentForm && (
        <button
          className="new-assessment-button"
          onClick={() => setShowAssessmentForm(true)}
        >
          + Lập phiên đánh giá mới
        </button>
      )}
      {modeId && expert && showAssessmentForm && (
        <section className="panel">
          <div className="section-title">
            <h2>Lập phiên đánh giá mới</h2>
            <button
              className="text-button"
              onClick={() => setShowAssessmentForm(false)}
            >
              Đóng
            </button>
          </div>
          {!approvedRules.length && (
            <p className="alert warning">
              Chưa có bộ quy tắc đã phê duyệt và có hiệu lực. Tạo bản nháp rồi
              nhờ quản lý nhà máy phê duyệt.
            </p>
          )}
          <form onSubmit={(event) => void create(event)} className="form-grid">
            <label>
              Bộ quy tắc
              <select
                value={ruleSetId}
                onChange={(event) => setRuleSetId(event.target.value)}
                required
              >
                <option value="">Chọn phiên bản đã duyệt</option>
                {approvedRules.map((rule) => (
                  <option key={rule.id} value={rule.id}>
                    {displayDemoText(rule.version)}
                  </option>
                ))}
              </select>
            </label>
            <div>
              <strong>Điểm tạm tính:</strong> L={l}, C={c}, R={r}.{' '}
              {safety && (
                <span className="alert warning">Ưu tiên an toàn ngay</span>
              )}
            </div>
            {scoreFields.map((field) => (
              <div key={field.code} className="score-field">
                <h3>{field.label}</h3>
                <label>
                  Điểm 1–5
                  <select
                    value={scores[field.code].score}
                    onChange={(event) =>
                      setScores({
                        ...scores,
                        [field.code]: {
                          ...scores[field.code],
                          score: Number(event.target.value),
                        },
                      })
                    }
                  >
                    {[1, 2, 3, 4, 5].map((value) => (
                      <option key={value} value={value}>
                        {value}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Độ tin cậy
                  <select
                    value={scores[field.code].confidence}
                    onChange={(event) =>
                      setScores({
                        ...scores,
                        [field.code]: {
                          ...scores[field.code],
                          confidence: event.target
                            .value as ScoreForm['confidence'],
                        },
                      })
                    }
                  >
                    <option value="LOW">Thấp</option>
                    <option value="MEDIUM">Vừa</option>
                    <option value="HIGH">Cao</option>
                  </select>
                </label>
                <label>
                  Giải trình
                  <textarea
                    value={scores[field.code].evidence}
                    onChange={(event) =>
                      setScores({
                        ...scores,
                        [field.code]: {
                          ...scores[field.code],
                          evidence: event.target.value,
                        },
                      })
                    }
                    rows={2}
                    required
                  />
                </label>
              </div>
            ))}
            <label className="full">
              Ghi chú nguồn đánh giá thủ công
              <textarea
                value={manualNote}
                onChange={(event) => setManualNote(event.target.value)}
                rows={3}
                required
              />
            </label>
            <label className="full check-line">
              <input
                type="checkbox"
                checked={immediateDanger}
                onChange={(event) => setImmediateDanger(event.target.checked)}
              />{' '}
              Có dấu hiệu nguy hiểm tức thời
            </label>
            {immediateDanger && (
              <label className="full">
                Lý do nguy hiểm
                <textarea
                  value={dangerReason}
                  onChange={(event) => setDangerReason(event.target.value)}
                  rows={2}
                  required
                />
              </label>
            )}
            <div className="full">
              <button disabled={busy || !approvedRules.length}>
                Lưu phiên đánh giá
              </button>
            </div>
          </form>
          <div className="risk-evidence">
            <div>
              <h3>Số đo gần nhất</h3>
              {readings.data?.items.map((item) => (
                <p key={item.id}>
                  {item.parameter}: {item.value} {item.unit} —{' '}
                  {formatDate(item.measuredAt)} ({item.quality})
                </p>
              ))}
            </div>
            <div>
              <h3>Sự cố gần nhất</h3>
              {incidents.data?.items.map((item) => (
                <p key={item.id}>
                  {displayDemoText(item.description)} —{' '}
                  {formatDate(item.startedAt)}
                </p>
              ))}
            </div>
          </div>
        </section>
      )}
    </>
  );
}
