import { MigrationInterface, QueryRunner } from 'typeorm';

export class AssetOperatingPeriods1794960002000 implements MigrationInterface {
  name = 'AssetOperatingPeriods1794960002000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE asset_operating_periods (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        asset_id bigint NOT NULL REFERENCES assets(id),
        period_start date NOT NULL,
        period_end date NOT NULL,
        operating_hours numeric(12,2) NOT NULL CHECK (operating_hours >= 0),
        notes text,
        recorded_by bigint REFERENCES users(id),
        created_at timestamptz NOT NULL DEFAULT now(),
        CHECK (period_end >= period_start),
        UNIQUE (asset_id, period_start, period_end)
      );
      CREATE INDEX ix_operating_periods_asset_dates
        ON asset_operating_periods(asset_id, period_start DESC, period_end DESC);
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE asset_operating_periods');
  }
}
