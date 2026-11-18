import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { timingSafeEqual } from 'crypto';
import { DataSource } from 'typeorm';
import { readEnvironment } from '../../config/env';
import { SensorReadingDto } from './sensors.dto';

@Injectable()
export class SensorsService {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  async ingest(key: string | undefined, input: SensorReadingDto) {
    const configured = readEnvironment().SENSOR_INGEST_KEY;
    if (!configured)
      throw new ServiceUnavailableException('Cổng cảm biến chưa được cấu hình');
    const expected = Buffer.from(configured);
    const received = Buffer.from(key ?? '');
    if (
      expected.length !== received.length ||
      !timingSafeEqual(expected, received)
    )
      throw new UnauthorizedException('Khóa cổng cảm biến không hợp lệ');
    if (new Date(input.measuredAt).getTime() > Date.now() + 5 * 60_000)
      throw new BadRequestException('Thời điểm đo ở tương lai');
    if (input.quality === 'VALID' && !input.calibrationReference?.trim())
      throw new BadRequestException('Số đo hợp lệ cần mã hiệu chuẩn nguồn đo');
    return this.db.transaction(async (manager) => {
      await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
        input.eventId,
      ]);
      const [existing] = (await manager.query(
        `SELECT se.reading_id::text AS "readingId", a.code AS "assetCode",
                rd.parameter, rd.value::text AS value, rd.unit,
                rd.measured_at AS "measuredAt", rd.quality
         FROM sensor_events se JOIN readings rd ON rd.id = se.reading_id
         JOIN assets a ON a.id = se.asset_id WHERE se.event_id = $1`,
        [input.eventId],
      )) as Array<{
        readingId: string;
        assetCode: string;
        parameter: string;
        value: string;
        unit: string;
        measuredAt: Date;
        quality: string;
      }>;
      if (existing) {
        if (
          existing.assetCode !== input.assetCode.toUpperCase() ||
          existing.parameter !== input.parameter ||
          Number(existing.value) !== input.value ||
          existing.unit !== input.unit.trim() ||
          existing.quality !== input.quality ||
          new Date(existing.measuredAt).getTime() !==
            new Date(input.measuredAt).getTime()
        )
          throw new ConflictException(
            'eventId đã tồn tại với nội dung số đo khác',
          );
        return { readingId: existing.readingId, duplicate: true };
      }
      const [asset] = (await manager.query(
        `SELECT id::text AS id FROM assets WHERE code = $1 AND status <> 'RETIRED'`,
        [input.assetCode.toUpperCase()],
      )) as Array<{ id: string }>;
      if (!asset)
        throw new NotFoundException('Không tìm thấy thiết bị đang quản lý');
      const [reading] = await manager.query(
        `INSERT INTO readings(asset_id, parameter, value, unit, measured_at, source, quality)
         VALUES ($1,$2,$3,$4,$5,'SENSOR',$6) RETURNING id::text AS id`,
        [
          asset.id,
          input.parameter,
          input.value,
          input.unit.trim(),
          input.measuredAt,
          input.quality,
        ],
      );
      await manager.query(
        `INSERT INTO sensor_events(event_id, asset_id, reading_id, calibration_reference)
         VALUES ($1,$2,$3,$4)`,
        [
          input.eventId,
          asset.id,
          reading.id,
          input.calibrationReference?.trim() ?? null,
        ],
      );
      const thresholds = (await manager.query(
        `SELECT id::text AS id, severity, min_value::text AS "minValue",
                max_value::text AS "maxValue"
         FROM sensor_thresholds WHERE active AND asset_id = $1 AND parameter = $2 AND unit = $3
           AND (($4::numeric < min_value) OR ($4::numeric > max_value))`,
        [asset.id, input.parameter, input.unit.trim(), input.value],
      )) as Array<{
        id: string;
        severity: 'HIGH' | 'URGENT';
        minValue: string | null;
        maxValue: string | null;
      }>;
      for (const threshold of thresholds) {
        const [anomaly] = await manager.query(
          `INSERT INTO sensor_anomalies(threshold_id,reading_id)
           VALUES ($1,$2) RETURNING id::text AS id`,
          [threshold.id, reading.id],
        );
        if (threshold.severity === 'URGENT' && input.quality === 'VALID') {
          const [alert] = await manager.query(
            `INSERT INTO alerts(asset_id,severity,status,message)
             VALUES ($1,'URGENT','NEW',$2) RETURNING id::text AS id`,
            [
              asset.id,
              `[SENSOR] ${input.parameter}=${input.value} ${input.unit}; ngoài ngưỡng được cấu hình. Cần xác minh ngay.`,
            ],
          );
          await manager.query(
            'UPDATE sensor_anomalies SET alert_id = $2 WHERE id = $1',
            [anomaly.id, alert.id],
          );
        }
      }
      await manager.query(
        `INSERT INTO audit_events(actor_id, entity_type, entity_id, action, after_data)
         VALUES (NULL,'READING',$1,'SENSOR_INGEST',$2::jsonb)`,
        [
          reading.id,
          JSON.stringify({
            eventId: input.eventId,
            assetCode: input.assetCode,
            parameter: input.parameter,
            quality: input.quality,
          }),
        ],
      );
      return {
        readingId: reading.id,
        duplicate: false,
        anomalyCount: thresholds.length,
      };
    });
  }
}
