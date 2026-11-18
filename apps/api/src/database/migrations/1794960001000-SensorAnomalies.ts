import { MigrationInterface, QueryRunner } from 'typeorm';

export class SensorAnomalies1794960001000 implements MigrationInterface {
  name = 'SensorAnomalies1794960001000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE sensor_thresholds (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        asset_id bigint NOT NULL REFERENCES assets(id),
        failure_mode_id bigint NOT NULL REFERENCES failure_modes(id),
        parameter varchar(40) NOT NULL,
        unit varchar(20) NOT NULL,
        min_value numeric(18,6),
        max_value numeric(18,6),
        severity varchar(20) NOT NULL CHECK (severity IN ('HIGH','URGENT')),
        active boolean NOT NULL DEFAULT true,
        created_by bigint NOT NULL REFERENCES users(id),
        created_at timestamptz NOT NULL DEFAULT now(),
        CHECK (min_value IS NOT NULL OR max_value IS NOT NULL),
        CHECK (min_value IS NULL OR max_value IS NULL OR min_value < max_value)
      );
      CREATE INDEX ix_sensor_thresholds_asset_parameter ON sensor_thresholds(asset_id, parameter) WHERE active;
      CREATE TABLE sensor_anomalies (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        threshold_id bigint NOT NULL REFERENCES sensor_thresholds(id),
        reading_id bigint NOT NULL REFERENCES readings(id),
        status varchar(20) NOT NULL DEFAULT 'NEW' CHECK (status IN ('NEW','CONFIRMED','DISMISSED')),
        incident_id bigint REFERENCES incidents(id),
        alert_id bigint REFERENCES alerts(id),
        reviewed_by bigint REFERENCES users(id),
        reviewed_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (threshold_id, reading_id)
      );
      CREATE INDEX ix_sensor_anomalies_status_time ON sensor_anomalies(status, created_at DESC);
      CREATE UNIQUE INDEX ux_sensor_thresholds_active_parameter
        ON sensor_thresholds(asset_id, parameter) WHERE active;
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE sensor_anomalies, sensor_thresholds');
  }
}
