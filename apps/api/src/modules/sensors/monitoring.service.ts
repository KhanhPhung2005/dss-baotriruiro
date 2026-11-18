import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { writeAudit } from '../../common/audit';
import { ThresholdDto } from './monitoring.dto';

@Injectable()
export class MonitoringService {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  async thresholds() {
    return this.db.query(
      `SELECT t.id::text AS id, t.asset_id::text AS "assetId", a.code AS "assetCode",
              t.failure_mode_id::text AS "failureModeId", f.description AS "failureMode",
              t.parameter, t.unit, t.min_value::text AS "minValue",
              t.max_value::text AS "maxValue", t.severity, t.active
       FROM sensor_thresholds t JOIN assets a ON a.id = t.asset_id
       JOIN failure_modes f ON f.id = t.failure_mode_id ORDER BY t.active DESC, a.code, t.parameter`,
    );
  }

  async addThreshold(input: ThresholdDto, actorId: string) {
    if (input.minValue === undefined && input.maxValue === undefined)
      throw new BadRequestException('Cần ít nhất một giới hạn đo');
    if (
      input.minValue !== undefined &&
      input.maxValue !== undefined &&
      input.minValue >= input.maxValue
    )
      throw new BadRequestException('Giới hạn dưới phải nhỏ hơn giới hạn trên');
    return this.db.transaction(async (manager) => {
      await manager.query('SELECT id FROM assets WHERE id = $1 FOR UPDATE', [
        input.assetId,
      ]);
      const [mode] = await manager.query(
        `SELECT id FROM failure_modes WHERE id = $1 AND asset_id = $2 AND active`,
        [input.failureModeId, input.assetId],
      );
      if (!mode)
        throw new NotFoundException(
          'Dạng hỏng không thuộc thiết bị hoặc đã ngừng dùng',
        );
      const existing = await manager.query(
        `SELECT id FROM sensor_thresholds WHERE asset_id = $1 AND parameter = $2 AND active`,
        [input.assetId, input.parameter],
      );
      if (existing.length)
        throw new ConflictException(
          'Thiết bị đã có ngưỡng đang dùng cho thông số này',
        );
      const [row] = await manager.query(
        `INSERT INTO sensor_thresholds(asset_id,failure_mode_id,parameter,unit,min_value,max_value,severity,created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id::text AS id`,
        [
          input.assetId,
          input.failureModeId,
          input.parameter,
          input.unit.trim(),
          input.minValue ?? null,
          input.maxValue ?? null,
          input.severity,
          actorId,
        ],
      );
      await writeAudit(
        manager,
        actorId,
        'SENSOR_THRESHOLD',
        row.id,
        'CREATE',
        null,
        input,
      );
      return { id: row.id, ...input, active: true };
    });
  }

  async deactivate(id: string, actorId: string) {
    return this.db.transaction(async (manager) => {
      const [row] = await manager.query(
        'SELECT id, active FROM sensor_thresholds WHERE id = $1 FOR UPDATE',
        [id],
      );
      if (!row) throw new NotFoundException('Không tìm thấy ngưỡng đo');
      if (!row.active) throw new ConflictException('Ngưỡng đã ngừng dùng');
      await manager.query(
        'UPDATE sensor_thresholds SET active = false WHERE id = $1',
        [id],
      );
      await writeAudit(
        manager,
        actorId,
        'SENSOR_THRESHOLD',
        id,
        'DEACTIVATE',
        row,
        { active: false },
      );
      return { id, active: false };
    });
  }

  async anomalies() {
    return this.db.query(
      `SELECT sa.id::text AS id, sa.status, sa.reading_id::text AS "readingId",
              a.code AS "assetCode", a.id::text AS "assetId", t.parameter,
              rd.value::text AS value, rd.unit, rd.measured_at AS "measuredAt",
              t.min_value::text AS "minValue", t.max_value::text AS "maxValue",
              t.severity, sa.incident_id::text AS "incidentId", sa.created_at AS "createdAt"
       FROM sensor_anomalies sa JOIN sensor_thresholds t ON t.id = sa.threshold_id
       JOIN readings rd ON rd.id = sa.reading_id JOIN assets a ON a.id = t.asset_id
       ORDER BY CASE WHEN sa.status = 'NEW' THEN 0 ELSE 1 END,
                sa.created_at DESC LIMIT 500`,
    );
  }

  async review(
    id: string,
    outcome: 'CONFIRMED' | 'DISMISSED',
    reason: string,
    actorId: string,
  ) {
    return this.db.transaction(async (manager) => {
      const [anomaly] = (await manager.query(
        `SELECT sa.id::text AS id, sa.status, sa.alert_id::text AS "alertId",
                t.failure_mode_id::text AS "failureModeId", rd.measured_at AS "measuredAt"
         FROM sensor_anomalies sa JOIN sensor_thresholds t ON t.id = sa.threshold_id
         JOIN readings rd ON rd.id = sa.reading_id WHERE sa.id = $1 FOR UPDATE OF sa`,
        [id],
      )) as Array<{
        id: string;
        status: string;
        alertId: string | null;
        failureModeId: string;
        measuredAt: Date;
      }>;
      if (!anomaly) throw new NotFoundException('Không tìm thấy bất thường');
      if (anomaly.status !== 'NEW')
        throw new ConflictException('Bất thường đã được xử lý');
      let incidentId: string | null = null;
      if (outcome === 'CONFIRMED') {
        const [incident] = await manager.query(
          `INSERT INTO incidents(failure_mode_id,started_at,description,reported_by)
           VALUES ($1,$2,$3,$4) RETURNING id::text AS id`,
          [
            anomaly.failureModeId,
            anomaly.measuredAt,
            `[SENSOR] ${reason.trim()}`,
            actorId,
          ],
        );
        incidentId = incident.id;
        await writeAudit(
          manager,
          actorId,
          'INCIDENT',
          incident.id,
          'CONFIRM_SENSOR_ANOMALY',
          null,
          { anomalyId: id, reason },
        );
      } else if (anomaly.alertId) {
        await manager.query(
          `UPDATE alerts SET status = 'CLOSED', closed_at = now() WHERE id = $1`,
          [anomaly.alertId],
        );
        await writeAudit(
          manager,
          actorId,
          'ALERT',
          anomaly.alertId,
          'DISMISS_SENSOR_ANOMALY',
          null,
          { anomalyId: id, reason },
        );
      }
      await manager.query(
        `UPDATE sensor_anomalies SET status = $2, incident_id = $3,
         reviewed_by = $4, reviewed_at = now() WHERE id = $1`,
        [id, outcome, incidentId, actorId],
      );
      await writeAudit(
        manager,
        actorId,
        'SENSOR_ANOMALY',
        id,
        'REVIEW',
        { status: 'NEW' },
        { status: outcome, incidentId, reason: reason.trim() },
      );
      return { id, status: outcome, incidentId };
    });
  }
}
