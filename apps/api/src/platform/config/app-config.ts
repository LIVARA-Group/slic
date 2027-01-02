import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from './env.js';

/** Typed, grouped view of the environment. Nothing else reads environment variables. */
@Injectable()
export class AppConfig {
  constructor(private readonly config: ConfigService<Env, true>) {}

  private read<K extends keyof Env>(key: K) {
    return this.config.get(key, { infer: true });
  }

  get env() {
    return this.read('NODE_ENV');
  }

  get isProduction() {
    return this.env === 'production';
  }

  get databaseUrl() {
    return this.read('DATABASE_URL');
  }

  get http() {
    const corsOrigins = this.read('CORS_ORIGIN')
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean);
    const webAppUrl = this.read('WEB_APP_URL');
    return {
      port: this.read('PORT'),
      logLevel: this.read('LOG_LEVEL'),
      corsOrigins,
      webAppUrl,
      // The public web origin is known, so it never depends on proxy headers.
      allowedOrigins: [new URL(webAppUrl).origin, ...corsOrigins],
    };
  }

  get auth() {
    return {
      rpId: this.read('WEBAUTHN_RP_ID'),
      origin: this.read('WEBAUTHN_ORIGIN'),
      secret: this.read('RECOVERY_PHRASE_SECRET'),
    };
  }

  get mail() {
    return { apiKey: this.read('RESEND_API_KEY'), from: this.read('MAIL_FROM') };
  }

  get storage() {
    return {
      driver: this.read('STORAGE_DRIVER'),
      localRoot: this.read('STORAGE_LOCAL_ROOT'),
      publicUrl: this.read('STORAGE_PUBLIC_URL'),
      s3: {
        bucket: this.read('S3_BUCKET'),
        region: this.read('S3_REGION'),
        endpoint: this.read('S3_ENDPOINT'),
        accessKeyId: this.read('S3_ACCESS_KEY_ID'),
        secretAccessKey: this.read('S3_SECRET_ACCESS_KEY'),
        forcePathStyle: this.read('S3_FORCE_PATH_STYLE'),
      },
    };
  }

  get geoipDatabasePath() {
    return this.read('GEOIP_DATABASE_PATH');
  }

  /** The API delivers the outbox itself unless a separate worker is declared. */
  get jobsInProcess() {
    const value = this.read('JOBS_IN_PROCESS');
    return value ? value === 'true' : this.env !== 'test';
  }
}
