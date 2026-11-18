import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { writeAudit } from '../../common/audit';

@Injectable()
export class AlertsService {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  async list() {
    return this.db
      .query(`SELECT al.id::text AS id, al.asset_id::text AS "assetId", a.code AS "assetCode",
      al.assessment_id::text AS "assessmentId", al.severity, al.status, al.message,
      al.detected_at AS "detectedAt", al.acknowledged_at AS "acknowledgedAt"
      FROM alerts al JOIN assets a ON a.id = al.asset_id
      WHERE al.severity = 'URGENT' AND al.status <> 'CLOSED'
      ORDER BY al.detected_at DESC, al.id DESC LIMIT 100`);
  }

  async acknowledge(id: string, actorId: string) {
    return this.db.transaction(async (manager) => {
      const [alert] = (await manager.query(
        `SELECT id::text AS id, status FROM alerts WHERE id = $1 FOR UPDATE`,
        [id],
      )) as Array<{ id: string; status: string }>;
      if (!alert) throw new NotFoundException('Không tìm thấy cảnh báo');
      if (alert.status !== 'NEW')
        throw new ConflictException('Cảnh báo đã được tiếp nhận hoặc xử lý');
      await manager.query(
        `UPDATE alerts SET status = 'ACKNOWLEDGED', assigned_to = $1,
        acknowledged_at = now() WHERE id = $2`,
        [actorId, id],
      );
      await writeAudit(
        manager,
        actorId,
        'ALERT',
        id,
        'ACKNOWLEDGE',
        { status: alert.status },
        { status: 'ACKNOWLEDGED' },
      );
      return { id, status: 'ACKNOWLEDGED' };
    });
  }

  async close(id: string, evidence: string, actorId: string) {
    return this.db.transaction(async (manager) => {
      const [alert] = (await manager.query(
        `SELECT al.id::text AS id, al.asset_id::text AS "assetId", al.status,
                al.detected_at AS "detectedAt",
                COALESCE(ra.failure_mode_id, st.failure_mode_id)::text AS "failureModeId"
         FROM alerts al LEFT JOIN risk_assessments ra ON ra.id = al.assessment_id
         LEFT JOIN sensor_anomalies sa ON sa.alert_id = al.id
         LEFT JOIN sensor_thresholds st ON st.id = sa.threshold_id
         WHERE al.id = $1 FOR UPDATE OF al`,
        [id],
      )) as Array<{
        id: string;
        assetId: string;
        status: string;
        detectedAt: Date;
        failureModeId: string | null;
      }>;
      if (!alert) throw new NotFoundException('Không tìm thấy cảnh báo');
      if (alert.status !== 'ACKNOWLEDGED' && alert.status !== 'IN_PROGRESS')
        throw new ConflictException(
          'Cảnh báo cần được tiếp nhận trước khi đóng',
        );
      const [resolution] = (await manager.query(
        `SELECT ac.id::text AS id FROM acceptances ac
         JOIN work_orders w ON w.id = ac.work_order_id
         JOIN request_versions v ON v.id = w.approved_request_version_id
         JOIN maintenance_requests mr ON mr.id = v.request_id
         JOIN risk_assessments ra ON ra.id = ac.post_assessment_id
         WHERE mr.asset_id = $1 AND ac.outcome = 'PASSED'
           AND ac.accepted_at >= $2 AND ra.safety_override = false
           AND ra.failure_mode_id = $3
           AND ra.status = 'CONFIRMED'
         ORDER BY ac.accepted_at DESC LIMIT 1`,
        [alert.assetId, alert.detectedAt, alert.failureModeId],
      )) as Array<{ id: string }>;
      if (!resolution)
        throw new ConflictException(
          'Cần công việc đã nghiệm thu và đánh giá lại không còn cờ an toàn',
        );
      await manager.query(
        `UPDATE alerts SET status = 'CLOSED', closed_at = now() WHERE id = $1`,
        [id],
      );
      await writeAudit(
        manager,
        actorId,
        'ALERT',
        id,
        'CLOSE',
        { status: alert.status },
        {
          status: 'CLOSED',
          acceptanceId: resolution.id,
          evidence: evidence.trim(),
        },
      );
      return { id, status: 'CLOSED' };
    });
  }
}
