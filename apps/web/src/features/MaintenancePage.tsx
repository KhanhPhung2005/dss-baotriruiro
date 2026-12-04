import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../auth/AuthProvider';
import type { Asset, Assessment, Page } from '../types';
import { formatDate, formatMoney, displayDemoText } from '../shared';

type Material = {
  id: string;
  code: string;
  name: string;
  unit: string;
  stock: string;
};
type Skill = { id: string; code: string; name: string };
type OperatingPeriod = {
  id: string;
  assetId: string;
  assetCode: string;
  assetName: string;
  periodStart: string;
  periodEnd: string;
  operatingHours: string;
  notes: string | null;
};
type Option = {
  id: string;
  assessmentId: string;
  assetCode: string;
  name: string;
  optionType: string;
  plannedCostVnd: string;
  downtimeCostVnd: string;
  estimatedTotalVnd: number;
  expectedLossKnown: boolean;
  residualL: number | null;
  residualC: number | null;
  feasibilityStatus: string;
  assumptions: { note?: string; reasons?: string[] };
};
type Request = {
  id: string;
  code: string;
  assetId: string;
  assetCode: string;
  description: string;
  status: string;
  versionNo: number | null;
  optionId: string | null;
  optionName: string | null;
  proposedStart: string | null;
  proposedEnd: string | null;
};
type Work = {
  id: string;
  requestId: string;
  requestCode: string;
  assetCode: string;
  status: string;
  proposedStart: string;
  proposedEnd: string;
  workDescription: string | null;
  actualLabourCostVnd: string;
  actualOtherCostVnd: string;
  actualDowntimeHours: string;
};
type WorkDetail = Work & {
  reservations: Array<{
    materialId: string;
    code: string;
    name: string;
    unit: string;
    quantity: string;
    status: string;
    referencePriceVnd: string | null;
  }>;
};
type Report = {
  generatedAt: string;
  assets: Array<{ status: string; count: number }>;
  risks: Array<{ level: string; count: number }>;
  requests: Array<{ status: string; count: number }>;
  works: Array<{ status: string; count: number }>;
  totals: {
    actualCostVnd: string;
    downtimeHours: string;
    acceptedCount: number;
  };
  incidents: {
    incidentCount: number;
    restoredCount: number;
    mttrHours: string | null;
  };
  effectiveness: {
    pairedCount: number;
    improvedCount: number;
    averageRiskReduction: string | null;
    mtbfHours: string | null;
    mtbfReason: string | null;
    totalOperatingHours?: string;
  };
};

const statusNames: Record<string, string> = {
  DRAFT: 'Nháp',
  ASSESSING: 'Cần chỉnh lý',
  PENDING_APPROVAL: 'Chờ duyệt',
  APPROVED: 'Đã duyệt',
  IN_PROGRESS: 'Đang thực hiện',
  PENDING_ACCEPTANCE: 'Chờ nghiệm thu',
  CLOSED: 'Đã đóng',
  CANCELLED: 'Đã từ chối',
  PLANNED: 'Chờ thực hiện',
  ACCEPTED: 'Đã nghiệm thu',
  REWORK_REQUIRED: 'Cần làm lại',
  FEASIBLE: 'Khả thi sơ bộ',
  INFEASIBLE: 'Thiếu nguồn lực',
  ESCALATED: 'Cần chuyển cấp',
};

function localIso(value: string): string {
  return new Date(value).toISOString();
}

export function MaintenancePage() {
  const { request, download, user } = useAuth();
  const cache = useQueryClient();
  const roles = user?.roles ?? [];
  const expert = roles.includes('RELIABILITY_EXPERT');
  const manager = roles.includes('MAINTENANCE_MANAGER');
  const plant = roles.includes('PLANT_MANAGER');
  const technician = roles.includes('TECHNICIAN');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [materialForm, setMaterialForm] = useState({
    code: '',
    name: '',
    unit: 'cái',
    referencePriceVnd: '0',
  });
  const [stockForm, setStockForm] = useState({
    materialId: '',
    quantityDelta: '',
    reason: '',
  });
  const [optionForm, setOptionForm] = useState({
    assessmentId: '',
    name: '',
    optionType: 'REPAIR',
    plannedCostVnd: '0',
    downtimeCostVnd: '0',
    labourHours: '0',
    downtimeHours: '0',
    probabilityBefore: '',
    probabilityAfter: '',
    failureLossVnd: '',
    probabilitySource: '',
    residualL: '',
    residualC: '',
    assumptions: '',
    materialId: '',
    materialQuantity: '',
    skillId: '',
    skillHours: '',
  });
  const [requestForm, setRequestForm] = useState({
    assetId: '',
    description: '',
    dueAt: '',
  });
  const [selectedRequest, setSelectedRequest] = useState('');
  const [submitForm, setSubmitForm] = useState({
    selectedOptionId: '',
    proposedStart: '',
    proposedEnd: '',
    budgetLimitVnd: '0',
    note: '',
  });
  const [decision, setDecision] = useState({
    outcome: 'APPROVED',
    reason: '',
    riskAcceptanceUntil: '',
  });
  const [residualApproval, setResidualApproval] = useState({
    until: '',
    reason: '',
  });
  const [opForm, setOpForm] = useState({
    assetId: '',
    periodStart: '',
    periodEnd: '',
    operatingHours: '',
    notes: '',
  });
  const operatingPeriods = useQuery({
    queryKey: ['operating-periods'],
    queryFn: () =>
      request<OperatingPeriod[]>('/maintenance/operating-periods'),
  });

  async function submitOperatingPeriod(e: FormEvent) {
    e.preventDefault();
    setMessage('');
    setError('');
    try {
      await request('/maintenance/operating-periods', {
        method: 'POST',
        body: JSON.stringify({
          assetId: opForm.assetId,
          periodStart: opForm.periodStart,
          periodEnd: opForm.periodEnd,
          operatingHours: Number(opForm.operatingHours),
          notes: opForm.notes || undefined,
        }),
      });
      setOpForm({
        assetId: '',
        periodStart: '',
        periodEnd: '',
        operatingHours: '',
        notes: '',
      });
      await Promise.all([
        cache.invalidateQueries({ queryKey: ['operating-periods'] }),
        cache.invalidateQueries({ queryKey: ['maintenance-report'] }),
      ]);
      setMessage('Đã lưu giờ vận hành theo kỳ và cập nhật MTBF.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Không lưu được giờ vận hành.',
      );
    }
  }

  async function deleteOperatingPeriod(id: string) {
    setMessage('');
    setError('');
    try {
      await request(`/maintenance/operating-periods/${id}`, {
        method: 'DELETE',
      });
      await Promise.all([
        cache.invalidateQueries({ queryKey: ['operating-periods'] }),
        cache.invalidateQueries({ queryKey: ['maintenance-report'] }),
      ]);
      setMessage('Đã xoá kỳ giờ vận hành và cập nhật MTBF.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Không xoá được giờ vận hành.',
      );
    }
  }

  const [selectedWork, setSelectedWork] = useState('');
  const [assignment, setAssignment] = useState({
    userId: '',
    workRole: 'Kỹ thuật viên',
    plannedHours: '1',
  });
  const [completion, setCompletion] = useState({
    description: '',
    actualLabourCostVnd: '0',
    actualOtherCostVnd: '0',
    actualDowntimeHours: '0',
  });
  const [acceptance, setAcceptance] = useState({
    passed: true,
    evidence: '',
    postAssessmentId: '',
  });
  const [usedMaterials, setUsedMaterials] = useState<
    Record<string, { quantity: string; unitPriceVnd: string }>
  >({});

  const materials = useQuery({
    queryKey: ['maintenance-materials'],
    queryFn: () => request<Material[]>('/maintenance/materials'),
  });
  const skills = useQuery({
    queryKey: ['maintenance-skills'],
    queryFn: () => request<Skill[]>('/maintenance/skills'),
  });
  const options = useQuery({
    queryKey: ['maintenance-options'],
    queryFn: () => request<Option[]>('/maintenance/options'),
  });
  const requests = useQuery({
    queryKey: ['maintenance-requests'],
    queryFn: () => request<Request[]>('/maintenance/requests'),
  });
  const works = useQuery({
    queryKey: ['maintenance-works'],
    queryFn: () => request<Work[]>('/maintenance/work-orders'),
  });
  const workDetail = useQuery({
    queryKey: ['maintenance-work-detail', selectedWork],
    enabled: !!selectedWork,
    queryFn: () =>
      request<WorkDetail>(`/maintenance/work-orders/${selectedWork}`),
  });
  const report = useQuery({
    queryKey: ['maintenance-report'],
    queryFn: () => request<Report>('/maintenance/reports/summary'),
  });
  const assets = useQuery({
    queryKey: ['maintenance-assets'],
    queryFn: () => request<Page<Asset>>('/assets?limit=100&offset=0'),
  });
  const assessments = useQuery({
    queryKey: ['maintenance-assessments'],
    queryFn: () =>
      request<Page<Assessment>>('/risk-assessments?limit=100&offset=0'),
  });
  const technicians = useQuery({
    queryKey: ['maintenance-technicians'],
    queryFn: () =>
      request<Array<{ id: string; name: string }>>('/maintenance/technicians'),
  });

  const currentRequest = requests.data?.find(
    (item) => item.id === selectedRequest,
  );
  const currentWork = works.data?.find((item) => item.id === selectedWork);
  const confirmed =
    assessments.data?.items.filter((item) => item.status === 'CONFIRMED') ?? [];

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
        cause instanceof Error
          ? cause.message
          : 'Không thực hiện được thao tác',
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

  function downloadReport() {
    if (!report.data) return;
    const rows = [
      ['Nhóm', 'Trạng thái', 'Số lượng'],
      ...report.data.assets.map((item) => [
        'Thiết bị',
        item.status,
        String(item.count),
      ]),
      ...report.data.risks.map((item) => [
        'Rủi ro',
        item.level,
        String(item.count),
      ]),
      ...report.data.requests.map((item) => [
        'Phiếu',
        item.status,
        String(item.count),
      ]),
      ...report.data.works.map((item) => [
        'Công việc',
        item.status,
        String(item.count),
      ]),
      ['Tổng', 'Chi phí thực tế VND', report.data.totals.actualCostVnd],
      ['Tổng', 'Giờ dừng máy', report.data.totals.downtimeHours],
      ['Sự cố', 'Số sự cố', String(report.data.incidents.incidentCount)],
      ['Sự cố', 'MTTR giờ', report.data.incidents.mttrHours ?? 'Thiếu dữ liệu'],
      [
        'Hiệu quả',
        'Số cặp đánh giá trước/sau',
        String(report.data.effectiveness.pairedCount),
      ],
      [
        'Hiệu quả',
        'Mức giảm R trung bình',
        report.data.effectiveness.averageRiskReduction ?? 'Thiếu dữ liệu',
      ],
      [
        'Hiệu quả',
        'MTBF giờ',
        report.data.effectiveness.mtbfHours ??
          report.data.effectiveness.mtbfReason ??
          'Thiếu dữ liệu',
      ],
    ];
    const csv =
      '\uFEFF' +
      rows
        .map((row) =>
          row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(','),
        )
        .join('\r\n');
    const url = URL.createObjectURL(
      new Blob([csv], { type: 'text/csv;charset=utf-8' }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = 'bao-cao-bao-tri.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  async function downloadExcel() {
    setError('');
    try {
      const blob = await download('/maintenance/reports/export.xlsx');
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'bao-cao-bao-tri.xlsx';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Không tải được báo cáo Excel',
      );
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">QUY TRÌNH BẢO TRÌ</span>
          <h1>Phương án và thực hiện bảo trì</h1>
          <p>
            Lập phương án từ đánh giá rủi ro, gửi duyệt, thực hiện và nghiệm
            thu.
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
      {[materials, options, requests, works, report].find(
        (query) => query.error,
      )?.error && (
        <p className="alert error">
          Không tải được dữ liệu bảo trì. Kiểm tra API và thử tải lại trang.
        </p>
      )}

      <section className="panel">
        <div className="section-title">
          <h2>1. Vật tư và tồn kho</h2>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Mã</th>
                <th>Tên</th>
                <th>Tồn kho</th>
                <th>Đơn vị</th>
              </tr>
            </thead>
            <tbody>
              {materials.data?.map((item) => (
                <tr key={item.id}>
                  <td>{item.code}</td>
                  <td>{item.name}</td>
                  <td>{item.stock}</td>
                  <td>{item.unit}</td>
                </tr>
              ))}
              {!materials.data?.length && (
                <tr>
                  <td colSpan={4}>Chưa có vật tư.</td>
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
                submit(event, 'Đã tạo vật tư.', () =>
                  request('/maintenance/materials', {
                    method: 'POST',
                    body: JSON.stringify({
                      ...materialForm,
                      referencePriceVnd: Number(materialForm.referencePriceVnd),
                    }),
                  }),
                )
              }
            >
              <h3>Thêm vật tư</h3>
              <label>
                Mã
                <input
                  required
                  value={materialForm.code}
                  onChange={(e) =>
                    setMaterialForm({ ...materialForm, code: e.target.value })
                  }
                />
              </label>
              <label>
                Tên
                <input
                  required
                  value={materialForm.name}
                  onChange={(e) =>
                    setMaterialForm({ ...materialForm, name: e.target.value })
                  }
                />
              </label>
              <label>
                Đơn vị
                <input
                  required
                  value={materialForm.unit}
                  onChange={(e) =>
                    setMaterialForm({ ...materialForm, unit: e.target.value })
                  }
                />
              </label>
              <label>
                Giá tham khảo VND
                <input
                  type="number"
                  min="0"
                  value={materialForm.referencePriceVnd}
                  onChange={(e) =>
                    setMaterialForm({
                      ...materialForm,
                      referencePriceVnd: e.target.value,
                    })
                  }
                />
              </label>
              <button disabled={busy}>Lưu vật tư</button>
            </form>
            <form
              className="stack"
              onSubmit={(event) =>
                submit(event, 'Đã ghi biến động kho.', () =>
                  request('/maintenance/stock-movements', {
                    method: 'POST',
                    body: JSON.stringify({
                      ...stockForm,
                      quantityDelta: Number(stockForm.quantityDelta),
                    }),
                  }),
                )
              }
            >
              <h3>Nhập / xuất kho</h3>
              <label>
                Vật tư
                <select
                  required
                  value={stockForm.materialId}
                  onChange={(e) =>
                    setStockForm({ ...stockForm, materialId: e.target.value })
                  }
                >
                  <option value="">Chọn</option>
                  {materials.data?.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.code} · {item.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Số lượng (+ nhập, − xuất)
                <input
                  type="number"
                  step="0.001"
                  required
                  value={stockForm.quantityDelta}
                  onChange={(e) =>
                    setStockForm({
                      ...stockForm,
                      quantityDelta: e.target.value,
                    })
                  }
                />
              </label>
              <label>
                Lý do
                <input
                  required
                  value={stockForm.reason}
                  onChange={(e) =>
                    setStockForm({ ...stockForm, reason: e.target.value })
                  }
                />
              </label>
              <button disabled={busy}>Ghi kho</button>
            </form>
          </div>
        )}
      </section>

      <section className="panel">
        <div className="section-title">
          <h2>2. Phương án bảo trì</h2>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Thiết bị</th>
                <th>Phương án</th>
                <th>Chi phí dự kiến</th>
                <th>Rủi ro tồn dư</th>
                <th>Khả thi</th>
              </tr>
            </thead>
            <tbody>
              {options.data?.map((item) => (
                <tr key={item.id}>
                  <td>{displayDemoText(item.assetCode)}</td>
                  <td>
                    {item.name}
                    <small> · ID {item.id}</small>
                  </td>
                  <td>
                    {formatMoney(item.estimatedTotalVnd)}
                    {!item.expectedLossKnown && (
                      <small> · chưa tính tổn thất kỳ vọng</small>
                    )}
                  </td>
                  <td>
                    {item.residualL && item.residualC
                      ? item.residualL * item.residualC
                      : 'Chưa rõ'}
                  </td>
                  <td>
                    {statusNames[item.feasibilityStatus] ??
                      item.feasibilityStatus}
                    {item.assumptions.reasons?.length
                      ? ` · ${item.assumptions.reasons.join('; ')}`
                      : ''}
                  </td>
                </tr>
              ))}
              {!options.data?.length && (
                <tr>
                  <td colSpan={5}>Chưa có phương án.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {expert && (
          <form
            className="form-grid separated"
            onSubmit={(event) =>
              submit(event, 'Đã lập phương án.', () =>
                request('/maintenance/options', {
                  method: 'POST',
                  body: JSON.stringify({
                    ...optionForm,
                    plannedCostVnd: Number(optionForm.plannedCostVnd),
                    downtimeCostVnd: Number(optionForm.downtimeCostVnd),
                    labourHours: Number(optionForm.labourHours),
                    downtimeHours: Number(optionForm.downtimeHours),
                    ...(optionForm.probabilityBefore &&
                    optionForm.probabilityAfter
                      ? {
                          probabilityBefore: Number(
                            optionForm.probabilityBefore,
                          ),
                          probabilityAfter: Number(optionForm.probabilityAfter),
                          failureLossVnd: Number(optionForm.failureLossVnd),
                          probabilitySource: optionForm.probabilitySource,
                        }
                      : {}),
                    ...(optionForm.residualL && optionForm.residualC
                      ? {
                          residualL: Number(optionForm.residualL),
                          residualC: Number(optionForm.residualC),
                        }
                      : {}),
                    materials:
                      optionForm.materialId && optionForm.materialQuantity
                        ? [
                            {
                              materialId: optionForm.materialId,
                              quantity: Number(optionForm.materialQuantity),
                            },
                          ]
                        : [],
                    skills:
                      optionForm.skillId && optionForm.skillHours
                        ? [
                            {
                              skillId: optionForm.skillId,
                              hours: Number(optionForm.skillHours),
                            },
                          ]
                        : [],
                    materialId: undefined,
                    materialQuantity: undefined,
                    skillId: undefined,
                    skillHours: undefined,
                    probabilityBefore: optionForm.probabilityBefore
                      ? Number(optionForm.probabilityBefore)
                      : undefined,
                    probabilityAfter: optionForm.probabilityAfter
                      ? Number(optionForm.probabilityAfter)
                      : undefined,
                    failureLossVnd: optionForm.failureLossVnd
                      ? Number(optionForm.failureLossVnd)
                      : undefined,
                  }),
                }),
              )
            }
          >
            <h3 className="full">Lập phương án</h3>
            <label>
              Đánh giá đã xác nhận
              <select
                required
                value={optionForm.assessmentId}
                onChange={(e) =>
                  setOptionForm({ ...optionForm, assessmentId: e.target.value })
                }
              >
                <option value="">Chọn</option>
                {confirmed.map((item) => (
                  <option key={item.id} value={item.id}>
                    {displayDemoText(item.assetCode)} · R={item.r} · #{item.id}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Tên phương án
              <input
                required
                value={optionForm.name}
                onChange={(e) =>
                  setOptionForm({ ...optionForm, name: e.target.value })
                }
              />
            </label>
            <label>
              Loại
              <select
                value={optionForm.optionType}
                onChange={(e) =>
                  setOptionForm({ ...optionForm, optionType: e.target.value })
                }
              >
                <option value="INSPECT">Kiểm tra</option>
                <option value="REPAIR">Sửa chữa</option>
                <option value="REPLACE">Thay thế</option>
                <option value="MONITOR">Theo dõi</option>
              </select>
            </label>
            {(
              [
                'plannedCostVnd',
                'downtimeCostVnd',
                'labourHours',
                'downtimeHours',
                'residualL',
                'residualC',
              ] as const
            ).map((key) => (
              <label key={key}>
                {
                  {
                    plannedCostVnd: 'Chi phí thực hiện VND',
                    downtimeCostVnd: 'Chi phí dừng máy VND',
                    labourHours: 'Giờ công',
                    downtimeHours: 'Giờ dừng máy',
                    residualL: 'L tồn dư (1–5)',
                    residualC: 'C tồn dư (1–5)',
                  }[key]
                }
                <input
                  type="number"
                  min="0"
                  step={key.startsWith('residual') ? '1' : '0.01'}
                  value={optionForm[key]}
                  onChange={(e) =>
                    setOptionForm({ ...optionForm, [key]: e.target.value })
                  }
                />
              </label>
            ))}
            <p className="full note">
              Chỉ nhập xác suất khi có dữ liệu đã hiệu chuẩn; bỏ trống cả nhóm
              nếu chưa có.
            </p>
            {(
              [
                'probabilityBefore',
                'probabilityAfter',
                'failureLossVnd',
              ] as const
            ).map((key) => (
              <label key={key}>
                {
                  {
                    probabilityBefore: 'Xác suất trước bảo trì',
                    probabilityAfter: 'Xác suất sau bảo trì',
                    failureLossVnd: 'Tổn thất mỗi sự cố VND',
                  }[key]
                }
                <input
                  type="number"
                  min="0"
                  step={key === 'failureLossVnd' ? '0.01' : '0.000001'}
                  max={key === 'failureLossVnd' ? undefined : '1'}
                  value={optionForm[key]}
                  onChange={(e) =>
                    setOptionForm({ ...optionForm, [key]: e.target.value })
                  }
                />
              </label>
            ))}
            <label className="full">
              Nguồn hiệu chuẩn xác suất
              <input
                value={optionForm.probabilitySource}
                onChange={(e) =>
                  setOptionForm({
                    ...optionForm,
                    probabilitySource: e.target.value,
                  })
                }
              />
            </label>
            <label>
              Vật tư cần dùng
              <select
                value={optionForm.materialId}
                onChange={(e) =>
                  setOptionForm({ ...optionForm, materialId: e.target.value })
                }
              >
                <option value="">Không cần</option>
                {materials.data?.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.code} · tồn {item.stock}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Số lượng vật tư
              <input
                type="number"
                min="0"
                step="0.001"
                value={optionForm.materialQuantity}
                onChange={(e) =>
                  setOptionForm({
                    ...optionForm,
                    materialQuantity: e.target.value,
                  })
                }
              />
            </label>
            <label className="full">
              Giả định và nguồn dữ liệu
              <textarea
                value={optionForm.assumptions}
                onChange={(e) =>
                  setOptionForm({ ...optionForm, assumptions: e.target.value })
                }
              />
            </label>
            <label>
              Kỹ năng cần có
              <select
                value={optionForm.skillId}
                onChange={(e) =>
                  setOptionForm({ ...optionForm, skillId: e.target.value })
                }
              >
                <option value="">Không yêu cầu riêng</option>
                {skills.data?.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.code} · {item.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Giờ kỹ năng cần dùng
              <input
                type="number"
                min="0.01"
                step="0.01"
                value={optionForm.skillHours}
                onChange={(e) =>
                  setOptionForm({ ...optionForm, skillHours: e.target.value })
                }
              />
            </label>
            <div className="full">
              <button disabled={busy}>Lưu phương án</button>
            </div>
          </form>
        )}
      </section>

      <section className="panel">
        <div className="section-title">
          <h2>3. Phiếu yêu cầu và phê duyệt</h2>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Mã phiếu</th>
                <th>Thiết bị</th>
                <th>Nội dung</th>
                <th>Phiên bản</th>
                <th>Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              {requests.data?.map((item) => (
                <tr key={item.id}>
                  <td>
                    <button
                      className="text-button"
                      onClick={() => setSelectedRequest(item.id)}
                    >
                      {item.code}
                    </button>
                  </td>
                  <td>{displayDemoText(item.assetCode)}</td>
                  <td>{displayDemoText(item.description)}</td>
                  <td>{item.versionNo ?? '—'}</td>
                  <td>{statusNames[item.status] ?? item.status}</td>
                </tr>
              ))}
              {!requests.data?.length && (
                <tr>
                  <td colSpan={5}>Chưa có phiếu.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {manager && (
          <form
            className="form-grid separated"
            onSubmit={(event) =>
              submit(event, 'Đã tạo phiếu nháp.', () =>
                request('/maintenance/requests', {
                  method: 'POST',
                  body: JSON.stringify({
                    ...requestForm,
                    ...(requestForm.dueAt
                      ? { dueAt: localIso(requestForm.dueAt) }
                      : { dueAt: undefined }),
                  }),
                }),
              )
            }
          >
            <h3 className="full">Tạo phiếu nháp</h3>
            <label>
              Thiết bị
              <select
                required
                value={requestForm.assetId}
                onChange={(e) =>
                  setRequestForm({ ...requestForm, assetId: e.target.value })
                }
              >
                <option value="">Chọn</option>
                {assets.data?.items
                  .filter((item) => item.status === 'ACTIVE')
                  .map((item) => (
                    <option key={item.id} value={item.id}>
                      {displayDemoText(item.code)} · {item.name}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Hạn xử lý
              <input
                type="datetime-local"
                value={requestForm.dueAt}
                onChange={(e) =>
                  setRequestForm({ ...requestForm, dueAt: e.target.value })
                }
              />
            </label>
            <label className="full">
              Lý do / nội dung
              <textarea
                required
                value={requestForm.description}
                onChange={(e) =>
                  setRequestForm({
                    ...requestForm,
                    description: e.target.value,
                  })
                }
              />
            </label>
            <div className="full">
              <button disabled={busy}>Tạo phiếu</button>
            </div>
          </form>
        )}
        {currentRequest && (
          <div className="separated">
            <h3>
              {currentRequest.code} ·{' '}
              {statusNames[currentRequest.status] ?? currentRequest.status}
            </h3>
            {manager &&
              ['DRAFT', 'ASSESSING'].includes(currentRequest.status) && (
                <form
                  className="form-grid"
                  onSubmit={(event) =>
                    submit(event, 'Đã gửi phiếu duyệt.', () =>
                      request(
                        `/maintenance/requests/${currentRequest.id}/submit`,
                        {
                          method: 'POST',
                          body: JSON.stringify({
                            ...submitForm,
                            proposedStart: localIso(submitForm.proposedStart),
                            proposedEnd: localIso(submitForm.proposedEnd),
                            budgetLimitVnd: Number(submitForm.budgetLimitVnd),
                          }),
                        },
                      ),
                    )
                  }
                >
                  <label>
                    Phương án
                    <select
                      required
                      value={submitForm.selectedOptionId}
                      onChange={(e) =>
                        setSubmitForm({
                          ...submitForm,
                          selectedOptionId: e.target.value,
                        })
                      }
                    >
                      <option value="">Chọn</option>
                      {options.data
                        ?.filter(
                          (item) =>
                            item.assetCode === currentRequest.assetCode &&
                            item.feasibilityStatus !== 'INFEASIBLE',
                        )
                        .map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.name} · {statusNames[item.feasibilityStatus]}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label>
                    Bắt đầu dự kiến
                    <input
                      type="datetime-local"
                      required
                      value={submitForm.proposedStart}
                      onChange={(e) =>
                        setSubmitForm({
                          ...submitForm,
                          proposedStart: e.target.value,
                        })
                      }
                    />
                  </label>
                  <label>
                    Kết thúc dự kiến
                    <input
                      type="datetime-local"
                      required
                      value={submitForm.proposedEnd}
                      onChange={(e) =>
                        setSubmitForm({
                          ...submitForm,
                          proposedEnd: e.target.value,
                        })
                      }
                    />
                  </label>
                  <label>
                    Ghi chú
                    <input
                      value={submitForm.note}
                      onChange={(e) =>
                        setSubmitForm({ ...submitForm, note: e.target.value })
                      }
                    />
                  </label>
                  <div className="full">
                    <button disabled={busy}>Gửi duyệt phiên bản mới</button>
                  </div>
                </form>
              )}
            {plant && currentRequest.status === 'PENDING_APPROVAL' && (
              <form
                className="form-grid"
                onSubmit={(event) =>
                  submit(event, 'Đã ghi quyết định.', () =>
                    request(
                      `/maintenance/requests/${currentRequest.id}/decide`,
                      {
                        method: 'POST',
                        body: JSON.stringify({
                          ...decision,
                          ...(decision.riskAcceptanceUntil
                            ? {
                                riskAcceptanceUntil: localIso(
                                  decision.riskAcceptanceUntil,
                                ),
                              }
                            : { riskAcceptanceUntil: undefined }),
                        }),
                      },
                    ),
                  )
                }
              >
                <label>
                  Quyết định
                  <select
                    value={decision.outcome}
                    onChange={(e) =>
                      setDecision({ ...decision, outcome: e.target.value })
                    }
                  >
                    <option value="APPROVED">Duyệt</option>
                    <option value="RETURNED">Trả lại chỉnh lý</option>
                    <option value="REJECTED">Từ chối</option>
                  </select>
                </label>
                <label>
                  Ngân sách tối đa VND
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={submitForm.budgetLimitVnd}
                    onChange={(e) =>
                      setSubmitForm({
                        ...submitForm,
                        budgetLimitVnd: e.target.value,
                      })
                    }
                  />
                </label>
                <label>
                  Hạn chấp nhận rủi ro (nếu chuyển cấp)
                  <input
                    type="datetime-local"
                    value={decision.riskAcceptanceUntil}
                    onChange={(e) =>
                      setDecision({
                        ...decision,
                        riskAcceptanceUntil: e.target.value,
                      })
                    }
                  />
                </label>
                <label className="full">
                  Lý do / điều kiện
                  <textarea
                    value={decision.reason}
                    onChange={(e) =>
                      setDecision({ ...decision, reason: e.target.value })
                    }
                  />
                </label>
                <div className="full">
                  <button disabled={busy}>Ghi quyết định</button>
                </div>
              </form>
            )}
            {plant && currentRequest.status === 'PENDING_ACCEPTANCE' && (
              <form
                className="form-grid"
                onSubmit={(event) =>
                  submit(event, 'Đã ghi chấp nhận rủi ro tồn dư.', () =>
                    request(
                      `/maintenance/requests/${currentRequest.id}/accept-risk`,
                      {
                        method: 'POST',
                        body: JSON.stringify({
                          until: localIso(residualApproval.until),
                          reason: residualApproval.reason,
                        }),
                      },
                    ),
                  )
                }
              >
                <h3 className="full">
                  Chấp nhận rủi ro tồn dư (nếu đánh giá sau bảo trì còn cao)
                </h3>
                <label>
                  Hiệu lực đến
                  <input
                    type="datetime-local"
                    required
                    value={residualApproval.until}
                    onChange={(e) =>
                      setResidualApproval({
                        ...residualApproval,
                        until: e.target.value,
                      })
                    }
                  />
                </label>
                <label className="full">
                  Lý do và điều kiện kiểm soát
                  <textarea
                    required
                    value={residualApproval.reason}
                    onChange={(e) =>
                      setResidualApproval({
                        ...residualApproval,
                        reason: e.target.value,
                      })
                    }
                  />
                </label>
                <div className="full">
                  <button disabled={busy}>Ghi chấp nhận</button>
                </div>
              </form>
            )}
            {currentRequest.proposedStart && (
              <p className="note">
                Lịch đề xuất: {formatDate(currentRequest.proposedStart)} –{' '}
                {formatDate(currentRequest.proposedEnd)}
              </p>
            )}
          </div>
        )}
      </section>

      <section className="panel">
        <div className="section-title">
          <h2>4. Thực hiện và nghiệm thu</h2>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Phiếu</th>
                <th>Thiết bị</th>
                <th>Lịch</th>
                <th>Trạng thái</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {works.data?.map((item) => (
                <tr key={item.id}>
                  <td>{item.requestCode}</td>
                  <td>{displayDemoText(item.assetCode)}</td>
                  <td>{formatDate(item.proposedStart)}</td>
                  <td>{statusNames[item.status] ?? item.status}</td>
                  <td>
                    <button
                      className="text-button"
                      onClick={() => setSelectedWork(item.id)}
                    >
                      Mở
                    </button>
                  </td>
                </tr>
              ))}
              {!works.data?.length && (
                <tr>
                  <td colSpan={5}>Chưa có công việc được duyệt.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {currentWork && (
          <div className="separated">
            <h3>
              {currentWork.requestCode} ·{' '}
              {statusNames[currentWork.status] ?? currentWork.status}
            </h3>
            {manager && currentWork.status === 'PLANNED' && (
              <form
                className="form-grid"
                onSubmit={(event) =>
                  submit(event, 'Đã phân công kỹ thuật viên.', () =>
                    request(
                      `/maintenance/work-orders/${currentWork.id}/assign`,
                      {
                        method: 'POST',
                        body: JSON.stringify({
                          ...assignment,
                          plannedHours: Number(assignment.plannedHours),
                        }),
                      },
                    ),
                  )
                }
              >
                <label>
                  Kỹ thuật viên
                  <select
                    required
                    value={assignment.userId}
                    onChange={(e) =>
                      setAssignment({ ...assignment, userId: e.target.value })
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
                  Vai trò thực hiện
                  <input
                    required
                    value={assignment.workRole}
                    onChange={(e) =>
                      setAssignment({ ...assignment, workRole: e.target.value })
                    }
                  />
                </label>
                <label>
                  Giờ công dự kiến
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={assignment.plannedHours}
                    onChange={(e) =>
                      setAssignment({
                        ...assignment,
                        plannedHours: e.target.value,
                      })
                    }
                  />
                </label>
                <div className="full">
                  <button disabled={busy}>Phân công</button>
                </div>
              </form>
            )}
            {(manager || technician) && currentWork.status === 'PLANNED' && (
              <button
                disabled={busy}
                onClick={() =>
                  void act('Đã bắt đầu công việc.', () =>
                    request(
                      `/maintenance/work-orders/${currentWork.id}/start`,
                      { method: 'POST' },
                    ),
                  )
                }
              >
                Bắt đầu công việc
              </button>
            )}
            {(manager || technician) &&
              ['IN_PROGRESS', 'REWORK_REQUIRED'].includes(
                currentWork.status,
              ) && (
                <form
                  className="form-grid"
                  onSubmit={(event) =>
                    submit(event, 'Đã gửi nghiệm thu.', () =>
                      request(
                        `/maintenance/work-orders/${currentWork.id}/complete`,
                        {
                          method: 'POST',
                          body: JSON.stringify({
                            ...completion,
                            actualLabourCostVnd: Number(
                              completion.actualLabourCostVnd,
                            ),
                            actualOtherCostVnd: Number(
                              completion.actualOtherCostVnd,
                            ),
                            actualDowntimeHours: Number(
                              completion.actualDowntimeHours,
                            ),
                          }),
                        },
                      ),
                    )
                  }
                >
                  <label className="full">
                    Nội dung đã làm
                    <textarea
                      required
                      value={completion.description}
                      onChange={(e) =>
                        setCompletion({
                          ...completion,
                          description: e.target.value,
                        })
                      }
                    />
                  </label>
                  {(
                    [
                      'actualLabourCostVnd',
                      'actualOtherCostVnd',
                      'actualDowntimeHours',
                    ] as const
                  ).map((key) => (
                    <label key={key}>
                      {
                        {
                          actualLabourCostVnd: 'Chi phí nhân công VND',
                          actualOtherCostVnd: 'Chi phí khác VND',
                          actualDowntimeHours: 'Giờ dừng máy thực tế',
                        }[key]
                      }
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={completion[key]}
                        onChange={(e) =>
                          setCompletion({
                            ...completion,
                            [key]: e.target.value,
                          })
                        }
                      />
                    </label>
                  ))}
                  <div className="full">
                    <button disabled={busy}>Gửi nghiệm thu</button>
                  </div>
                </form>
              )}
            {manager && currentWork.status === 'PENDING_ACCEPTANCE' && (
              <form
                className="form-grid"
                onSubmit={(event) =>
                  submit(event, 'Đã ghi nghiệm thu.', () =>
                    request(
                      `/maintenance/work-orders/${currentWork.id}/accept`,
                      {
                        method: 'POST',
                        body: JSON.stringify({
                          ...acceptance,
                          postAssessmentId:
                            acceptance.postAssessmentId || undefined,
                          materialsUsed: acceptance.passed
                            ? (workDetail.data?.reservations ?? [])
                                .filter(
                                  (item) =>
                                    Number(
                                      usedMaterials[item.materialId]
                                        ?.quantity ?? 0,
                                    ) > 0,
                                )
                                .map((item) => ({
                                  materialId: item.materialId,
                                  quantity: Number(
                                    usedMaterials[item.materialId].quantity,
                                  ),
                                  unitPriceVnd: Number(
                                    usedMaterials[item.materialId]
                                      .unitPriceVnd ||
                                      item.referencePriceVnd ||
                                      0,
                                  ),
                                }))
                            : [],
                        }),
                      },
                    ),
                  )
                }
              >
                <label>
                  Kết quả
                  <select
                    value={String(acceptance.passed)}
                    onChange={(e) =>
                      setAcceptance({
                        ...acceptance,
                        passed: e.target.value === 'true',
                      })
                    }
                  >
                    <option value="true">Đạt</option>
                    <option value="false">Không đạt – làm lại</option>
                  </select>
                </label>
                <label>
                  Đánh giá sau bảo trì
                  <select
                    value={acceptance.postAssessmentId}
                    onChange={(e) =>
                      setAcceptance({
                        ...acceptance,
                        postAssessmentId: e.target.value,
                      })
                    }
                  >
                    <option value="">Chọn nếu nghiệm thu đạt</option>
                    {confirmed
                      .filter(
                        (item) => item.assetCode === currentWork.assetCode,
                      )
                      .map((item) => (
                        <option key={item.id} value={item.id}>
                          #{item.id} · R={item.r} ·{' '}
                          {formatDate(item.dataCutoffAt)}
                        </option>
                      ))}
                  </select>
                </label>
                <label className="full">
                  Bằng chứng nghiệm thu
                  <textarea
                    required
                    value={acceptance.evidence}
                    onChange={(e) =>
                      setAcceptance({ ...acceptance, evidence: e.target.value })
                    }
                  />
                </label>
                {acceptance.passed &&
                  workDetail.data?.reservations
                    .filter((item) => item.status === 'ACTIVE')
                    .map((item) => (
                      <div className="full form-grid" key={item.materialId}>
                        <strong>
                          {item.code} · {item.name} (giữ chỗ {item.quantity}{' '}
                          {item.unit})
                        </strong>
                        <label>
                          Số lượng thực dùng
                          <input
                            type="number"
                            min="0"
                            max={item.quantity}
                            step="0.001"
                            value={
                              usedMaterials[item.materialId]?.quantity ?? ''
                            }
                            onChange={(event) =>
                              setUsedMaterials({
                                ...usedMaterials,
                                [item.materialId]: {
                                  quantity: event.target.value,
                                  unitPriceVnd:
                                    usedMaterials[item.materialId]
                                      ?.unitPriceVnd ??
                                    item.referencePriceVnd ??
                                    '0',
                                },
                              })
                            }
                          />
                        </label>
                        <label>
                          Đơn giá thực tế VND
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={
                              usedMaterials[item.materialId]?.unitPriceVnd ??
                              item.referencePriceVnd ??
                              '0'
                            }
                            onChange={(event) =>
                              setUsedMaterials({
                                ...usedMaterials,
                                [item.materialId]: {
                                  quantity:
                                    usedMaterials[item.materialId]?.quantity ??
                                    '',
                                  unitPriceVnd: event.target.value,
                                },
                              })
                            }
                          />
                        </label>
                      </div>
                    ))}
                <div className="full">
                  <button disabled={busy}>Ghi nghiệm thu</button>
                </div>
              </form>
            )}
          </div>
        )}
      </section>

      <section className="panel">
        <div className="section-title">
          <h2>5. Báo cáo tổng hợp</h2>
          <div>
            <button onClick={downloadReport} disabled={!report.data}>
              Tải CSV
            </button>{' '}
            <button
              onClick={() => void downloadExcel()}
              disabled={!report.data}
            >
              Tải Excel
            </button>{' '}
            <button className="ghost" onClick={() => window.print()}>
              In / lưu PDF
            </button>
          </div>
        </div>
        <p>
          Thời điểm lập:{' '}
          {report.data ? formatDate(report.data.generatedAt) : 'Đang tải…'}
        </p>
        <div className="stats">
          <div>
            <span>Thiết bị</span>
            <strong>
              {report.data?.assets.reduce((sum, item) => sum + item.count, 0) ??
                '—'}
            </strong>
          </div>
          <div>
            <span>Phiếu bảo trì</span>
            <strong>
              {report.data?.requests.reduce(
                (sum, item) => sum + item.count,
                0,
              ) ?? '—'}
            </strong>
          </div>
          <div>
            <span>Đã nghiệm thu</span>
            <strong>{report.data?.totals.acceptedCount ?? '—'}</strong>
          </div>
          <div>
            <span>Chi phí thực tế</span>
            <strong>
              {report.data
                ? formatMoney(report.data.totals.actualCostVnd)
                : '—'}
            </strong>
          </div>
        </div>
        <p className="note">
          Sự cố: {report.data?.incidents.incidentCount ?? '—'}; MTTR:{' '}
          {report.data?.incidents.mttrHours
            ? `${report.data.incidents.mttrHours} giờ`
            : 'thiếu dữ liệu'}
          ; cặp đánh giá trước/sau:{' '}
          {report.data?.effectiveness.pairedCount ?? '—'}; mức giảm R trung
          bình:{' '}
          {report.data?.effectiveness.averageRiskReduction ?? 'thiếu dữ liệu'}.{' '}
          {report.data?.effectiveness.mtbfHours
            ? `MTBF: ${report.data.effectiveness.mtbfHours} giờ (tổng ${report.data.effectiveness.totalOperatingHours ?? '0'} giờ vận hành).`
            : (report.data?.effectiveness.mtbfReason ??
              'MTBF chưa tính vì thiếu lịch sử giờ vận hành theo kỳ.')}
        </p>
        <p className="note">
          Số liệu từ bản ghi hiện có. Chỉ tính chi phí công việc đã ghi; thiết
          bị chưa có đánh giá không được xem là rủi ro thấp.
        </p>
      </section>

      <section className="card">
        <h3>6. Lịch sử giờ vận hành theo kỳ (MTBF)</h3>
        <form
          onSubmit={submitOperatingPeriod}
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
            maxWidth: '480px',
            marginBottom: '20px',
          }}
        >
          <label style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <span>Thiết bị</span>
            <select
              required
              value={opForm.assetId}
              onChange={(e) =>
                setOpForm({ ...opForm, assetId: e.target.value })
              }
            >
              <option value="">-- Chọn thiết bị --</option>
              {(assets.data?.items ?? []).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.code} — {a.name}
                </option>
              ))}
            </select>
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <span>Từ ngày</span>
            <input
              type="date"
              required
              value={opForm.periodStart}
              onChange={(e) =>
                setOpForm({ ...opForm, periodStart: e.target.value })
              }
            />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <span>Đến ngày</span>
            <input
              type="date"
              required
              value={opForm.periodEnd}
              onChange={(e) =>
                setOpForm({ ...opForm, periodEnd: e.target.value })
              }
            />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <span>Số giờ vận hành</span>
            <input
              type="number"
              min="0"
              step="0.01"
              required
              placeholder="VD: 720"
              value={opForm.operatingHours}
              onChange={(e) =>
                setOpForm({ ...opForm, operatingHours: e.target.value })
              }
            />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <span>Ghi chú</span>
            <input
              type="text"
              placeholder="Tuỳ chọn"
              value={opForm.notes}
              onChange={(e) => setOpForm({ ...opForm, notes: e.target.value })}
            />
          </label>
          <div>
            <button type="submit" className="primary">
              Lưu giờ vận hành
            </button>
          </div>
        </form>
        <table className="table">
          <thead>
            <tr>
              <th>Thiết bị</th>
              <th>Từ ngày</th>
              <th>Đến ngày</th>
              <th>Giờ vận hành</th>
              <th>Ghi chú</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {(operatingPeriods.data ?? []).length === 0 ? (
              <tr>
                <td colSpan={6}>Chưa có lịch sử giờ vận hành theo kỳ.</td>
              </tr>
            ) : (
              (operatingPeriods.data ?? []).map((p) => (
                <tr key={p.id}>
                  <td>
                    {p.assetCode} — {p.assetName}
                  </td>
                  <td>{p.periodStart}</td>
                  <td>{p.periodEnd}</td>
                  <td>{p.operatingHours}</td>
                  <td>{p.notes ?? '—'}</td>
                  <td>
                    <button
                      type="button"
                      onClick={() => deleteOperatingPeriod(p.id)}
                    >
                      Xoá
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>
    </>
  );
}
