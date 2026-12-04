import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import ExcelJS from 'exceljs';
import { DataSource, EntityManager } from 'typeorm';
import { writeAudit } from '../../common/audit';
import { RoleCode } from '../../common/roles';
import {
  AcceptanceDto,
  AssignmentDto,
  AvailabilityDto,
  CompleteWorkDto,
  CreateOperatingPeriodDto,
  DecisionDto,
  MaterialDto,
  OptionDto,
  ReportQueryDto,
  RequestDto,
  RequestVersionDto,
  RiskAcceptanceDto,
  SkillDto,
  StockMovementDto,
  UserSkillDto,
  WindowDto,
} from './maintenance.dto';

export interface RequestRow {
  id: string;
  code: string;
  assetId: string;
  assetCode: string;
  description: string;
  status: string;
  dueAt: Date | null;
  createdAt: Date;
  versionId: string | null;
  versionNo: number | null;
  optionId: string | null;
  optionName: string | null;
  proposedStart: Date | null;
  proposedEnd: Date | null;
}

export interface WorkRow {
  id: string;
  requestId: string;
  requestCode: string;
  assetId: string;
  status: string;
  startedAt: Date | null;
  endedAt: Date | null;
  proposedStart: Date;
  proposedEnd: Date;
}

@Injectable()
export class MaintenanceService {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  private async one<T>(
    manager: DataSource | EntityManager,
    sql: string,
    params: unknown[],
    message: string,
  ): Promise<T> {
    const rows = (await manager.query(sql, params)) as T[];
    if (!rows[0]) throw new NotFoundException(message);
    return rows[0];
  }

  async deleteOperatingPeriod(id: string) {
    const rows = await this.db.query(
      `DELETE FROM asset_operating_periods WHERE id = $1 RETURNING id::text AS id`,
      [id],
    );
    if (!rows[0]) {
      throw new NotFoundException('Không tìm thấy kỳ giờ vận hành');
    }
    return { deleted: true, id: rows[0].id };
  }

  async materials() {
    return this.db.query(
      `SELECT m.id::text AS id, m.code, m.name, m.unit,
              m.reference_price::text AS "referencePriceVnd", m.active,
              COALESCE(SUM(sm.quantity_delta), 0)::text AS stock
       FROM materials m LEFT JOIN stock_movements sm ON sm.material_id = m.id
       GROUP BY m.id ORDER BY m.code`,
    );
  }

  async technicians() {
    return this.db.query(
      `SELECT DISTINCT u.id::text AS id, u.name, u.employee_code AS "employeeCode"
       FROM users u JOIN user_roles ur ON ur.user_id = u.id
       JOIN roles r ON r.id = ur.role_id
       WHERE u.active AND r.code = 'TECHNICIAN' ORDER BY u.name`,
    );
  }

  async skills() {
    return this.db.query(
      'SELECT id::text AS id, code, name FROM skills ORDER BY code',
    );
  }

  async addSkill(input: SkillDto, actorId: string) {
    return this.db.transaction(async (manager) => {
      const code = input.code.trim().toUpperCase();
      const existing = await manager.query(
        'SELECT id FROM skills WHERE code = $1',
        [code],
      );
      if (existing.length) throw new ConflictException('Mã kỹ năng đã tồn tại');
      const [row] = await manager.query(
        'INSERT INTO skills(code,name) VALUES ($1,$2) RETURNING id::text AS id, code, name',
        [code, input.name.trim()],
      );
      await writeAudit(manager, actorId, 'SKILL', row.id, 'CREATE', null, row);
      return row;
    });
  }

  async addUserSkill(input: UserSkillDto, actorId: string) {
    return this.db.transaction(async (manager) => {
      const technician = await manager.query(
        `SELECT u.id FROM users u JOIN user_roles ur ON ur.user_id = u.id
         JOIN roles r ON r.id = ur.role_id
         WHERE u.id = $1 AND u.active AND r.code = 'TECHNICIAN'`,
        [input.userId],
      );
      if (!technician.length)
        throw new NotFoundException('Không tìm thấy kỹ thuật viên');
      await this.one(
        manager,
        'SELECT id FROM skills WHERE id = $1',
        [input.skillId],
        'Không tìm thấy kỹ năng',
      );
      await manager.query(
        `INSERT INTO user_skills(user_id,skill_id,valid_until) VALUES ($1,$2,$3)
         ON CONFLICT (user_id,skill_id) DO UPDATE SET valid_until = EXCLUDED.valid_until`,
        [input.userId, input.skillId, input.validUntil ?? null],
      );
      await writeAudit(
        manager,
        actorId,
        'USER_SKILL',
        `${input.userId}:${input.skillId}`,
        'ASSIGN',
        null,
        input,
      );
      return {
        userId: input.userId,
        skillId: input.skillId,
        validUntil: input.validUntil ?? null,
      };
    });
  }

  async addAvailability(input: AvailabilityDto, actorId: string) {
    if (new Date(input.endAt) <= new Date(input.startAt))
      throw new BadRequestException('Thời gian kết thúc phải sau bắt đầu');
    return this.db.transaction(async (manager) => {
      await this.one(
        manager,
        'SELECT id FROM users WHERE id = $1 AND active',
        [input.userId],
        'Không tìm thấy tài khoản đang hoạt động',
      );
      const [row] = await manager.query(
        `INSERT INTO technician_availability(user_id,start_at,end_at,available_hours)
         VALUES ($1,$2,$3,$4) RETURNING id::text AS id`,
        [input.userId, input.startAt, input.endAt, input.availableHours],
      );
      await writeAudit(
        manager,
        actorId,
        'TECHNICIAN_AVAILABILITY',
        row.id,
        'CREATE',
        null,
        input,
      );
      return { id: row.id, ...input };
    });
  }

  async windows() {
    return this.db.query(
      `SELECT w.id::text AS id, w.asset_id::text AS "assetId", a.code AS "assetCode",
              w.start_at AS "startAt", w.end_at AS "endAt",
              w.approved_by::text AS "approvedBy"
       FROM maintenance_windows w JOIN assets a ON a.id = w.asset_id
       ORDER BY w.start_at DESC LIMIT 500`,
    );
  }

  async addWindow(input: WindowDto, actorId: string) {
    if (
      new Date(input.startAt) <= new Date() ||
      new Date(input.endAt) <= new Date(input.startAt)
    )
      throw new BadRequestException(
        'Cửa sổ dừng máy phải ở tương lai và có thời gian hợp lệ',
      );
    return this.db.transaction(async (manager) => {
      await this.one(
        manager,
        'SELECT id FROM assets WHERE id = $1',
        [input.assetId],
        'Không tìm thấy thiết bị',
      );
      const [row] = await manager.query(
        `INSERT INTO maintenance_windows(asset_id,start_at,end_at)
         VALUES ($1,$2,$3) RETURNING id::text AS id`,
        [input.assetId, input.startAt, input.endAt],
      );
      await writeAudit(
        manager,
        actorId,
        'MAINTENANCE_WINDOW',
        row.id,
        'CREATE',
        null,
        input,
      );
      return { id: row.id, ...input, approvedBy: null };
    });
  }

  async approveWindow(id: string, actorId: string) {
    return this.db.transaction(async (manager) => {
      const [window] = (await manager.query(
        `SELECT id::text AS id, asset_id::text AS "assetId", start_at AS "startAt",
                end_at AS "endAt", approved_by AS "approvedBy"
         FROM maintenance_windows WHERE id = $1 FOR UPDATE`,
        [id],
      )) as Array<{
        id: string;
        assetId: string;
        startAt: Date;
        endAt: Date;
        approvedBy: string | null;
      }>;
      if (!window)
        throw new NotFoundException('Không tìm thấy cửa sổ dừng máy');
      if (window.approvedBy)
        throw new ConflictException('Cửa sổ đã được duyệt');
      if (new Date(window.startAt) <= new Date())
        throw new ConflictException('Cửa sổ đã bắt đầu hoặc quá hạn');
      const overlap = await manager.query(
        `SELECT id FROM maintenance_windows WHERE asset_id = $1 AND approved_by IS NOT NULL
         AND tstzrange(start_at,end_at,'[)') && tstzrange($2::timestamptz,$3::timestamptz,'[)') LIMIT 1`,
        [window.assetId, window.startAt, window.endAt],
      );
      if (overlap.length)
        throw new ConflictException('Cửa sổ dừng máy trùng lịch đã duyệt');
      await manager.query(
        'UPDATE maintenance_windows SET approved_by = $2 WHERE id = $1',
        [id, actorId],
      );
      await writeAudit(
        manager,
        actorId,
        'MAINTENANCE_WINDOW',
        id,
        'APPROVE',
        window,
        { ...window, approvedBy: actorId },
      );
      return { id, approvedBy: actorId };
    });
  }

  private async availableStock(
    manager: DataSource | EntityManager,
    materialId: string,
  ) {
    const [row] = (await manager.query(
      `SELECT m.active,
              COALESCE((SELECT SUM(quantity_delta) FROM stock_movements WHERE material_id = m.id),0)::numeric
              - COALESCE((SELECT SUM(quantity) FROM material_reservations
                          WHERE material_id = m.id AND status = 'ACTIVE'),0)::numeric AS available
       FROM materials m WHERE m.id = $1`,
      [materialId],
    )) as Array<{ active: boolean; available: string }>;
    if (!row?.active)
      throw new NotFoundException('Vật tư không tồn tại hoặc ngừng dùng');
    return Number(row.available);
  }

  async addMaterial(input: MaterialDto, actorId: string) {
    return this.db.transaction(async (manager) => {
      const code = input.code.trim().toUpperCase();
      const duplicate = await manager.query(
        'SELECT id FROM materials WHERE code = $1',
        [code],
      );
      if (duplicate.length) throw new ConflictException('Mã vật tư đã tồn tại');
      const [row] = await manager.query(
        `INSERT INTO materials(code, name, unit, reference_price)
         VALUES ($1, $2, $3, $4) RETURNING id::text AS id, code, name, unit`,
        [
          code,
          input.name.trim(),
          input.unit.trim(),
          input.referencePriceVnd ?? null,
        ],
      );
      await writeAudit(
        manager,
        actorId,
        'MATERIAL',
        row.id,
        'CREATE',
        null,
        row,
      );
      return row;
    });
  }

  async stock(input: StockMovementDto, actorId: string) {
    if (input.quantityDelta === 0)
      throw new BadRequestException('Số lượng thay đổi phải khác 0');
    return this.db.transaction(async (manager) => {
      await this.one(
        manager,
        'SELECT id FROM materials WHERE id = $1 AND active FOR UPDATE',
        [input.materialId],
        'Không tìm thấy vật tư còn hiệu lực',
      );
      const [balance] = (await manager.query(
        `SELECT COALESCE(SUM(quantity_delta), 0)::numeric AS stock
         FROM stock_movements WHERE material_id = $1`,
        [input.materialId],
      )) as Array<{ stock: string }>;
      if (Number(balance.stock) + input.quantityDelta < 0)
        throw new ConflictException('Không đủ tồn kho để xuất vật tư');
      if (
        input.quantityDelta < 0 &&
        (await this.availableStock(manager, input.materialId)) +
          input.quantityDelta <
          0
      )
        throw new ConflictException(
          'Vật tư đã được giữ chỗ cho công việc khác',
        );
      const [row] = await manager.query(
        `INSERT INTO stock_movements(material_id, quantity_delta, reason, reference_type)
         VALUES ($1, $2, $3, 'MANUAL') RETURNING id::text AS id`,
        [input.materialId, input.quantityDelta, input.reason.trim()],
      );
      await writeAudit(
        manager,
        actorId,
        'STOCK_MOVEMENT',
        row.id,
        'CREATE',
        null,
        input,
      );
      return { id: row.id, stock: Number(balance.stock) + input.quantityDelta };
    });
  }

  async options(assessmentId?: string) {
    if (assessmentId && !/^[1-9]\d{0,18}$/.test(assessmentId))
      throw new BadRequestException('ID đánh giá không hợp lệ');
    const items = await this.db.query(
      `SELECT o.id::text AS id, o.assessment_id::text AS "assessmentId",
              ass.code AS "assetCode", o.name, o.option_type AS "optionType",
              o.planned_cost_vnd::text AS "plannedCostVnd",
              o.downtime_cost_vnd::text AS "downtimeCostVnd",
              o.labour_hours::text AS "labourHours", o.downtime_hours::text AS "downtimeHours",
              o.probability_before::text AS "probabilityBefore",
              o.probability_after::text AS "probabilityAfter",
              o.failure_loss_vnd::text AS "failureLossVnd",
              o.residual_l AS "residualL", o.residual_c AS "residualC",
              o.feasibility_status AS "feasibilityStatus", o.assumptions,
              o.created_at AS "createdAt"
       FROM maintenance_options o JOIN risk_assessments ra ON ra.id = o.assessment_id
       JOIN failure_modes f ON f.id = ra.failure_mode_id JOIN assets ass ON ass.id = f.asset_id
       WHERE ($1::bigint IS NULL OR o.assessment_id = $1)
       ORDER BY o.created_at DESC, o.id DESC LIMIT 500`,
      [assessmentId ?? null],
    );
    return items.map((item: Record<string, unknown>) => ({
      ...item,
      estimatedTotalVnd:
        Number(item.plannedCostVnd) +
        Number(item.downtimeCostVnd) +
        (item.probabilityBefore !== null &&
        item.probabilityAfter !== null &&
        item.failureLossVnd !== null
          ? Number(item.probabilityAfter) * Number(item.failureLossVnd)
          : 0),
      expectedLossKnown:
        item.probabilityBefore !== null &&
        item.probabilityAfter !== null &&
        item.failureLossVnd !== null,
    }));
  }

  async addOption(input: OptionDto, actorId: string) {
    const probabilities = [input.probabilityBefore, input.probabilityAfter];
    if (probabilities.filter((value) => value !== undefined).length === 1)
      throw new BadRequestException(
        'Cần nhập cả hai xác suất hoặc bỏ trống cả hai',
      );
    if (probabilities[0] !== undefined && input.failureLossVnd === undefined)
      throw new BadRequestException(
        'Cần tổn thất sự cố khi so sánh chi phí kỳ vọng',
      );
    if (probabilities[0] !== undefined && !input.probabilitySource?.trim())
      throw new BadRequestException('Xác suất cần nguồn dữ liệu đã hiệu chuẩn');
    if ((input.residualL === undefined) !== (input.residualC === undefined))
      throw new BadRequestException('Cần nhập cả hai điểm rủi ro tồn dư');
    if (input.residualL === undefined || input.residualC === undefined)
      throw new BadRequestException('Phương án cần ước lượng rủi ro tồn dư');
    if (
      new Set((input.materials ?? []).map((item) => item.materialId)).size !==
      (input.materials ?? []).length
    )
      throw new BadRequestException('Vật tư bị lặp trong phương án');
    if (
      new Set((input.skills ?? []).map((item) => item.skillId)).size !==
      (input.skills ?? []).length
    )
      throw new BadRequestException('Kỹ năng bị lặp trong phương án');
    return this.db.transaction(async (manager) => {
      const assessment = await this.one<{
        id: string;
        status: string;
        safetyOverride: boolean;
        assetId: string;
      }>(
        manager,
        `SELECT ra.id::text AS id, ra.status, ra.safety_override AS "safetyOverride",
                f.asset_id::text AS "assetId"
         FROM risk_assessments ra JOIN failure_modes f ON f.id = ra.failure_mode_id
         WHERE ra.id = $1`,
        [input.assessmentId],
        'Không tìm thấy đánh giá rủi ro',
      );
      if (assessment.status !== 'CONFIRMED')
        throw new ConflictException(
          'Chỉ lập phương án từ đánh giá đã xác nhận',
        );
      let feasibility: 'FEASIBLE' | 'INFEASIBLE' | 'ESCALATED' = 'FEASIBLE';
      const reasons: string[] = [];
      for (const requirement of input.materials ?? []) {
        if (
          (await this.availableStock(manager, requirement.materialId)) <
          requirement.quantity
        ) {
          feasibility = 'INFEASIBLE';
          reasons.push(`Thiếu vật tư ${requirement.materialId}`);
        }
      }
      if (
        assessment.safetyOverride &&
        input.residualL !== undefined &&
        input.residualC !== undefined &&
        input.residualL * input.residualC > 9
      ) {
        feasibility = 'ESCALATED';
        reasons.push('Rủi ro an toàn tồn dư cần chuyển cấp');
      }
      const [row] = await manager.query(
        `INSERT INTO maintenance_options(
          assessment_id, name, option_type, planned_cost_vnd, downtime_cost_vnd,
          probability_before, probability_after, failure_loss_vnd,
          residual_l, residual_c, labour_hours, downtime_hours,
          feasibility_status, assumptions)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::jsonb)
         RETURNING id::text AS id`,
        [
          input.assessmentId,
          input.name.trim(),
          input.optionType,
          input.plannedCostVnd,
          input.downtimeCostVnd,
          input.probabilityBefore ?? null,
          input.probabilityAfter ?? null,
          input.failureLossVnd ?? null,
          input.residualL ?? null,
          input.residualC ?? null,
          input.labourHours,
          input.downtimeHours,
          feasibility,
          JSON.stringify({
            note: input.assumptions?.trim() ?? '',
            reasons,
            probabilitySource: input.probabilitySource?.trim() ?? null,
          }),
        ],
      );
      for (const requirement of input.materials ?? [])
        await manager.query(
          `INSERT INTO option_requirements(option_id, material_id, quantity)
           VALUES ($1,$2,$3)`,
          [row.id, requirement.materialId, requirement.quantity],
        );
      for (const requirement of input.skills ?? []) {
        await this.one(
          manager,
          'SELECT id FROM skills WHERE id = $1',
          [requirement.skillId],
          'Không tìm thấy kỹ năng',
        );
        await manager.query(
          `INSERT INTO option_requirements(option_id, skill_id, quantity)
           VALUES ($1,$2,$3)`,
          [row.id, requirement.skillId, requirement.hours],
        );
      }
      await writeAudit(
        manager,
        actorId,
        'MAINTENANCE_OPTION',
        row.id,
        'CREATE',
        null,
        { ...input, feasibility, reasons },
      );
      return { id: row.id, feasibilityStatus: feasibility, reasons };
    });
  }

  private requestSql = `SELECT r.id::text AS id, r.code, r.asset_id::text AS "assetId",
      a.code AS "assetCode", r.description, r.status, r.due_at AS "dueAt",
      r.created_at AS "createdAt", v.id::text AS "versionId", v.version_no AS "versionNo",
      v.selected_option_id::text AS "optionId", o.name AS "optionName",
      v.proposed_start AS "proposedStart", v.proposed_end AS "proposedEnd"
    FROM maintenance_requests r JOIN assets a ON a.id = r.asset_id
    LEFT JOIN LATERAL (SELECT * FROM request_versions WHERE request_id = r.id
      ORDER BY version_no DESC LIMIT 1) v ON true
    LEFT JOIN maintenance_options o ON o.id = v.selected_option_id`;

  async requests() {
    return this.db.query(
      `${this.requestSql} ORDER BY r.updated_at DESC, r.id DESC LIMIT 500`,
    );
  }
  async request(
    id: string,
    manager: DataSource | EntityManager = this.db,
  ): Promise<RequestRow> {
    return this.one<RequestRow>(
      manager,
      `${this.requestSql} WHERE r.id = $1`,
      [id],
      'Không tìm thấy phiếu bảo trì',
    );
  }

  async addRequest(input: RequestDto, actorId: string) {
    if (input.dueAt && new Date(input.dueAt) <= new Date())
      throw new BadRequestException('Hạn xử lý phải ở tương lai');
    return this.db.transaction(async (manager) => {
      await this.one(
        manager,
        'SELECT id FROM assets WHERE id = $1 AND status = $2',
        [input.assetId, 'ACTIVE'],
        'Không tìm thấy thiết bị đang hoạt động',
      );
      const code = `BT-${randomUUID().slice(0, 8).toUpperCase()}`;
      const [row] = await manager.query(
        `INSERT INTO maintenance_requests(code, asset_id, created_by, description, due_at)
         VALUES ($1,$2,$3,$4,$5) RETURNING id::text AS id`,
        [
          code,
          input.assetId,
          actorId,
          input.description.trim(),
          input.dueAt ?? null,
        ],
      );
      await writeAudit(
        manager,
        actorId,
        'MAINTENANCE_REQUEST',
        row.id,
        'CREATE',
        null,
        input,
      );
      return this.request(row.id, manager);
    });
  }

  async submit(id: string, input: RequestVersionDto, actorId: string) {
    const start = new Date(input.proposedStart);
    const end = new Date(input.proposedEnd);
    if (start <= new Date() || end <= start)
      throw new BadRequestException(
        'Khoảng thực hiện phải ở tương lai và có kết thúc sau bắt đầu',
      );
    return this.db.transaction(async (manager) => {
      await manager.query(
        'SELECT id FROM maintenance_requests WHERE id = $1 FOR UPDATE',
        [id],
      );
      const request = await this.request(id, manager);
      if (!['DRAFT', 'ASSESSING'].includes(request.status))
        throw new ConflictException('Phiếu hiện không thể gửi duyệt');
      const option = await this.one<{
        id: string;
        assetId: string;
        feasibility: string;
        safety: boolean;
        downtimeHours: string;
        plannedCostVnd: string;
        downtimeCostVnd: string;
        probabilityAfter: string | null;
        failureLossVnd: string | null;
        assessmentStatus: string;
      }>(
        manager,
        `SELECT o.id::text AS id, f.asset_id::text AS "assetId",
                o.feasibility_status AS feasibility, ra.safety_override AS safety,
                o.downtime_hours::text AS "downtimeHours",
                o.planned_cost_vnd::text AS "plannedCostVnd",
                o.downtime_cost_vnd::text AS "downtimeCostVnd",
                o.probability_after::text AS "probabilityAfter",
                o.failure_loss_vnd::text AS "failureLossVnd"
                , ra.status AS "assessmentStatus"
         FROM maintenance_options o JOIN risk_assessments ra ON ra.id = o.assessment_id
         JOIN failure_modes f ON f.id = ra.failure_mode_id WHERE o.id = $1`,
        [input.selectedOptionId],
        'Không tìm thấy phương án',
      );
      if (option.assetId !== request.assetId)
        throw new BadRequestException(
          'Phương án không thuộc thiết bị của phiếu',
        );
      if (option.assessmentStatus !== 'CONFIRMED')
        throw new ConflictException(
          'Đánh giá rủi ro của phương án không còn hiệu lực',
        );
      if (option.feasibility === 'INFEASIBLE')
        throw new ConflictException(
          'Phương án thiếu nguồn lực, không thể gửi duyệt',
        );
      const projectedCost =
        Number(option.plannedCostVnd) +
        Number(option.downtimeCostVnd) +
        (option.probabilityAfter !== null && option.failureLossVnd !== null
          ? Number(option.probabilityAfter) * Number(option.failureLossVnd)
          : 0);
      if (projectedCost > input.budgetLimitVnd)
        throw new ConflictException('Chi phí dự kiến vượt ngân sách của phiếu');
      if (Number(option.downtimeHours) > 0) {
        const approvedWindow = await manager.query(
          `SELECT id FROM maintenance_windows WHERE asset_id = $1 AND approved_by IS NOT NULL
           AND start_at <= $2 AND end_at >= $3 LIMIT 1`,
          [request.assetId, input.proposedStart, input.proposedEnd],
        );
        if (!approvedWindow.length)
          throw new ConflictException(
            'Thiếu cửa sổ dừng máy đã duyệt cho lịch đề xuất',
          );
      }
      const skills = (await manager.query(
        `SELECT skill_id::text AS "skillId", quantity::text AS hours
         FROM option_requirements WHERE option_id = $1 AND skill_id IS NOT NULL`,
        [input.selectedOptionId],
      )) as Array<{ skillId: string; hours: string }>;
      for (const skill of skills) {
        const qualified = await manager.query(
          `SELECT u.id FROM users u JOIN user_roles ur ON ur.user_id = u.id
           JOIN roles r ON r.id = ur.role_id AND r.code = 'TECHNICIAN'
           JOIN user_skills us ON us.user_id = u.id AND us.skill_id = $1
           JOIN technician_availability ta ON ta.user_id = u.id
           WHERE u.active AND (us.valid_until IS NULL OR us.valid_until >= ($3::timestamptz AT TIME ZONE 'UTC')::date)
             AND ta.start_at <= $2::timestamptz AND ta.end_at >= $3::timestamptz
             AND ta.available_hours >= $4 LIMIT 1`,
          [skill.skillId, input.proposedStart, input.proposedEnd, skill.hours],
        );
        if (!qualified.length)
          throw new ConflictException(
            `Thiếu kỹ thuật viên có kỹ năng ${skill.skillId} và giờ rảnh phù hợp`,
          );
      }
      const overlap = await manager.query(
        `SELECT w.id FROM work_orders w JOIN request_versions v ON v.id = w.approved_request_version_id
         JOIN maintenance_requests r ON r.id = v.request_id
         WHERE r.asset_id = $1 AND w.status NOT IN ('CANCELLED','ACCEPTED')
           AND tstzrange(v.proposed_start, v.proposed_end, '[)') && tstzrange($2::timestamptz, $3::timestamptz, '[)')
         LIMIT 1`,
        [request.assetId, input.proposedStart, input.proposedEnd],
      );
      if (overlap.length)
        throw new ConflictException('Trùng lịch với công việc bảo trì đang mở');
      const [version] = await manager.query(
        `INSERT INTO request_versions(request_id, version_no, selected_option_id,
         proposed_start, proposed_end, frozen_assumptions, created_by)
         VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7) RETURNING id::text AS id`,
        [
          id,
          (request.versionNo ?? 0) + 1,
          input.selectedOptionId,
          input.proposedStart,
          input.proposedEnd,
          JSON.stringify({
            note: input.note?.trim() ?? '',
            safety: option.safety,
            feasibility: option.feasibility,
            budgetLimitVnd: input.budgetLimitVnd,
            projectedCostVnd: projectedCost,
            expectedLossKnown: option.probabilityAfter !== null,
          }),
          actorId,
        ],
      );
      await manager.query(
        `UPDATE maintenance_requests SET status = 'PENDING_APPROVAL', updated_at = now() WHERE id = $1`,
        [id],
      );
      await writeAudit(
        manager,
        actorId,
        'MAINTENANCE_REQUEST',
        id,
        'SUBMIT',
        request,
        { versionId: version.id, ...input },
      );
      return this.request(id, manager);
    });
  }

  async decide(id: string, input: DecisionDto, actorId: string) {
    if (input.outcome !== 'APPROVED' && !input.reason?.trim())
      throw new BadRequestException('Trả lại hoặc từ chối cần ghi lý do');
    return this.db.transaction(async (manager) => {
      await manager.query(
        'SELECT id FROM maintenance_requests WHERE id = $1 FOR UPDATE',
        [id],
      );
      const request = await this.request(id, manager);
      if (request.status !== 'PENDING_APPROVAL' || !request.versionId)
        throw new ConflictException('Phiếu không chờ duyệt');
      const [version] = (await manager.query(
        `SELECT frozen_assumptions AS assumptions FROM request_versions WHERE id = $1`,
        [request.versionId],
      )) as Array<{ assumptions: { safety?: boolean; feasibility?: string } }>;
      if (
        input.outcome === 'APPROVED' &&
        version.assumptions.feasibility === 'ESCALATED' &&
        !input.riskAcceptanceUntil
      )
        throw new BadRequestException(
          'Phương án chuyển cấp cần hạn chấp nhận rủi ro',
        );
      if (
        input.riskAcceptanceUntil &&
        new Date(input.riskAcceptanceUntil) <= new Date()
      )
        throw new BadRequestException('Hạn chấp nhận rủi ro phải ở tương lai');
      await manager.query(
        `INSERT INTO approvals(request_version_id, approver_id, approval_level, outcome,
          reason, risk_acceptance_until) VALUES ($1,$2,'PLANT_MANAGER',$3,$4,$5)`,
        [
          request.versionId,
          actorId,
          input.outcome,
          input.reason?.trim() ?? null,
          input.riskAcceptanceUntil ?? null,
        ],
      );
      const status =
        input.outcome === 'APPROVED'
          ? 'APPROVED'
          : input.outcome === 'RETURNED'
            ? 'ASSESSING'
            : 'CANCELLED';
      await manager.query(
        'UPDATE maintenance_requests SET status = $2, updated_at = now() WHERE id = $1',
        [id, status],
      );
      if (input.outcome === 'APPROVED') {
        const requirements = (await manager.query(
          `SELECT material_id::text AS "materialId", quantity::text AS quantity
           FROM option_requirements WHERE option_id = $1 AND material_id IS NOT NULL
           ORDER BY material_id`,
          [request.optionId],
        )) as Array<{ materialId: string; quantity: string }>;
        for (const item of requirements) {
          await manager.query(
            'SELECT id FROM materials WHERE id = $1 FOR UPDATE',
            [item.materialId],
          );
          if (
            (await this.availableStock(manager, item.materialId)) <
            Number(item.quantity)
          )
            throw new ConflictException(
              `Thiếu vật tư ${item.materialId} tại thời điểm duyệt`,
            );
        }
        const [work] = await manager.query(
          `INSERT INTO work_orders(approved_request_version_id) VALUES ($1) RETURNING id::text AS id`,
          [request.versionId],
        );
        for (const item of requirements)
          await manager.query(
            `INSERT INTO material_reservations(work_order_id, material_id, quantity, status)
             VALUES ($1,$2,$3,'ACTIVE')`,
            [work.id, item.materialId, item.quantity],
          );
      }
      await writeAudit(
        manager,
        actorId,
        'MAINTENANCE_REQUEST',
        id,
        'DECIDE',
        request,
        { versionId: request.versionId, ...input, status },
      );
      return this.request(id, manager);
    });
  }

  async acceptRisk(id: string, input: RiskAcceptanceDto, actorId: string) {
    if (new Date(input.until) <= new Date())
      throw new BadRequestException('Hạn chấp nhận rủi ro phải ở tương lai');
    return this.db.transaction(async (manager) => {
      await manager.query(
        'SELECT id FROM maintenance_requests WHERE id = $1 FOR UPDATE',
        [id],
      );
      const request = await this.request(id, manager);
      if (request.status !== 'PENDING_ACCEPTANCE' || !request.versionId)
        throw new ConflictException('Phiếu chưa chờ nghiệm thu');
      const existing = await manager.query(
        `SELECT id FROM approvals WHERE request_version_id = $1
         AND approval_level = 'RESIDUAL_RISK' AND outcome = 'APPROVED'`,
        [request.versionId],
      );
      if (existing.length)
        throw new ConflictException(
          'Phiên này đã có quyết định chấp nhận rủi ro tồn dư',
        );
      const [approval] = await manager.query(
        `INSERT INTO approvals(request_version_id,approver_id,approval_level,outcome,reason,risk_acceptance_until)
         VALUES ($1,$2,'RESIDUAL_RISK','APPROVED',$3,$4) RETURNING id::text AS id`,
        [request.versionId, actorId, input.reason.trim(), input.until],
      );
      await writeAudit(
        manager,
        actorId,
        'MAINTENANCE_REQUEST',
        id,
        'ACCEPT_RESIDUAL_RISK',
        null,
        { approvalId: approval.id, ...input },
      );
      return { id: approval.id, requestId: id, until: input.until };
    });
  }

  private workSql = `SELECT w.id::text AS id, r.id::text AS "requestId",
      r.code AS "requestCode", r.asset_id::text AS "assetId", a.code AS "assetCode",
      w.status, w.started_at AS "startedAt", w.ended_at AS "endedAt",
      w.work_description AS "workDescription", v.proposed_start AS "proposedStart",
      v.proposed_end AS "proposedEnd", w.actual_labour_cost_vnd::text AS "actualLabourCostVnd",
      w.actual_other_cost_vnd::text AS "actualOtherCostVnd",
      w.actual_downtime_hours::text AS "actualDowntimeHours"
    FROM work_orders w JOIN request_versions v ON v.id = w.approved_request_version_id
    JOIN maintenance_requests r ON r.id = v.request_id JOIN assets a ON a.id = r.asset_id`;

  async workOrders() {
    return this.db.query(`${this.workSql} ORDER BY w.id DESC LIMIT 500`);
  }
  async workOrder(
    id: string,
    manager: DataSource | EntityManager = this.db,
  ): Promise<WorkRow> {
    return this.one<WorkRow>(
      manager,
      `${this.workSql} WHERE w.id = $1`,
      [id],
      'Không tìm thấy công việc',
    );
  }

  async workOrderDetail(id: string) {
    const work = await this.workOrder(id);
    const reservations = await this.db.query(
      `SELECT mr.material_id::text AS "materialId", m.code, m.name, m.unit,
              mr.quantity::text AS quantity, mr.status,
              m.reference_price::text AS "referencePriceVnd"
       FROM material_reservations mr JOIN materials m ON m.id = mr.material_id
       WHERE mr.work_order_id = $1 ORDER BY m.code`,
      [id],
    );
    return { ...work, reservations };
  }

  async assign(id: string, input: AssignmentDto, actorId: string) {
    return this.db.transaction(async (manager) => {
      await manager.query(
        'SELECT id FROM work_orders WHERE id = $1 FOR UPDATE',
        [id],
      );
      const work = await this.workOrder(id, manager);
      if (work.status !== 'PLANNED')
        throw new ConflictException('Chỉ phân công công việc chưa bắt đầu');
      const technician = await manager.query(
        `SELECT u.id FROM users u JOIN user_roles ur ON ur.user_id = u.id
         JOIN roles r ON r.id = ur.role_id
         WHERE u.id = $1 AND u.active AND r.code = 'TECHNICIAN'`,
        [input.userId],
      );
      if (!technician.length)
        throw new BadRequestException(
          'Người được phân công phải là kỹ thuật viên đang hoạt động',
        );
      await manager.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [
        input.userId,
      ]);
      const overlappingAssignment = await manager.query(
        `SELECT 1 FROM assignments a
         JOIN work_orders w ON w.id = a.work_order_id
         JOIN request_versions v ON v.id = w.approved_request_version_id
         WHERE a.user_id = $1 AND w.id <> $2
           AND w.status NOT IN ('ACCEPTED', 'CANCELLED')
           AND tstzrange(v.proposed_start, v.proposed_end, '[)') &&
               tstzrange($3::timestamptz, $4::timestamptz, '[)')
         LIMIT 1`,
        [input.userId, id, work.proposedStart, work.proposedEnd],
      );
      if (overlappingAssignment.length)
        throw new ConflictException(
          'Kỹ thuật viên đã được phân công trong khoảng thời gian này',
        );
      const requirements = (await manager.query(
        `SELECT req.skill_id::text AS "skillId", req.quantity::text AS hours
         FROM work_orders w JOIN request_versions v ON v.id = w.approved_request_version_id
         JOIN option_requirements req ON req.option_id = v.selected_option_id
         WHERE w.id = $1 AND req.skill_id IS NOT NULL`,
        [id],
      )) as Array<{ skillId: string; hours: string }>;
      for (const item of requirements) {
        const qualified = await manager.query(
          `SELECT us.user_id FROM user_skills us JOIN technician_availability ta ON ta.user_id = us.user_id
           WHERE us.user_id = $1 AND us.skill_id = $2
             AND (us.valid_until IS NULL OR us.valid_until >= ($4::timestamptz AT TIME ZONE 'UTC')::date)
             AND ta.start_at <= $3::timestamptz AND ta.end_at >= $4::timestamptz
             AND ta.available_hours >= $5 LIMIT 1`,
          [
            input.userId,
            item.skillId,
            work.proposedStart,
            work.proposedEnd,
            item.hours,
          ],
        );
        if (!qualified.length)
          throw new ConflictException(
            'Kỹ thuật viên không đáp ứng kỹ năng hoặc giờ sẵn sàng của phương án',
          );
      }
      await manager.query(
        `INSERT INTO assignments(work_order_id, user_id, work_role, planned_hours)
         VALUES ($1,$2,$3,$4)
         ON CONFLICT (work_order_id,user_id) DO UPDATE
         SET work_role = EXCLUDED.work_role, planned_hours = EXCLUDED.planned_hours`,
        [id, input.userId, input.workRole.trim(), input.plannedHours],
      );
      await writeAudit(
        manager,
        actorId,
        'WORK_ORDER',
        id,
        'ASSIGN',
        null,
        input,
      );
      return this.workOrder(id, manager);
    });
  }

  private async checkWorker(
    manager: EntityManager,
    id: string,
    actorId: string,
    roles: RoleCode[],
  ) {
    if (roles.includes('MAINTENANCE_MANAGER')) return;
    const assignment = await manager.query(
      'SELECT user_id FROM assignments WHERE work_order_id = $1 AND user_id = $2',
      [id, actorId],
    );
    if (!assignment.length)
      throw new ConflictException(
        'Kỹ thuật viên chưa được phân công công việc này',
      );
  }

  async start(id: string, actorId: string, roles: RoleCode[]) {
    return this.db.transaction(async (manager) => {
      await manager.query(
        'SELECT id FROM work_orders WHERE id = $1 FOR UPDATE',
        [id],
      );
      const work = await this.workOrder(id, manager);
      if (work.status !== 'PLANNED')
        throw new ConflictException(
          'Công việc không ở trạng thái chờ thực hiện',
        );
      await this.checkWorker(manager, id, actorId, roles);
      await manager.query(
        `UPDATE work_orders SET status = 'IN_PROGRESS', started_at = now() WHERE id = $1`,
        [id],
      );
      await manager.query(
        `UPDATE maintenance_requests SET status = 'IN_PROGRESS', updated_at = now() WHERE id = $1`,
        [work.requestId],
      );
      await writeAudit(manager, actorId, 'WORK_ORDER', id, 'START', work, {
        status: 'IN_PROGRESS',
      });
      return this.workOrder(id, manager);
    });
  }

  async complete(
    id: string,
    input: CompleteWorkDto,
    actorId: string,
    roles: RoleCode[],
  ) {
    return this.db.transaction(async (manager) => {
      await manager.query(
        'SELECT id FROM work_orders WHERE id = $1 FOR UPDATE',
        [id],
      );
      const work = await this.workOrder(id, manager);
      if (!['IN_PROGRESS', 'REWORK_REQUIRED'].includes(work.status))
        throw new ConflictException(
          'Công việc chưa thực hiện hoặc đã hoàn tất',
        );
      await this.checkWorker(manager, id, actorId, roles);
      await manager.query(
        `UPDATE work_orders SET status = 'PENDING_ACCEPTANCE', ended_at = now(),
         work_description = $2, actual_labour_cost_vnd = $3,
         actual_other_cost_vnd = $4, actual_downtime_hours = $5 WHERE id = $1`,
        [
          id,
          input.description.trim(),
          input.actualLabourCostVnd,
          input.actualOtherCostVnd,
          input.actualDowntimeHours,
        ],
      );
      await manager.query(
        `UPDATE maintenance_requests SET status = 'PENDING_ACCEPTANCE', updated_at = now() WHERE id = $1`,
        [work.requestId],
      );
      await writeAudit(
        manager,
        actorId,
        'WORK_ORDER',
        id,
        'COMPLETE',
        work,
        input,
      );
      return this.workOrder(id, manager);
    });
  }

  async accept(id: string, input: AcceptanceDto, actorId: string) {
    if (!input.passed && input.materialsUsed?.length)
      throw new BadRequestException(
        'Chỉ ghi vật tư đã dùng khi nghiệm thu đạt',
      );
    if (
      new Set((input.materialsUsed ?? []).map((item) => item.materialId))
        .size !== (input.materialsUsed ?? []).length
    )
      throw new BadRequestException('Vật tư thực dùng bị lặp');
    return this.db.transaction(async (manager) => {
      await manager.query(
        'SELECT id FROM work_orders WHERE id = $1 FOR UPDATE',
        [id],
      );
      const work = await this.workOrder(id, manager);
      if (work.status !== 'PENDING_ACCEPTANCE')
        throw new ConflictException('Công việc chưa chờ nghiệm thu');
      if (input.passed && !input.postAssessmentId)
        throw new BadRequestException(
          'Nghiệm thu đạt cần đánh giá rủi ro sau bảo trì',
        );
      if (input.postAssessmentId) {
        const assessment = await this.one<{
          assetId: string;
          failureModeId: string;
          status: string;
          createdAt: Date;
          r: number;
          safetyOverride: boolean;
        }>(
          manager,
          `SELECT f.asset_id::text AS "assetId", ra.failure_mode_id::text AS "failureModeId",
                  ra.status, ra.created_at AS "createdAt",
                  ra.r, ra.safety_override AS "safetyOverride"
           FROM risk_assessments ra JOIN failure_modes f ON f.id = ra.failure_mode_id
           WHERE ra.id = $1`,
          [input.postAssessmentId],
          'Không tìm thấy đánh giá sau bảo trì',
        );
        if (
          assessment.assetId !== work.assetId ||
          assessment.status !== 'CONFIRMED' ||
          !work.endedAt ||
          new Date(assessment.createdAt) < new Date(work.endedAt)
        )
          throw new BadRequestException(
            'Cần đánh giá đã xác nhận cho cùng thiết bị sau khi hoàn tất công việc',
          );
        const [pre] = (await manager.query(
          `SELECT ra.failure_mode_id::text AS "failureModeId" FROM work_orders w
           JOIN request_versions v ON v.id = w.approved_request_version_id
           JOIN maintenance_options o ON o.id = v.selected_option_id
           JOIN risk_assessments ra ON ra.id = o.assessment_id WHERE w.id = $1`,
          [id],
        )) as Array<{ failureModeId: string }>;
        if (input.passed && assessment.failureModeId !== pre.failureModeId)
          throw new BadRequestException(
            'Đánh giá sau bảo trì phải cùng dạng hỏng với phương án',
          );
        if (input.passed && assessment.safetyOverride)
          throw new ConflictException(
            'Cờ an toàn vẫn còn; chưa thể nghiệm thu đạt và đóng phiếu',
          );
        if (input.passed && assessment.r > 9) {
          const [acceptance] = (await manager.query(
            `SELECT ap.risk_acceptance_until AS "until" FROM work_orders w
             JOIN approvals ap ON ap.request_version_id = w.approved_request_version_id
             WHERE w.id = $1 AND ap.outcome = 'APPROVED'
               AND ap.approval_level IN ('PLANT_MANAGER','RESIDUAL_RISK')
               AND ap.risk_acceptance_until > now()
             ORDER BY ap.risk_acceptance_until DESC LIMIT 1`,
            [id],
          )) as Array<{ until: Date | null }>;
          if (!acceptance?.until || new Date(acceptance.until) <= new Date())
            throw new ConflictException(
              'Rủi ro tồn dư còn cao; cần chấp nhận rủi ro còn hiệu lực từ quản lý nhà máy',
            );
        }
      }
      if (input.passed) {
        const reservations = (await manager.query(
          `SELECT mr.id, mr.material_id::text AS "materialId", mr.quantity::text AS quantity,
                  COALESCE(m.reference_price,0)::text AS price
           FROM material_reservations mr JOIN materials m ON m.id = mr.material_id
           WHERE mr.work_order_id = $1 AND mr.status = 'ACTIVE' ORDER BY mr.material_id`,
          [id],
        )) as Array<{
          id: string;
          materialId: string;
          quantity: string;
          price: string;
        }>;
        for (const item of reservations) {
          const used = input.materialsUsed?.find(
            (entry) => entry.materialId === item.materialId,
          );
          if (used && used.quantity > Number(item.quantity))
            throw new BadRequestException(
              'Số lượng vật tư thực dùng vượt lượng giữ chỗ',
            );
          await manager.query(
            'SELECT id FROM materials WHERE id = $1 FOR UPDATE',
            [item.materialId],
          );
          if (used) {
            await manager.query(
              `INSERT INTO stock_movements(material_id, quantity_delta, reason, reference_type, reference_id)
               VALUES ($1,$2,'WORK_ORDER_CONSUMPTION','WORK_ORDER',$3)`,
              [item.materialId, -used.quantity, id],
            );
            await manager.query(
              `INSERT INTO material_usage(work_order_id, material_id, quantity, actual_unit_price_vnd)
               VALUES ($1,$2,$3,$4)`,
              [id, item.materialId, used.quantity, used.unitPriceVnd],
            );
          }
          await manager.query(
            `UPDATE material_reservations SET status = $2 WHERE id = $1`,
            [item.id, used ? 'CONSUMED' : 'RELEASED'],
          );
        }
        const allowed = new Set(reservations.map((item) => item.materialId));
        if (
          (input.materialsUsed ?? []).some(
            (item) => !allowed.has(item.materialId),
          )
        )
          throw new BadRequestException(
            'Vật tư thực dùng không thuộc phiếu giữ chỗ',
          );
      }
      await manager.query(
        `INSERT INTO acceptances(work_order_id, outcome, evidence, accepted_by, post_assessment_id)
         VALUES ($1,$2,$3,$4,$5)`,
        [
          id,
          input.passed ? 'PASSED' : 'FAILED',
          input.evidence.trim(),
          actorId,
          input.postAssessmentId ?? null,
        ],
      );
      const workStatus = input.passed ? 'ACCEPTED' : 'REWORK_REQUIRED';
      const requestStatus = input.passed ? 'CLOSED' : 'IN_PROGRESS';
      await manager.query('UPDATE work_orders SET status = $2 WHERE id = $1', [
        id,
        workStatus,
      ]);
      await manager.query(
        'UPDATE maintenance_requests SET status = $2, updated_at = now() WHERE id = $1',
        [work.requestId, requestStatus],
      );
      await writeAudit(manager, actorId, 'WORK_ORDER', id, 'ACCEPT', work, {
        ...input,
        workStatus,
        requestStatus,
      });
      return this.workOrder(id, manager);
    });
  }

  async report(query: ReportQueryDto) {
    if (query.from && query.to && new Date(query.from) > new Date(query.to))
      throw new BadRequestException('Ngày bắt đầu phải trước ngày kết thúc');
    const [
      assets,
      risks,
      requests,
      works,
      costs,
      incidents,
      effectiveness,
      operating,
    ] =
      await Promise.all([
        this.db.query(
          `SELECT status, count(*)::int AS count FROM assets GROUP BY status`,
        ),
        this.db.query(
          `SELECT base_level AS level, count(*)::int AS count FROM risk_assessments
         WHERE status = 'CONFIRMED' AND ($1::timestamptz IS NULL OR created_at >= $1)
           AND ($2::timestamptz IS NULL OR created_at <= $2)
         GROUP BY base_level`,
          [query.from ?? null, query.to ?? null],
        ),
        this.db.query(
          `SELECT status, count(*)::int AS count FROM maintenance_requests
         WHERE ($1::timestamptz IS NULL OR created_at >= $1)
           AND ($2::timestamptz IS NULL OR created_at <= $2)
         GROUP BY status`,
          [query.from ?? null, query.to ?? null],
        ),
        this.db.query(
          `SELECT status, count(*)::int AS count FROM work_orders
         WHERE ($1::timestamptz IS NULL OR ended_at >= $1)
           AND ($2::timestamptz IS NULL OR ended_at <= $2)
         GROUP BY status`,
          [query.from ?? null, query.to ?? null],
        ),
        this.db.query(
          `SELECT COALESCE(SUM(actual_labour_cost_vnd + actual_other_cost_vnd
                       + COALESCE((SELECT SUM(mu.quantity * mu.actual_unit_price_vnd)
                                   FROM material_usage mu WHERE mu.work_order_id = work_orders.id),0)),0)::text AS "actualCostVnd",
                COALESCE(SUM(actual_downtime_hours),0)::text AS "downtimeHours",
                count(*) FILTER (WHERE status = 'ACCEPTED')::int AS "acceptedCount"
         FROM work_orders WHERE ($1::timestamptz IS NULL OR ended_at >= $1)
           AND ($2::timestamptz IS NULL OR ended_at <= $2)`,
          [query.from ?? null, query.to ?? null],
        ),
        this.db.query(
          `SELECT count(*)::int AS "incidentCount",
                count(*) FILTER (WHERE restored_at IS NOT NULL)::int AS "restoredCount",
                ROUND(AVG(EXTRACT(EPOCH FROM restored_at - started_at) / 3600)
                  FILTER (WHERE restored_at IS NOT NULL)::numeric, 2)::text AS "mttrHours"
         FROM incidents WHERE ($1::timestamptz IS NULL OR started_at >= $1)
           AND ($2::timestamptz IS NULL OR started_at <= $2)`,
          [query.from ?? null, query.to ?? null],
        ),
        this.db.query(
          `SELECT count(*)::int AS "pairedCount",
                count(*) FILTER (WHERE post.r < pre.r)::int AS "improvedCount",
                ROUND(AVG(pre.r - post.r)::numeric, 2)::text AS "averageRiskReduction"
         FROM acceptances ac JOIN work_orders w ON w.id = ac.work_order_id
         JOIN request_versions v ON v.id = w.approved_request_version_id
         JOIN maintenance_options o ON o.id = v.selected_option_id
         JOIN risk_assessments pre ON pre.id = o.assessment_id
         JOIN risk_assessments post ON post.id = ac.post_assessment_id
         WHERE ac.outcome = 'PASSED' AND post.failure_mode_id = pre.failure_mode_id
           AND ($1::timestamptz IS NULL OR ac.accepted_at >= $1)
           AND ($2::timestamptz IS NULL OR ac.accepted_at <= $2)`,
          [query.from ?? null, query.to ?? null],
        ),
        this.db.query(
          `SELECT COALESCE(SUM(operating_hours), 0)::numeric(14,2)::text AS "totalHours"
         FROM asset_operating_periods
         WHERE ($1::timestamptz IS NULL OR period_end >= $1::date)
           AND ($2::timestamptz IS NULL OR period_start <= $2::date)`,
          [query.from ?? null, query.to ?? null],
        ),
      ]);
    const totalOperatingHours = Number(operating[0]?.totalHours ?? 0);
    const incidentCount = Number(incidents[0]?.incidentCount ?? 0);
    let mtbfHours: string | null = null;
    let mtbfReason: string | null =
      'Chưa có lịch sử giờ vận hành theo kỳ để tính MTBF';
    if (totalOperatingHours > 0 && incidentCount > 0) {
      mtbfHours = (totalOperatingHours / incidentCount).toFixed(2);
      mtbfReason = null;
    } else if (totalOperatingHours > 0 && incidentCount === 0) {
      mtbfReason = 'Chưa có sự cố trong kỳ để tính MTBF (tránh chia cho 0)';
    }
    return {
      generatedAt: new Date().toISOString(),
      period: query,
      assets,
      risks,
      requests,
      works,
      totals: costs[0],
      incidents: incidents[0],
      effectiveness: {
        ...effectiveness[0],
        totalOperatingHours: operating[0]?.totalHours ?? '0',
        mtbfHours,
        mtbfReason,
      },
    };
  }

  async listOperatingPeriods(assetId?: string) {
    return this.db.query(
      `SELECT p.id::text AS id, p.asset_id::text AS "assetId",
              a.code AS "assetCode", a.name AS "assetName",
              p.period_start::text AS "periodStart",
              p.period_end::text AS "periodEnd",
              p.operating_hours::text AS "operatingHours",
              p.notes, p.created_at AS "createdAt"
       FROM asset_operating_periods p
       JOIN assets a ON a.id = p.asset_id
       WHERE ($1::bigint IS NULL OR p.asset_id = $1::bigint)
       ORDER BY p.period_end DESC, p.id DESC`,
      [assetId ?? null],
    );
  }

  async createOperatingPeriod(
    input: CreateOperatingPeriodDto,
    actorId: string,
  ) {
    if (input.periodEnd < input.periodStart) {
      throw new BadRequestException(
        'Ngày kết thúc kỳ phải lớn hơn hoặc bằng ngày bắt đầu',
      );
    }
    const rows = await this.db.query(
      `INSERT INTO asset_operating_periods
         (asset_id, period_start, period_end, operating_hours, notes, recorded_by)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (asset_id, period_start, period_end)
       DO UPDATE SET operating_hours = EXCLUDED.operating_hours,
                     notes = EXCLUDED.notes,
                     recorded_by = EXCLUDED.recorded_by
       RETURNING id::text AS id, asset_id::text AS "assetId",
                 period_start::text AS "periodStart",
                 period_end::text AS "periodEnd",
                 operating_hours::text AS "operatingHours",
                 notes, created_at AS "createdAt"`,
      [
        input.assetId,
        input.periodStart,
        input.periodEnd,
        input.operatingHours,
        input.notes ?? null,
        actorId,
      ],
    );
    return rows[0];
  }

  async deleteOperatingPeriod(id: string) {
    const rows = await this.db.query(
      `DELETE FROM asset_operating_periods WHERE id = $1 RETURNING id::text AS id`,
      [id],
    );
    if (!rows[0]) {
      throw new NotFoundException('Không tìm thấy kỳ giờ vận hành');
    }
    return { deleted: true, id: rows[0].id };
  }

  async excelReport(query: ReportQueryDto): Promise<Buffer> {
    const report = await this.report(query);
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'DSS Bảo trì thiết bị';
    const sheet = workbook.addWorksheet('Tổng hợp');
    sheet.columns = [{ width: 28 }, { width: 32 }, { width: 24 }];
    sheet.addRow(['BÁO CÁO BẢO TRÌ THEO RỦI RO']);
    sheet.addRow(['Lập lúc', report.generatedAt]);
    sheet.addRow([]);
    sheet.addRow(['Nhóm', 'Trạng thái / chỉ số', 'Giá trị']);
    for (const item of report.assets as Array<{
      status: string;
      count: number;
    }>)
      sheet.addRow(['Thiết bị', item.status, item.count]);
    for (const item of report.risks as Array<{ level: string; count: number }>)
      sheet.addRow(['Rủi ro', item.level, item.count]);
    for (const item of report.requests as Array<{
      status: string;
      count: number;
    }>)
      sheet.addRow(['Phiếu bảo trì', item.status, item.count]);
    for (const item of report.works as Array<{ status: string; count: number }>)
      sheet.addRow(['Công việc', item.status, item.count]);
    sheet.addRow(['Tổng', 'Chi phí thực tế VND', report.totals.actualCostVnd]);
    sheet.addRow(['Tổng', 'Giờ dừng máy', report.totals.downtimeHours]);
    sheet.addRow(['Sự cố', 'Số sự cố', report.incidents.incidentCount]);
    sheet.addRow([
      'Sự cố',
      'MTTR giờ',
      report.incidents.mttrHours ?? 'Thiếu dữ liệu',
    ]);
    sheet.addRow([
      'Hiệu quả',
      'Số cặp đánh giá trước/sau',
      report.effectiveness.pairedCount,
    ]);
    sheet.addRow([
      'Hiệu quả',
      'Mức giảm R trung bình',
      report.effectiveness.averageRiskReduction ?? 'Thiếu dữ liệu',
    ]);
    sheet.addRow([
      'Hiệu quả',
      'MTBF giờ',
      report.effectiveness.mtbfHours ?? report.effectiveness.mtbfReason,
    ]);
    sheet.getRow(1).font = { bold: true, size: 16 };
    sheet.getRow(4).font = { bold: true };
    sheet.getRow(4).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFE8EFFA' },
    };
    sheet.views = [{ state: 'frozen', ySplit: 4 }];
    const data = await workbook.xlsx.writeBuffer();
    return Buffer.from(data);
  }
}
