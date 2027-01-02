import { validateEnv } from './env.js';

const validEnv = {
  RESEND_API_KEY: 're_test_api_key',
  MAIL_FROM: 'SLIC <slic@example.com>',
  RECOVERY_PHRASE_SECRET: 'a'.repeat(64),
};

describe('validateEnv', () => {
  it('applies defaults, including local avatar storage', () => {
    const env = validateEnv(validEnv);

    expect(env.NODE_ENV).toBe('development');
    expect(env.PORT).toBe(3000);
    expect(env.LOG_LEVEL).toBe('log');
    expect(env.CORS_ORIGIN).toBe('');
    expect(env.WEB_APP_URL).toBe('http://localhost:5173');
    expect(env.APP_VERSION).toBe('dev');
    expect(env.WEBAUTHN_RP_ID).toBe('localhost');
    expect(env.WEBAUTHN_ORIGIN).toBe('http://localhost:5173');
    expect(env.STORAGE_DRIVER).toBe('local');
    expect(env.STORAGE_LOCAL_ROOT).toBe('./var/storage');
    expect(env.STORAGE_PUBLIC_URL).toBe('http://localhost:3000/media');
  });

  it('coerces PORT from string', () => {
    expect(validateEnv({ ...validEnv, PORT: '8080' }).PORT).toBe(8080);
  });

  it('fails fast on invalid values', () => {
    expect(() => validateEnv({ ...validEnv, PORT: 'abc' })).toThrow(
      /Invalid environment configuration/,
    );
    expect(() => validateEnv({ ...validEnv, NODE_ENV: 'staging' })).toThrow(/NODE_ENV/);
  });

  it('requires S3 credentials when the S3 driver is selected', () => {
    expect(() => validateEnv({ ...validEnv, STORAGE_DRIVER: 's3' })).toThrow(/S3_BUCKET/);
  });

  it('rejects local storage in production', () => {
    expect(() => validateEnv({ ...validEnv, NODE_ENV: 'production' })).toThrow(/STORAGE_DRIVER/);
  });

  it('accepts a configured S3-compatible provider in production', () => {
    // Built at run time: production rejects one repeated character, scanners reject literals.
    const nonRepeating = Array.from({ length: 64 }, (_, i) => (i % 16).toString(16)).join('');
    const env = validateEnv({
      ...validEnv,
      NODE_ENV: 'production',
      WEBAUTHN_ORIGIN: 'https://slic.example.test',
      WEBAUTHN_RP_ID: 'slic.example.test',
      RECOVERY_PHRASE_SECRET: nonRepeating,
      WEB_APP_URL: 'https://slic.example.test',
      STORAGE_DRIVER: 's3',
      STORAGE_PUBLIC_URL: 'https://cdn.example.test',
      S3_REGION: 'auto',
      S3_ENDPOINT: 'https://account.r2.cloudflarestorage.com',
      S3_BUCKET: 'slic-uploads',
      S3_ACCESS_KEY_ID: 'access-key',
      S3_SECRET_ACCESS_KEY: 'secret-key',
    });

    expect(env.STORAGE_DRIVER).toBe('s3');
    expect(env.S3_FORCE_PATH_STYLE).toBe(false);
  });

  it('requires RESEND_API_KEY', () => {
    expect(() => validateEnv({ MAIL_FROM: validEnv.MAIL_FROM })).toThrow(/RESEND_API_KEY/);
  });

  it('requires MAIL_FROM', () => {
    expect(() => validateEnv({ RESEND_API_KEY: validEnv.RESEND_API_KEY })).toThrow(/MAIL_FROM/);
  });

  it('rejects empty mail configuration', () => {
    expect(() => validateEnv({ RESEND_API_KEY: '', MAIL_FROM: '' })).toThrow(
      /Invalid environment configuration/,
    );
  });

  it('requires RECOVERY_PHRASE_SECRET', () => {
    expect(() =>
      validateEnv({
        ...validEnv,
        RECOVERY_PHRASE_SECRET: undefined,
      }),
    ).toThrow(/RECOVERY_PHRASE_SECRET/);
  });

  it('rejects an invalid RECOVERY_PHRASE_SECRET', () => {
    expect(() =>
      validateEnv({
        ...validEnv,
        RECOVERY_PHRASE_SECRET: 'invalid-secret',
      }),
    ).toThrow(/RECOVERY_PHRASE_SECRET/);
  });

  it('accepts a valid RECOVERY_PHRASE_SECRET', () => {
    const env = validateEnv(validEnv);

    expect(env.RECOVERY_PHRASE_SECRET).toBe('a'.repeat(64));
  });
});
