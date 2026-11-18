import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { writeAudit } from '../../common/audit';
import {
  AssetQueryDto,
  CreateAssetDto,
  CreateFailureModeDto,
  UpdateAssetDto,
  UpdateFailureModeDto,
} from './assets.dto';

export interface AssetRow {
  id: string;
  code: string;
  name: string;
  location: string;
  operatingSince: string | null;
  operatingHours: string;
  status: string;
  ownerId: string | null;
}

@Injectable()
export class AssetsService {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  async list(query: AssetQueryDto) {
    const search = query.q?.trim() || null;
    const params = [search, query.status ?? null, query.limit, query.offset];
    const where = `WHERE ($1::text IS NULL OR a.code ILIKE '%' || $1 || '%' OR a.name ILIKE '%' || $1 || '%' OR a.location ILIKE '%' || $1 || '%')
                   AND ($2::text IS NULL OR a.status = $2)`;
    const [rows, countRows] = await Promise.all([
      this.db.query(
        `SELECT a.id::text AS id, a.code, a.name, a.location, a.operating_since AS "operatingSince",
                a.operating_hours::text AS "operatingHours", a.status, a.owner_id::text AS "ownerId",
                COUNT(f.id)::int AS "failureModeCount"
         FROM assets a LEFT JOIN failure_modes f ON f.asset_id = a.id AND f.active
         ${where} GROUP BY a.id ORDER BY a.code LIMIT $3 OFFSET $4`,
        params,
      ),
      this.db.query(
        `SELECT COUNT(*)::int AS total FROM assets a ${where}`,
        params.slice(0, 2),
      ),
    ]);
    return {
      items: rows,
      total: countRows[0].total,
      limit: query.limit,
      offset: query.offset,
    };
  }

  private async getAsset(
    id: string,
    manager: DataSource | EntityManager = this.db,
  ): Promise<AssetRow> {
    const rows = (await manager.query(
      `SELECT id::text AS id, code, name, location, operating_since AS "operatingSince",
              operating_hours::text AS "operatingHours", status, owner_id::text AS "ownerId"
       FROM assets WHERE id = $1`,
      [id],
    )) as AssetRow[];
    if (!rows[0]) throw new NotFoundException('Không tìm thấy thiết bị');
    return rows[0];
  }

  async detail(id: string) {
    const asset = await this.getAsset(id);
    const failureModes = await this.db.query(
      `SELECT id::text AS id, description, cause, consequence, active
       FROM failure_modes WHERE asset_id = $1 ORDER BY active DESC, id DESC`,
      [id],
    );
    return { ...asset, failureModes };
  }

  async create(input: CreateAssetDto, actorId: string): Promise<AssetRow> {
    try {
      return await this.db.transaction(async (manager) => {
        const [row] = (await manager.query(
          `INSERT INTO assets(code, name, location, operating_since, operating_hours, status, owner_id)
           VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id::text AS id`,
          [
            input.code.trim().toUpperCase(),
            input.name.trim(),
            input.location.trim(),
            input.operatingSince ?? null,
            input.operatingHours ?? 0,
            input.status ?? 'ACTIVE',
            input.ownerId ?? null,
          ],
        )) as Array<{ id: string }>;
        const asset = await this.getAsset(row.id, manager);
        await writeAudit(
          manager,
          actorId,
          'ASSET',
          row.id,
          'CREATE',
          null,
          asset,
        );
        return asset;
      });
    } catch (error) {
      if ((error as { code?: string }).code === '23505')
        throw new ConflictException('Mã thiết bị đã tồn tại');
      throw error;
    }
  }

  async update(
    id: string,
    input: UpdateAssetDto,
    actorId: string,
  ): Promise<AssetRow> {
    return this.db.transaction(async (manager) => {
      await manager.query('SELECT id FROM assets WHERE id = $1 FOR UPDATE', [
        id,
      ]);
      const before = await this.getAsset(id, manager);
      const values: unknown[] = [];
      const changes: string[] = [];
      const fields: Record<string, unknown> = {
        name: input.name?.trim(),
        location: input.location?.trim(),
        operating_since: input.operatingSince,
        operating_hours: input.operatingHours,
        status: input.status,
        owner_id: input.ownerId,
      };
      for (const [column, value] of Object.entries(fields)) {
        if (value !== undefined) {
          values.push(value);
          changes.push(`${column} = $${values.length}`);
        }
      }
      if (changes.length) {
        values.push(id);
        await manager.query(
          `UPDATE assets SET ${changes.join(', ')} WHERE id = $${values.length}`,
          values,
        );
      }
      const updated = await this.getAsset(id, manager);
      await writeAudit(
        manager,
        actorId,
        'ASSET',
        id,
        'UPDATE',
        before,
        updated,
      );
      return updated;
    });
  }

  private async failureMode(
    assetId: string,
    modeId: string,
    manager: DataSource | EntityManager = this.db,
  ) {
    const rows = await manager.query(
      'SELECT id::text AS id, asset_id::text AS "assetId", description, cause, consequence, active FROM failure_modes WHERE id = $1 AND asset_id = $2',
      [modeId, assetId],
    );
    if (!rows[0])
      throw new NotFoundException('Không tìm thấy dạng hỏng của thiết bị');
    return rows[0];
  }

  async createFailureMode(
    assetId: string,
    input: CreateFailureModeDto,
    actorId: string,
  ) {
    return this.db.transaction(async (manager) => {
      await this.getAsset(assetId, manager);
      const [row] = await manager.query(
        `INSERT INTO failure_modes(asset_id, description, cause, consequence)
         VALUES ($1, $2, $3, $4) RETURNING id::text AS id`,
        [
          assetId,
          input.description.trim(),
          input.cause?.trim() ?? null,
          input.consequence?.trim() ?? null,
        ],
      );
      const mode = await this.failureMode(assetId, row.id, manager);
      await writeAudit(
        manager,
        actorId,
        'FAILURE_MODE',
        row.id,
        'CREATE',
        null,
        mode,
      );
      return mode;
    });
  }

  async updateFailureMode(
    assetId: string,
    modeId: string,
    input: UpdateFailureModeDto,
    actorId: string,
  ) {
    return this.db.transaction(async (manager) => {
      await manager.query(
        'SELECT id FROM failure_modes WHERE id = $1 AND asset_id = $2 FOR UPDATE',
        [modeId, assetId],
      );
      const before = await this.failureMode(assetId, modeId, manager);
      const fields: Record<string, unknown> = {
        description: input.description?.trim(),
        cause: input.cause?.trim(),
        consequence: input.consequence?.trim(),
        active: input.active,
      };
      const values: unknown[] = [];
      const changes: string[] = [];
      for (const [column, value] of Object.entries(fields)) {
        if (value !== undefined) {
          values.push(value);
          changes.push(`${column} = $${values.length}`);
        }
      }
      if (changes.length) {
        values.push(modeId, assetId);
        await manager.query(
          `UPDATE failure_modes SET ${changes.join(', ')} WHERE id = $${values.length - 1} AND asset_id = $${values.length}`,
          values,
        );
      }
      const updated = await this.failureMode(assetId, modeId, manager);
      await writeAudit(
        manager,
        actorId,
        'FAILURE_MODE',
        modeId,
        'UPDATE',
        before,
        updated,
      );
      return updated;
    });
  }
}
