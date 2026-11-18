import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { writeAudit } from '../../common/audit';
import {
  ApproveRuleSetDto,
  CreateRuleSetDto,
  UpdateCriterionDto,
  UpdateRuleSetDto,
} from './risk.dto';
import {
  DEFAULT_BANDS,
  ReadingRequirement,
  RuleConfig,
  SCORE_CODES,
  validateBands,
} from './risk.logic';

interface RuleRow {
  id: string;
  version: string;
  horizonDays: number;
  classificationConfig: RuleConfig;
  effectiveFrom: Date | null;
  approvedBy: string | null;
  approvedAt: Date | null;
  createdAt: Date;
}

@Injectable()
export class RuleSetsService {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  private async get(
    id: string,
    manager: DataSource | EntityManager = this.db,
  ): Promise<RuleRow> {
    const rows = (await manager.query(
      `SELECT id::text AS id, version, horizon_days AS "horizonDays", classification_config AS "classificationConfig",
              effective_from AS "effectiveFrom", approved_by::text AS "approvedBy", approved_at AS "approvedAt", created_at AS "createdAt"
       FROM rule_sets WHERE id = $1`,
      [id],
    )) as RuleRow[];
    if (!rows[0]) throw new NotFoundException('Không tìm thấy bộ quy tắc');
    return rows[0];
  }

  async list() {
    return this.db.query(
      `SELECT id::text AS id, version, horizon_days AS "horizonDays", classification_config AS "classificationConfig",
              effective_from AS "effectiveFrom", approved_by::text AS "approvedBy", approved_at AS "approvedAt", created_at AS "createdAt"
       FROM rule_sets ORDER BY created_at DESC, id DESC`,
    );
  }

  async detail(id: string) {
    const rule = await this.get(id);
    const criteria = await this.db.query(
      `SELECT id::text AS id, code, name, criterion_group AS "criterionGroup", scale_definition AS "scaleDefinition"
       FROM risk_criteria WHERE rule_set_id = $1 ORDER BY CASE code WHEN 'L' THEN 1 WHEN 'C_SAFETY' THEN 2
       WHEN 'C_PRODUCTION' THEN 3 WHEN 'C_FINANCIAL' THEN 4 ELSE 5 END`,
      [id],
    );
    return { ...rule, criteria };
  }

  private validateRequirements(items: ReadingRequirement[]) {
    if (new Set(items.map((item) => item.parameter)).size !== items.length)
      throw new BadRequestException('Thông số đo bắt buộc bị trùng');
  }

  async create(input: CreateRuleSetDto, actorId: string) {
    this.validateRequirements(input.requiredReadings);
    try {
      return await this.db.transaction(async (manager) => {
        const source = await this.get(input.sourceRuleSetId, manager);
        const criteria = (await manager.query(
          'SELECT code, name, criterion_group, scale_definition FROM risk_criteria WHERE rule_set_id = $1',
          [source.id],
        )) as Array<{
          code: string;
          name: string;
          criterion_group: string;
          scale_definition: string[];
        }>;
        if (
          criteria.length !== 4 ||
          SCORE_CODES.some(
            (code) => !criteria.some((item) => item.code === code),
          )
        )
          throw new ConflictException(
            'Bộ quy tắc nguồn chưa có đủ bốn tiêu chí',
          );
        const config: RuleConfig = {
          versionPurpose: 'PROPOSED',
          horizonDays: 30,
          bands: DEFAULT_BANDS,
          safetyOverride: 'safety_consequence_5_or_immediate_danger',
          requiredReadings: input.requiredReadings,
        };
        const [created] = (await manager.query(
          `INSERT INTO rule_sets(version, horizon_days, classification_config)
           VALUES ($1, 30, $2::jsonb) RETURNING id::text AS id`,
          [input.version, JSON.stringify(config)],
        )) as Array<{ id: string }>;
        for (const criterion of criteria)
          await manager.query(
            `INSERT INTO risk_criteria(rule_set_id, code, name, criterion_group, scale_definition)
             VALUES ($1, $2, $3, $4, $5::jsonb)`,
            [
              created.id,
              criterion.code,
              criterion.name,
              criterion.criterion_group,
              JSON.stringify(criterion.scale_definition),
            ],
          );
        await writeAudit(
          manager,
          actorId,
          'RULE_SET',
          created.id,
          'CREATE',
          null,
          { version: input.version, sourceId: source.id, config },
        );
        return {
          id: created.id,
          version: input.version,
          classificationConfig: config,
        };
      });
    } catch (error) {
      if ((error as { code?: string }).code === '23505')
        throw new ConflictException('Phiên bản quy tắc đã tồn tại');
      throw error;
    }
  }

  async update(id: string, input: UpdateRuleSetDto, actorId: string) {
    this.validateRequirements(input.requiredReadings);
    return this.db.transaction(async (manager) => {
      await manager.query('SELECT id FROM rule_sets WHERE id = $1 FOR UPDATE', [
        id,
      ]);
      const before = await this.get(id, manager);
      if (before.approvedAt)
        throw new ConflictException('Bộ quy tắc đã duyệt là bất biến');
      const config = {
        ...before.classificationConfig,
        requiredReadings: input.requiredReadings,
      };
      await manager.query(
        'UPDATE rule_sets SET classification_config = $1::jsonb WHERE id = $2',
        [JSON.stringify(config), id],
      );
      await writeAudit(
        manager,
        actorId,
        'RULE_SET',
        id,
        'UPDATE',
        before.classificationConfig,
        config,
      );
      return { ...before, classificationConfig: config };
    });
  }

  async updateCriterion(
    id: string,
    criterionId: string,
    input: UpdateCriterionDto,
    actorId: string,
  ) {
    return this.db.transaction(async (manager) => {
      await manager.query('SELECT id FROM rule_sets WHERE id = $1 FOR UPDATE', [
        id,
      ]);
      const rule = await this.get(id, manager);
      if (rule.approvedAt)
        throw new ConflictException('Bộ quy tắc đã duyệt là bất biến');
      const [before] = (await manager.query(
        'SELECT scale_definition AS scale FROM risk_criteria WHERE id = $1 AND rule_set_id = $2',
        [criterionId, id],
      )) as Array<{ scale: string[] }>;
      if (!before) throw new NotFoundException('Không tìm thấy tiêu chí');
      await manager.query(
        'UPDATE risk_criteria SET scale_definition = $1::jsonb WHERE id = $2',
        [JSON.stringify(input.scaleDefinition), criterionId],
      );
      await writeAudit(
        manager,
        actorId,
        'RISK_CRITERION',
        criterionId,
        'UPDATE',
        before.scale,
        input.scaleDefinition,
      );
      return { id: criterionId, scaleDefinition: input.scaleDefinition };
    });
  }

  async approve(id: string, input: ApproveRuleSetDto, actorId: string) {
    return this.db.transaction(async (manager) => {
      await manager.query('SELECT id FROM rule_sets WHERE id = $1 FOR UPDATE', [
        id,
      ]);
      const rule = await this.get(id, manager);
      if (rule.approvedAt)
        throw new ConflictException('Bộ quy tắc đã được duyệt');
      const config = rule.classificationConfig;
      if (
        config.versionPurpose !== 'PROPOSED' ||
        !validateBands(config.bands) ||
        !config.requiredReadings?.length
      )
        throw new BadRequestException('Bộ quy tắc chưa đủ điều kiện phê duyệt');
      const criteria = (await manager.query(
        'SELECT code, scale_definition AS scale FROM risk_criteria WHERE rule_set_id = $1',
        [id],
      )) as Array<{ code: string; scale: string[] }>;
      if (
        criteria.length !== 4 ||
        SCORE_CODES.some(
          (code) =>
            !criteria.some(
              (item) =>
                item.code === code &&
                Array.isArray(item.scale) &&
                item.scale.length === 5,
            ),
        )
      )
        throw new BadRequestException(
          'Cần bốn tiêu chí, mỗi tiêu chí có năm mức',
        );
      if (new Date(input.effectiveFrom).getTime() < Date.now() - 5 * 60_000)
        throw new BadRequestException('Ngày hiệu lực không được ở quá khứ');
      await manager.query(
        'UPDATE rule_sets SET approved_by = $1, approved_at = now(), effective_from = $2 WHERE id = $3',
        [actorId, input.effectiveFrom, id],
      );
      await writeAudit(manager, actorId, 'RULE_SET', id, 'APPROVE', null, {
        effectiveFrom: input.effectiveFrom,
      });
      return {
        ...rule,
        approvedBy: actorId,
        approvedAt: new Date(),
        effectiveFrom: new Date(input.effectiveFrom),
      };
    });
  }
}
