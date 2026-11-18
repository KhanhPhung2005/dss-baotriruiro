import { z } from 'zod';

const environmentSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  API_HOST: z.string().min(1).default('127.0.0.1'),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  WEB_ORIGIN: z.url().default('http://127.0.0.1:5173'),
  DATABASE_URL: z
    .url()
    .refine(
      (value) =>
        value.startsWith('postgresql://') || value.startsWith('postgres://'),
      {
        message: 'DATABASE_URL must use PostgreSQL',
      },
    ),
  JWT_SECRET: z.string().min(32).optional(),
  SENSOR_INGEST_KEY: z.string().min(32).optional(),
});

export type Environment = z.infer<typeof environmentSchema>;

export function readEnvironment(
  input: NodeJS.ProcessEnv = process.env,
): Environment {
  const result = environmentSchema.safeParse(input);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment: ${details}`);
  }
  return result.data;
}

export function allowedWebOrigins(
  env: Environment = readEnvironment(),
): string[] {
  const origins = [env.WEB_ORIGIN];
  if (env.NODE_ENV !== 'development') return origins;
  const url = new URL(env.WEB_ORIGIN);
  if (url.hostname === '127.0.0.1' || url.hostname === 'localhost') {
    const alternatePort = Number(url.port) + 1;
    url.hostname = url.hostname === '127.0.0.1' ? 'localhost' : '127.0.0.1';
    origins.push(url.origin);
    if (
      Number.isInteger(alternatePort) &&
      alternatePort > 1024 &&
      alternatePort <= 65535
    ) {
      url.hostname = url.hostname === '127.0.0.1' ? 'localhost' : '127.0.0.1';
      url.port = String(alternatePort);
      origins.push(url.origin);
      url.hostname = url.hostname === '127.0.0.1' ? 'localhost' : '127.0.0.1';
      origins.push(url.origin);
    }
  }
  return origins;
}
