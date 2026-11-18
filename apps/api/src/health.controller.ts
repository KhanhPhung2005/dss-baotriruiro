import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

@Controller('health')
export class HealthController {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  @Get()
  async check() {
    try {
      const [result] = await this.dataSource.query(
        "SELECT to_regclass('public.assets') AS assets",
      );
      if (!result?.assets) throw new Error('Schema is missing');
      return {
        status: 'ok',
        database: 'connected',
        schema: 'ready',
        checkedAt: new Date().toISOString(),
      };
    } catch {
      throw new ServiceUnavailableException('Database is unavailable');
    }
  }
}
