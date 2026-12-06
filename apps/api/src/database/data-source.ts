import 'dotenv/config';
import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { readEnvironment } from '../config/env';
import { InitialSchema1763424000000 } from './migrations/1763424000000-InitialSchema';
import { SensorEvents1794960000000 } from './migrations/1794960000000-SensorEvents';
import { SensorAnomalies1794960001000 } from './migrations/1794960001000-SensorAnomalies';
import { AssetOperatingPeriods1794960002000 } from './migrations/1794960002000-AssetOperatingPeriods';

const env = readEnvironment();

export const AppDataSource = new DataSource({
  type: 'postgres',
  url: env.DATABASE_URL,
  synchronize: false,
  logging: env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
  migrations: [
    InitialSchema1763424000000,
    SensorEvents1794960000000,
    SensorAnomalies1794960001000,
    AssetOperatingPeriods1794960002000,
  ],
  migrationsTableName: 'schema_migrations',
  migrationsRun: false,
});
