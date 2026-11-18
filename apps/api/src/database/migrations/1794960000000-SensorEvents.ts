import { MigrationInterface, QueryRunner } from 'typeorm';

export class SensorEvents1794960000000 implements MigrationInterface {
  name = 'SensorEvents1794960000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE sensor_events (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        event_id varchar(80) NOT NULL UNIQUE,
        asset_id bigint NOT NULL REFERENCES assets(id),
        reading_id bigint NOT NULL UNIQUE REFERENCES readings(id),
        calibration_reference varchar(150),
        received_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX ix_sensor_events_asset_time ON sensor_events(asset_id, received_at DESC);
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE sensor_events');
  }
}
