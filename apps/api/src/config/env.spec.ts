import { allowedWebOrigins, readEnvironment } from './env';

describe('readEnvironment', () => {
  it('parses a valid local configuration', () => {
    const config = readEnvironment({
      DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
    });
    expect(config.API_PORT).toBe(3000);
    expect(config.NODE_ENV).toBe('development');
  });

  it('rejects a non-PostgreSQL connection', () => {
    expect(() =>
      readEnvironment({ DATABASE_URL: 'mysql://localhost/db' }),
    ).toThrow('DATABASE_URL');
  });

  it('allows both loopback names only during local development', () => {
    const local = readEnvironment({
      DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
      WEB_ORIGIN: 'http://127.0.0.1:5173',
      NODE_ENV: 'development',
    });
    expect(allowedWebOrigins(local)).toEqual([
      'http://127.0.0.1:5173',
      'http://localhost:5173',
      'http://127.0.0.1:5174',
      'http://localhost:5174',
    ]);
    expect(allowedWebOrigins({ ...local, NODE_ENV: 'production' })).toEqual([
      'http://127.0.0.1:5173',
    ]);
  });
});
