import { z } from 'zod';

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    LOG_LEVEL: z.enum(['verbose', 'debug', 'log', 'warn', 'error', 'fatal']).default('log'),
    /** Comma-separated list of allowed browser origins. Empty = same-origin only (no CORS). */
    CORS_ORIGIN: z.string().default(''),
    WEB_APP_URL: z.url().default('http://localhost:5173'),
    /** Injected at image build time (git sha / tag). */
    APP_VERSION: z.string().default('dev'),

    DATABASE_URL: z.string().optional(),

    WEBAUTHN_RP_ID: z.string().default('localhost'),
    WEBAUTHN_ORIGIN: z.url().default('http://localhost:5173'),

    STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
    STORAGE_LOCAL_ROOT: z.string().min(1).default('./var/storage'),
    STORAGE_PUBLIC_URL: z.url().default('http://localhost:3000/media'),
    S3_REGION: z.string().min(1).default('us-east-1'),
    S3_ENDPOINT: z.url().optional(),
    S3_BUCKET: z.string().min(1).optional(),
    S3_ACCESS_KEY_ID: z.string().min(1).optional(),
    S3_SECRET_ACCESS_KEY: z.string().min(1).optional(),
    S3_FORCE_PATH_STYLE: z
      .enum(['true', 'false'])
      .default('false')
      .transform((value) => value === 'true'),

    GEOIP_DATABASE_PATH: z.string().min(1).default('./data/GeoLite2-City.mmdb'),
    JOBS_IN_PROCESS: z.enum(['true', 'false']).optional(),

    RESEND_API_KEY: z.string().min(1),
    MAIL_FROM: z.string().min(1),

    RECOVERY_PHRASE_SECRET: z
      .string()
      .regex(/^[0-9a-fA-F]{64}$/, 'Must be a 32-byte hexadecimal secret'),
  })
  .superRefine((env, context) => {
    const host = new URL(env.WEBAUTHN_ORIGIN).hostname;
    if (host !== env.WEBAUTHN_RP_ID && !host.endsWith(`.${env.WEBAUTHN_RP_ID}`)) {
      context.addIssue({
        code: 'custom',
        path: ['WEBAUTHN_RP_ID'],
        message: 'Must equal the WEBAUTHN_ORIGIN host or be its parent domain',
      });
    }

    if (env.NODE_ENV === 'production' && /^(.)\1+$/.test(env.RECOVERY_PHRASE_SECRET)) {
      context.addIssue({
        code: 'custom',
        path: ['RECOVERY_PHRASE_SECRET'],
        message: 'Placeholder secret is not allowed in production',
      });
    }

    if (env.NODE_ENV === 'production') {
      const httpsUrls = [
        ['WEBAUTHN_ORIGIN', env.WEBAUTHN_ORIGIN],
        ['WEB_APP_URL', env.WEB_APP_URL],
        ['STORAGE_PUBLIC_URL', env.STORAGE_PUBLIC_URL],
        ...(env.S3_ENDPOINT ? [['S3_ENDPOINT', env.S3_ENDPOINT] as const] : []),
      ] as const;

      for (const [key, value] of httpsUrls) {
        if (!value.startsWith('https://')) {
          context.addIssue({
            code: 'custom',
            path: [key],
            message: 'Production URLs must use HTTPS',
          });
        }
      }

      const origins = env.CORS_ORIGIN.split(',')
        .map((origin) => origin.trim())
        .filter(Boolean);
      if (origins.some((origin) => !origin.startsWith('https://'))) {
        context.addIssue({
          code: 'custom',
          path: ['CORS_ORIGIN'],
          message: 'Production CORS origins must use HTTPS',
        });
      }
    }

    if (env.NODE_ENV === 'production' && env.STORAGE_DRIVER !== 's3') {
      context.addIssue({
        code: 'custom',
        path: ['STORAGE_DRIVER'],
        message: 'Production must use durable S3-compatible object storage',
      });
    }

    if (env.STORAGE_DRIVER === 's3') {
      for (const key of ['S3_BUCKET', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY'] as const) {
        if (!env[key]) {
          context.addIssue({
            code: 'custom',
            path: [key],
            message: `${key} is required when STORAGE_DRIVER=s3`,
          });
        }
      }
    }
  });

export type Env = z.infer<typeof envSchema>;

/** Used by ConfigModule: fail fast at start-up with a readable message when env is invalid. */
export function validateEnv(config: Record<string, unknown>): Env {
  const result = envSchema.safeParse(config);
  if (!result.success) {
    throw new Error(`Invalid environment configuration:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
