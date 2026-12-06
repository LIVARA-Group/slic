
import { validateEnv } from './env.js';

const validEnv = {
  RESEND_API_KEY: 're_test_api_key',
  MAIL_FROM: 'SLIC <slic@example.com>',
};

describe('validateEnv', () => {
  it('applies defaults', () => {
    const env = validateEnv(validEnv);

    expect(env.NODE_ENV).toBe('development');
    expect(env.PORT).toBe(3000);
    expect(env.LOG_LEVEL).toBe('log');
    expect(env.CORS_ORIGIN).toBe('');
    expect(env.APP_VERSION).toBe('dev');
    expect(env.WEBAUTHN_RP_ID).toBe('localhost');
    expect(env.WEBAUTHN_ORIGIN).toBe('http://localhost:5173');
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

  it('requires RESEND_API_KEY', () => {
    expect(() => validateEnv({ MAIL_FROM: validEnv.MAIL_FROM })).toThrow(/RESEND_API_KEY/);
  });

  it('requires MAIL_FROM', () => {
    expect(() => validateEnv({ RESEND_API_KEY: validEnv.RESEND_API_KEY })).toThrow(/MAIL_FROM/);
  });

  it('rejects empty mail configuration', () => {
    expect(() =>
      validateEnv({
        RESEND_API_KEY: '',
        MAIL_FROM: '',
      }),
    ).toThrow(/Invalid environment configuration/);
  });
});
