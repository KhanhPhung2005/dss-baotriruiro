import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule, TypeOrmModuleOptions } from '@nestjs/typeorm';
import { readEnvironment } from './config/env';
import { HealthController } from './health.controller';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { AssetsModule } from './modules/assets/assets.module';
import { ObservationsModule } from './modules/observations/observations.module';
import { IncidentsModule } from './modules/incidents/incidents.module';
import { ImportsModule } from './modules/imports/imports.module';
import { RiskModule } from './modules/risk/risk.module';
import { MaintenanceModule } from './modules/maintenance/maintenance.module';
import { SensorsModule } from './modules/sensors/sensors.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: readEnvironment }),
    TypeOrmModule.forRootAsync({
      useFactory: (): TypeOrmModuleOptions => ({
        type: 'postgres',
        url: readEnvironment().DATABASE_URL,
        autoLoadEntities: true,
        synchronize: false,
        retryAttempts: 3,
        retryDelay: 2000,
      }),
    }),
    AuthModule,
    UsersModule,
    AssetsModule,
    ObservationsModule,
    IncidentsModule,
    ImportsModule,
    RiskModule,
    MaintenanceModule,
    SensorsModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
