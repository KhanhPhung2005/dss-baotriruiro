import { DataSource, EntityManager } from 'typeorm';

export async function writeAudit(
  manager: DataSource | EntityManager,
  actorId: string,
  entityType: string,
  entityId: string,
  action: string,
  beforeData: unknown,
  afterData: unknown,
): Promise<void> {
  await manager.query(
    `INSERT INTO audit_events(actor_id, entity_type, entity_id, action, before_data, after_data)
     VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb)`,
    [
      actorId,
      entityType,
      entityId,
      action,
      beforeData === null ? null : JSON.stringify(beforeData),
      afterData === null ? null : JSON.stringify(afterData),
    ],
  );
}
