import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { writeAudit } from '../../common/audit';
import { AssessmentQueryDto, CreateAssessmentDto, SourceDto } from './risk.dto';
import {
  calculateRisk,
  RuleConfig,
  SCORE_CODES,
  ScoreInput,
} from './risk.logic';

interface AssessmentRow {
  id: string;
  failureModeId: string;
  assetId: string;
  ruleSetId: string;
  ruleVersion: string;
  dataCutoffAt: Date;
  assessorId: string | null;
  status: string;
  previousId: string | null;
  l: number | null;
  c: number | null;
  r: number | null;
  baseLevel: string | null;
  finalPriority: string | null;
  safetyOverride: boolean;
  confidence: string | null;
  createdAt: Date;
}

export interface OverviewRow {
  assetId: string;
  assetCode: string;
  assetName: string;
  location: string;
  failureModeId: string;
  failureMode: string;
  assessmentId: string | null;
  r: number | null;
  l: number | null;
  c: number | null;
  baseLevel: string | null;
  finalPriority: string | null;
  safetyOverride: boolean | null;
  safetyScore: number | null;
  confidence: string | null;
  dataCutoffAt: Date | null;
  ruleVersion: string | null;
}

@Injectable()
export class AssessmentsService {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  private async get(
    id: string,
    manager: DataSource | EntityManager = this.db,
  ): Promise<AssessmentRow> {
    const rows = (await manager.query(
      `SELECT a.id::text AS id, a.failure_mode_id::text AS "failureModeId", f.asset_id::text AS "assetId",
              a.rule_set_id::text AS "ruleSetId", rs.version AS "ruleVersion", a.data_cutoff_at AS "dataCutoffAt",
              a.assessor_id::text AS "assessorId", a.status, a.previous_id::text AS "previousId",
              a.l, a.c, a.r, a.base_level AS "baseLevel", a.final_priority AS "finalPriority",
              a.safety_override AS "safetyOverride", a.confidence, a.created_at AS "createdAt"
       FROM risk_assessments a JOIN failure_modes f ON f.id = a.failure_mode_id
       JOIN rule_sets rs ON rs.id = a.rule_set_id WHERE a.id = $1`,
      [id],
    )) as AssessmentRow[];
    if (!rows[0]) throw new NotFoundException('Không tìm thấy phiên đánh giá');
    return rows[0];
  }

  async detail(id: string) {
    const assessment = await this.get(id);
    const [scores, sources, freshness] = await Promise.all([
      this.db.query(
        `SELECT c.code, c.name, s.score, s.evidence, s.confidence
        FROM assessment_scores s JOIN risk_criteria c ON c.id = s.criterion_id
        WHERE s.assessment_id = $1 ORDER BY CASE c.code WHEN 'L' THEN 1 WHEN 'C_SAFETY' THEN 2
        WHEN 'C_PRODUCTION' THEN 3 WHEN 'C_FINANCIAL' THEN 4 ELSE 5 END`,
        [id],
      ),
      this.db.query(
        `SELECT id::text AS id, source_type AS type, source_id::text AS "sourceId",
        source_note AS note, captured_at AS "capturedAt" FROM assessment_sources WHERE assessment_id = $1 ORDER BY id`,
        [id],
      ),
      this.freshnessForAssessment(assessment.id),
    ]);
    return { ...assessment, scores, sources, freshness };
  }

  async list(input: AssessmentQueryDto) {
    const params = [
      input.assetId ?? null,
      input.failureModeId ?? null,
      input.limit,
      input.offset,
    ];
    const where = `WHERE ($1::bigint IS NULL OR f.asset_id = $1) AND ($2::bigint IS NULL OR a.failure_mode_id = $2)`;
    const [items, count] = await Promise.all([
      this.db.query(
        `SELECT a.id::text AS id, a.failure_mode_id::text AS "failureModeId", f.asset_id::text AS "assetId",
        f.description AS "failureMode", ass.code AS "assetCode", a.status, a.l, a.c, a.r,
        a.base_level AS "baseLevel", a.final_priority AS "finalPriority", a.safety_override AS "safetyOverride",
        a.confidence, rs.version AS "ruleVersion", a.data_cutoff_at AS "dataCutoffAt", a.created_at AS "createdAt"
        FROM risk_assessments a JOIN failure_modes f ON f.id = a.failure_mode_id
        JOIN assets ass ON ass.id = f.asset_id JOIN rule_sets rs ON rs.id = a.rule_set_id
        ${where} ORDER BY a.created_at DESC, a.id DESC LIMIT $3 OFFSET $4`,
        params,
      ),
      this.db.query(
        `SELECT count(*)::int AS total FROM risk_assessments a JOIN failure_modes f ON f.id = a.failure_mode_id ${where}`,
        params.slice(0, 2),
      ),
    ]);
    return {
      items,
      total: count[0].total,
      limit: input.limit,
      offset: input.offset,
    };
  }

  private async getConfig(
    ruleSetId: string,
    cutoff: Date,
    manager: DataSource | EntityManager,
  ) {
    const [rule] = (await manager.query(
      `SELECT classification_config AS config FROM rule_sets
       WHERE id = $1 AND approved_at IS NOT NULL AND effective_from <= $2`,
      [ruleSetId, cutoff],
    )) as Array<{ config: RuleConfig }>;
    if (!rule)
      throw new ConflictException(
        'Bộ quy tắc chưa được duyệt hoặc chưa có hiệu lực tại thời điểm chốt',
      );
    return rule.config;
  }

  private async freshness(
    assetId: string,
    cutoff: Date,
    config: RuleConfig,
    manager: DataSource | EntityManager,
  ) {
    const requirements = config.requiredReadings ?? [];
    const result: Array<{
      parameter: string;
      maxAgeHours: number;
      readingId: string | null;
      latestAt: Date | null;
      status: 'FRESH' | 'MISSING' | 'STALE';
    }> = [];
    for (const requirement of requirements) {
      const [latest] = (await manager.query(
        `SELECT id::text AS id, measured_at AS "measuredAt" FROM readings
         WHERE asset_id = $1 AND parameter = $2 AND quality = 'VALID'
           AND measured_at <= $3 AND recorded_at <= $3
         ORDER BY measured_at DESC, id DESC LIMIT 1`,
        [assetId, requirement.parameter, cutoff],
      )) as Array<{ id: string; measuredAt: Date }>;
      const latestAt = latest?.measuredAt ?? null;
      const status = !latestAt
        ? 'MISSING'
        : cutoff.getTime() - new Date(latestAt).getTime() >
            requirement.maxAgeHours * 3_600_000
          ? 'STALE'
          : 'FRESH';
      result.push({
        parameter: requirement.parameter,
        maxAgeHours: requirement.maxAgeHours,
        readingId: latest?.id ?? null,
        latestAt,
        status,
      });
    }
    return result;
  }

  private async freshnessForAssessment(
    id: string,
    manager: DataSource | EntityManager = this.db,
  ) {
    const [event] = (await manager.query(
      `SELECT after_data->'freshness' AS freshness FROM audit_events
       WHERE entity_type = 'RISK_ASSESSMENT' AND entity_id = $1
         AND action IN ('CREATE', 'EMERGENCY_ESCALATE') ORDER BY id LIMIT 1`,
      [id],
    )) as Array<{ freshness: Array<{ status: string }> }>;
    return event?.freshness ?? [];
  }

  private async validateSource(
    source: SourceDto,
    assetId: string,
    failureModeId: string,
    cutoff: Date,
    manager: EntityManager,
  ) {
    if (source.type === 'MANUAL') {
      if (!source.note?.trim() || source.id)
        throw new BadRequestException(
          'Nguồn thủ công cần ghi chú và không có ID',
        );
      return {
        type: source.type,
        id: null,
        note: source.note.trim(),
        capturedAt: cutoff,
      };
    }
    if (!source.id || source.note)
      throw new BadRequestException(
        'Nguồn số đo/sự cố cần ID và không dùng ghi chú thay ID',
      );
    if (source.type === 'READING') {
      const [row] = (await manager.query(
        'SELECT measured_at AS time FROM readings WHERE id = $1 AND asset_id = $2 AND quality = $3 AND recorded_at <= $4',
        [source.id, assetId, 'VALID', cutoff],
      )) as Array<{ time: Date }>;
      if (!row || new Date(row.time) > cutoff)
        throw new BadRequestException(
          'Số đo nguồn không hợp lệ hoặc sau thời điểm chốt',
        );
      return {
        type: source.type,
        id: source.id,
        note: null,
        capturedAt: row.time,
      };
    }
    const [row] = (await manager.query(
      'SELECT started_at AS time FROM incidents WHERE id = $1 AND failure_mode_id = $2',
      [source.id, failureModeId],
    )) as Array<{ time: Date }>;
    if (!row || new Date(row.time) > cutoff)
      throw new BadRequestException(
        'Sự cố nguồn không hợp lệ hoặc sau thời điểm chốt',
      );
    return {
      type: source.type,
      id: source.id,
      note: null,
      capturedAt: row.time,
    };
  }

  async create(input: CreateAssessmentDto, actorId: string) {
    const cutoff = new Date(input.dataCutoffAt);
    if (cutoff.getTime() > Date.now() + 5 * 60_000)
      throw new BadRequestException('Thời điểm chốt không được ở tương lai');
    if (input.immediateDanger && !input.dangerReason?.trim())
      throw new BadRequestException('Nguy hiểm tức thời cần nêu lý do');
    if (
      new Set(input.scores.map((item) => item.code)).size !== 4 ||
      SCORE_CODES.some(
        (code) => !input.scores.some((item) => item.code === code),
      )
    )
      throw new BadRequestException('Cần đủ bốn tiêu chí, không được trùng');
    if (!input.sources.length)
      throw new BadRequestException('Cần ít nhất một nguồn bằng chứng');
    if (input.scores.some((item) => item.evidence.trim().length < 5))
      throw new BadRequestException(
        'Mỗi điểm cần giải trình ít nhất năm ký tự',
      );
    return this.db.transaction(async (manager) => {
      const [mode] = (await manager.query(
        'SELECT asset_id::text AS "assetId" FROM failure_modes WHERE id = $1 AND active FOR UPDATE',
        [input.failureModeId],
      )) as Array<{ assetId: string }>;
      if (!mode)
        throw new NotFoundException('Không tìm thấy dạng hỏng còn hiệu lực');
      const config = await this.getConfig(input.ruleSetId, cutoff, manager);
      const criteria = (await manager.query(
        'SELECT id::text AS id, code FROM risk_criteria WHERE rule_set_id = $1',
        [input.ruleSetId],
      )) as Array<{ id: string; code: string }>;
      if (
        criteria.length !== 4 ||
        SCORE_CODES.some((code) => !criteria.some((item) => item.code === code))
      )
        throw new ConflictException('Bộ quy tắc thiếu tiêu chí');
      const calculated = calculateRisk(
        input.scores as ScoreInput[],
        config.bands,
        input.immediateDanger,
      );
      const freshness = await this.freshness(
        mode.assetId,
        cutoff,
        config,
        manager,
      );
      const sources = [];
      for (const source of input.sources)
        sources.push(
          await this.validateSource(
            source,
            mode.assetId,
            input.failureModeId,
            cutoff,
            manager,
          ),
        );
      for (const item of freshness) {
        if (
          item.readingId &&
          !sources.some(
            (source) =>
              source.type === 'READING' && source.id === item.readingId,
          )
        )
          sources.push({
            type: 'READING',
            id: item.readingId,
            note: null,
            capturedAt: item.latestAt!,
          });
      }
      if (input.immediateDanger)
        sources.push({
          type: 'MANUAL',
          id: null,
          note: `Nguy hiểm tức thời: ${input.dangerReason!.trim()}`,
          capturedAt: cutoff,
        });
      const status = calculated.safetyOverride
        ? 'EMERGENCY_ESCALATED'
        : freshness.some((item) => item.status !== 'FRESH')
          ? 'WAITING_DATA'
          : 'DRAFT';
      const [created] = (await manager.query(
        `INSERT INTO risk_assessments(failure_mode_id, rule_set_id, data_cutoff_at, safety_override, confidence, status)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id::text AS id`,
        [
          input.failureModeId,
          input.ruleSetId,
          cutoff,
          calculated.safetyOverride,
          calculated.confidence,
          status,
        ],
      )) as Array<{ id: string }>;
      for (const score of input.scores) {
        const criterion = criteria.find((item) => item.code === score.code)!;
        await manager.query(
          'INSERT INTO assessment_scores(assessment_id, criterion_id, score, evidence, confidence) VALUES ($1, $2, $3, $4, $5)',
          [
            created.id,
            criterion.id,
            score.score,
            score.evidence.trim(),
            score.confidence,
          ],
        );
      }
      for (const source of sources)
        await manager.query(
          'INSERT INTO assessment_sources(assessment_id, source_type, source_id, source_note, captured_at) VALUES ($1, $2, $3, $4, $5)',
          [created.id, source.type, source.id, source.note, source.capturedAt],
        );
      if (calculated.safetyOverride) {
        const open = await manager.query(
          `SELECT al.id FROM alerts al JOIN risk_assessments ra ON ra.id = al.assessment_id
           WHERE ra.failure_mode_id = $1 AND al.severity = 'URGENT' AND al.status <> 'CLOSED' LIMIT 1`,
          [input.failureModeId],
        );
        if (!open.length)
          await manager.query(
            `INSERT INTO alerts(asset_id, assessment_id, severity, message)
             VALUES ($1, $2, 'URGENT', $3)`,
            [
              mode.assetId,
              created.id,
              `Dạng hỏng ${input.failureModeId}: ưu tiên an toàn ngay. Thực hiện quy trình an toàn và thông báo người phụ trách.`,
            ],
          );
      }
      await writeAudit(
        manager,
        actorId,
        'RISK_ASSESSMENT',
        created.id,
        status === 'EMERGENCY_ESCALATED' ? 'EMERGENCY_ESCALATE' : 'CREATE',
        null,
        { status, cutoff, ruleSetId: input.ruleSetId, calculated, freshness },
      );
      return {
        id: created.id,
        status,
        calculated,
        freshness,
        message: calculated.safetyOverride
          ? 'Ưu tiên an toàn ngay: thực hiện quy trình an toàn của đơn vị và thông báo người phụ trách.'
          : undefined,
      };
    });
  }

  async confirm(id: string, actorId: string) {
    return this.db.transaction(async (manager) => {
      const initial = await this.get(id, manager);
      await manager.query(
        'SELECT id FROM failure_modes WHERE id = $1 FOR UPDATE',
        [initial.failureModeId],
      );
      await manager.query(
        'SELECT id FROM risk_assessments WHERE id = $1 FOR UPDATE',
        [id],
      );
      const assessment = await this.get(id, manager);
      if (
        !['DRAFT', 'WAITING_DATA', 'EMERGENCY_ESCALATED'].includes(
          assessment.status,
        )
      )
        throw new ConflictException('Phiên đánh giá không thể xác nhận');
      const config = await this.getConfig(
        assessment.ruleSetId,
        new Date(assessment.dataCutoffAt),
        manager,
      );
      const freshness = await this.freshnessForAssessment(id, manager);
      if (
        freshness.length !== config.requiredReadings.length ||
        freshness.some((item) => item.status !== 'FRESH')
      )
        throw new ConflictException(
          'Dữ liệu thiếu hoặc quá hạn tại thời điểm chốt; tạo phiên mới sau khi bổ sung dữ liệu',
        );
      const scores = (await manager.query(
        `SELECT c.code, s.score, s.evidence, s.confidence FROM assessment_scores s
        JOIN risk_criteria c ON c.id = s.criterion_id WHERE s.assessment_id = $1`,
        [id],
      )) as ScoreInput[];
      const sources = await manager.query(
        'SELECT id FROM assessment_sources WHERE assessment_id = $1',
        [id],
      );
      if (scores.length !== 4 || !sources.length)
        throw new ConflictException(
          'Đánh giá thiếu điểm hoặc nguồn bằng chứng',
        );
      const calculated = calculateRisk(
        scores,
        config.bands,
        assessment.safetyOverride,
      );
      const [previous] = (await manager.query(
        `SELECT id::text AS id, data_cutoff_at AS "dataCutoffAt" FROM risk_assessments WHERE failure_mode_id = $1 AND status = 'CONFIRMED'
         ORDER BY created_at DESC, id DESC LIMIT 1`,
        [assessment.failureModeId],
      )) as Array<{ id: string; dataCutoffAt: Date }>;
      if (
        previous &&
        new Date(previous.dataCutoffAt) >= new Date(assessment.dataCutoffAt)
      )
        throw new ConflictException(
          'Đã có đánh giá xác nhận với thời điểm chốt mới hơn; cần tạo phiên tiếp theo',
        );
      if (previous)
        await manager.query(
          "UPDATE risk_assessments SET status = 'SUPERSEDED' WHERE id = $1",
          [previous.id],
        );
      await manager.query(
        `UPDATE risk_assessments SET assessor_id = $1, l = $2, c = $3, r = $4,
         base_level = $5, final_priority = $6, safety_override = $7, confidence = $8,
         status = 'CONFIRMED', previous_id = $9 WHERE id = $10`,
        [
          actorId,
          calculated.l,
          calculated.c,
          calculated.r,
          calculated.baseLevel,
          calculated.finalPriority,
          calculated.safetyOverride,
          calculated.confidence,
          previous?.id ?? null,
          id,
        ],
      );
      await writeAudit(
        manager,
        actorId,
        'RISK_ASSESSMENT',
        id,
        'CONFIRM',
        { status: assessment.status },
        { ...calculated, previousId: previous?.id ?? null },
      );
      return {
        id,
        status: 'CONFIRMED',
        ...calculated,
        previousId: previous?.id ?? null,
      };
    });
  }

  async overview() {
    const rows = (await this.db.query(`
      SELECT a.id::text AS "assetId", a.code AS "assetCode", a.name AS "assetName", a.location,
             f.id::text AS "failureModeId", f.description AS "failureMode",
             ra.id::text AS "assessmentId", ra.r, ra.l, ra.c, ra.base_level AS "baseLevel",
             ra.final_priority AS "finalPriority", ra.safety_override AS "safetyOverride",
             cs.score AS "safetyScore",
             ra.confidence, ra.data_cutoff_at AS "dataCutoffAt", rs.version AS "ruleVersion"
      FROM assets a JOIN failure_modes f ON f.asset_id = a.id AND f.active
      LEFT JOIN LATERAL (SELECT * FROM risk_assessments x WHERE x.failure_mode_id = f.id
        AND x.status = 'CONFIRMED' ORDER BY x.created_at DESC, x.id DESC LIMIT 1) ra ON true
      LEFT JOIN LATERAL (SELECT s.score FROM assessment_scores s JOIN risk_criteria c ON c.id = s.criterion_id
        WHERE s.assessment_id = ra.id AND c.code = 'C_SAFETY') cs ON true
      LEFT JOIN rule_sets rs ON rs.id = ra.rule_set_id WHERE a.status <> 'RETIRED'
      ORDER BY a.code, f.id`)) as OverviewRow[];
    const grouped = new Map<
      string,
      {
        assetId: string;
        assetCode: string;
        assetName: string;
        location: string;
        incomplete: boolean;
        modes: OverviewRow[];
      }
    >();
    for (const row of rows) {
      let asset = grouped.get(row.assetId);
      if (!asset) {
        asset = {
          assetId: row.assetId,
          assetCode: row.assetCode,
          assetName: row.assetName,
          location: row.location,
          incomplete: false,
          modes: [],
        };
        grouped.set(row.assetId, asset);
      }
      asset.modes.push(row);
      if (!row.assessmentId) asset.incomplete = true;
    }
    const items = [...grouped.values()]
      .map((asset) => {
        const ranked = asset.modes
          .filter((mode) => mode.assessmentId)
          .sort(
            (a, b) =>
              Number(b.safetyOverride) - Number(a.safetyOverride) ||
              (b.r ?? 0) - (a.r ?? 0) ||
              (b.safetyScore ?? 0) - (a.safetyScore ?? 0),
          );
        return { ...asset, governing: ranked[0] ?? null };
      })
      .sort(
        (a, b) =>
          Number(b.governing?.safetyOverride) -
            Number(a.governing?.safetyOverride) ||
          (b.governing?.r ?? -1) - (a.governing?.r ?? -1) ||
          a.assetCode.localeCompare(b.assetCode),
      );
    return {
      items,
      totalAssets: items.length,
      incompleteAssets: items.filter((item) => item.incomplete).length,
    };
  }
}
