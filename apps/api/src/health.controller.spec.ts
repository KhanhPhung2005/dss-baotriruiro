import { ServiceUnavailableException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { HealthController } from './health.controller';

describe('HealthController', () => {
  it('reports a live database connection', async () => {
    const dataSource = {
      query: jest.fn().mockResolvedValue([{ assets: 'assets' }]),
    } as unknown as DataSource;
    const result = await new HealthController(dataSource).check();
    expect(result.status).toBe('ok');
    expect(result.database).toBe('connected');
    expect(result.schema).toBe('ready');
  });

  it('returns an unavailable error when the database fails', async () => {
    const dataSource = {
      query: jest.fn().mockRejectedValue(new Error('connection lost')),
    } as unknown as DataSource;
    await expect(
      new HealthController(dataSource).check(),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('rejects a database without the initial migration', async () => {
    const dataSource = {
      query: jest.fn().mockResolvedValue([{ assets: null }]),
    } as unknown as DataSource;
    await expect(
      new HealthController(dataSource).check(),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
