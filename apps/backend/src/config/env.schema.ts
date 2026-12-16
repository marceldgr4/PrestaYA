import { z } from 'zod';

const booleanFromEnv = z.union([z.boolean(), z.string()]).transform((value) => {
  if (typeof value === 'boolean') return value;
  return value.toLowerCase() === 'true';
});

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'staging', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  APP_TIMEZONE: z.string().min(1).default('America/Bogota'),
  CORS_ORIGINS: z.string().min(1).default('http://localhost:5173'),

  DATABASE_URL: z.string().url('DATABASE_URL debe ser una URL PostgreSQL válida'),
  DATABASE_URL_TEST: z.string().url().optional(),

  REDIS_HOST: z.string().min(1).default('localhost'),
  REDIS_PORT: z.coerce.number().int().min(1).max(65535).default(6379),
  REDIS_PASSWORD: z.string().min(1, 'REDIS_PASSWORD es obligatorio'),

  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET debe tener al menos 32 caracteres'),
  JWT_ACCESS_EXPIRES_IN: z.string().min(2).default('15m'),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET debe tener al menos 32 caracteres'),
  JWT_REFRESH_EXPIRES_IN: z.string().min(2).default('7d'),
  PII_ENCRYPTION_KEY: z.string().min(32, 'PII_ENCRYPTION_KEY es obligatoria'),
  PII_HASH_PEPPER: z.string().min(16, 'PII_HASH_PEPPER es obligatorio'),

  S3_ENDPOINT: z.string().url().optional(),
  S3_REGION: z.string().min(1).default('us-east-1'),
  S3_BUCKET_PRIVATE: z.string().min(1).default('prestaya-private-docs'),
  S3_ACCESS_KEY: z.string().min(1),
  S3_SECRET_KEY: z.string().min(1),
  S3_FORCE_PATH_STYLE: booleanFromEnv.default(true),
  S3_PRESIGNED_TTL_SECONDS: z.coerce.number().int().min(60).max(3600).default(600),

  SMTP_HOST: z.string().min(1).default('localhost'),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(1025),
  SMTP_FROM: z.string().email().default('no-reply@prestaya.local'),
});

export type EnvConfig = z.infer<typeof envSchema>;

export function validateEnv(rawEnv: Record<string, unknown>): EnvConfig {
  const parsed = envSchema.safeParse(rawEnv);

  if (!parsed.success) {
    const formattedErrors = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join(' | ');
    throw new Error(`Configuración de variables de entorno inválida: ${formattedErrors}`);
  }

  return parsed.data;
}
