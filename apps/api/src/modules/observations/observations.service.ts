import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { writeAudit } from '../../common/audit';
import { CreateReadingDto, ReadingQueryDto } from './observations.dto';

@Injectable()
export class ObservationsService {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  async list(input: ReadingQueryDto) {
    const asset = await this.db.query('SELECT id FROM assets WHERE id = $1', [
      input.assetId,
    ]);
    if (!asset.length) throw new NotFoundException('Không tìm thấy thiết bị');
    if (input.from && input.to && input.from > input.to)
      throw new BadRequestException('Khoảng thời gian không hợp lệ');
    const conditions = [
      `asset_id = $1`,
      `($2::text IS NULL OR parameter = $2)`,
      `($3::timestamptz IS NULL OR measured_at >= $3)`,
      `($4::timestamptz IS NULL OR measured_at <= $4)`,
    ];
    const params = [
      input.assetId,
      input.parameter ?? null,
      input.from ?? null,
      input.to ?? null,
      input.limit,
      input.offset,
    ];
    const where = conditions.join(' AND ');
    const [items, totals] = await Promise.all([
      this.db.query(
        `SELECT id::text AS id, asset_id::text AS "assetId", parameter, value::text AS value,
                unit, measured_at AS "measuredAt", source, quality, confirmed_by::text AS "confirmedBy"
         FROM readings WHERE ${where} ORDER BY measured_at DESC, id DESC LIMIT $5 OFFSET $6`,
        params,
      ),
      this.db.query(
        `SELECT count(*)::int AS total FROM readings WHERE ${where}`,
        params.slice(0, 4),
      ),
    ]);
    return {
      items,
      total: totals[0].total,
      limit: input.limit,
      offset: input.offset,
    };
  }

  async create(input: CreateReadingDto, actorId: string) {
    if (new Date(input.measuredAt).getTime() > Date.now() + 5 * 60 * 1000)
      throw new BadRequestException('Thời điểm đo không được ở tương lai');
    return this.db.transaction(async (manager) => {
      const asset = await manager.query(
        'SELECT id FROM assets WHERE id = $1 AND status <> $2',
        [input.assetId, 'RETIRED'],
      );
      if (!asset.length)
        throw new NotFoundException('Không tìm thấy thiết bị đang quản lý');
      const [reading] = await manager.query(
        `INSERT INTO readings(asset_id, parameter, value, unit, measured_at, source, quality, confirmed_by)
         VALUES ($1, $2, $3, $4, $5, 'MANUAL', $6, $7)
         RETURNING id::text AS id, asset_id::text AS "assetId", parameter, value::text AS value,
                   unit, measured_at AS "measuredAt", source, quality, confirmed_by::text AS "confirmedBy"`,
        [
          input.assetId,
          input.parameter,
          input.value,
          input.unit.trim(),
          input.measuredAt,
          input.quality ?? 'VALID',
          actorId,
        ],
      );
      await writeAudit(
        manager,
        actorId,
        'READING',
        reading.id,
        'CREATE',
        null,
        reading,
      );
      return reading;
    });
  }
}
