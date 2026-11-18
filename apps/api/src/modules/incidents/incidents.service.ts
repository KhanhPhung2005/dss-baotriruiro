import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { writeAudit } from '../../common/audit';
import {
  CreateIncidentDto,
  IncidentQueryDto,
  UpdateIncidentDto,
} from './incidents.dto';

@Injectable()
export class IncidentsService {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  private async get(id: string, manager: DataSource | EntityManager = this.db) {
    const rows = await manager.query(
      `SELECT i.id::text AS id, i.failure_mode_id::text AS "failureModeId", f.asset_id::text AS "assetId",
              i.started_at AS "startedAt", i.restored_at AS "restoredAt",
              i.confirmed_loss_vnd::text AS "confirmedLossVnd", i.description,
              i.reported_by::text AS "reportedBy"
       FROM incidents i JOIN failure_modes f ON f.id = i.failure_mode_id WHERE i.id = $1`,
      [id],
    );
    if (!rows[0]) throw new NotFoundException('Không tìm thấy sự cố');
    return rows[0];
  }

  async list(input: IncidentQueryDto) {
    const asset = await this.db.query('SELECT id FROM assets WHERE id = $1', [
      input.assetId,
    ]);
    if (!asset.length) throw new NotFoundException('Không tìm thấy thiết bị');
    const [items, totals] = await Promise.all([
      this.db.query(
        `SELECT i.id::text AS id, i.failure_mode_id::text AS "failureModeId", f.description AS "failureMode",
                i.started_at AS "startedAt", i.restored_at AS "restoredAt",
                i.confirmed_loss_vnd::text AS "confirmedLossVnd", i.description,
                i.reported_by::text AS "reportedBy"
         FROM incidents i JOIN failure_modes f ON f.id = i.failure_mode_id
         WHERE f.asset_id = $1 ORDER BY i.started_at DESC, i.id DESC LIMIT $2 OFFSET $3`,
        [input.assetId, input.limit, input.offset],
      ),
      this.db.query(
        'SELECT count(*)::int AS total FROM incidents i JOIN failure_modes f ON f.id = i.failure_mode_id WHERE f.asset_id = $1',
        [input.assetId],
      ),
    ]);
    return {
      items,
      total: totals[0].total,
      limit: input.limit,
      offset: input.offset,
    };
  }

  async create(input: CreateIncidentDto, actorId: string) {
    if (new Date(input.startedAt).getTime() > Date.now() + 5 * 60 * 1000)
      throw new BadRequestException('Thời điểm bắt đầu không được ở tương lai');
    if (
      input.restoredAt &&
      new Date(input.restoredAt) < new Date(input.startedAt)
    )
      throw new BadRequestException(
        'Thời điểm khôi phục phải sau thời điểm bắt đầu',
      );
    return this.db.transaction(async (manager) => {
      const mode = await manager.query(
        'SELECT id FROM failure_modes WHERE id = $1 AND active',
        [input.failureModeId],
      );
      if (!mode.length)
        throw new NotFoundException('Không tìm thấy dạng hỏng còn hiệu lực');
      const [row] = await manager.query(
        `INSERT INTO incidents(failure_mode_id, started_at, restored_at, confirmed_loss_vnd, description, reported_by)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id::text AS id`,
        [
          input.failureModeId,
          input.startedAt,
          input.restoredAt ?? null,
          input.confirmedLossVnd ?? null,
          input.description.trim(),
          actorId,
        ],
      );
      const incident = await this.get(row.id, manager);
      await writeAudit(
        manager,
        actorId,
        'INCIDENT',
        row.id,
        'CREATE',
        null,
        incident,
      );
      return incident;
    });
  }

  async update(id: string, input: UpdateIncidentDto, actorId: string) {
    return this.db.transaction(async (manager) => {
      await manager.query('SELECT id FROM incidents WHERE id = $1 FOR UPDATE', [
        id,
      ]);
      const before = await this.get(id, manager);
      if (
        input.restoredAt &&
        new Date(input.restoredAt) < new Date(before.startedAt as string)
      )
        throw new BadRequestException(
          'Thời điểm khôi phục phải sau thời điểm bắt đầu',
        );
      const fields: Record<string, unknown> = {
        restored_at: input.restoredAt,
        confirmed_loss_vnd: input.confirmedLossVnd,
        description: input.description?.trim(),
      };
      const changes: string[] = [];
      const values: unknown[] = [];
      for (const [column, value] of Object.entries(fields)) {
        if (value !== undefined) {
          values.push(value);
          changes.push(`${column} = $${values.length}`);
        }
      }
      if (changes.length) {
        values.push(id);
        await manager.query(
          `UPDATE incidents SET ${changes.join(', ')} WHERE id = $${values.length}`,
          values,
        );
      }
      const updated = await this.get(id, manager);
      await writeAudit(
        manager,
        actorId,
        'INCIDENT',
        id,
        'UPDATE',
        before,
        updated,
      );
      return updated;
    });
  }
}
