import { defineConfig, devices } from '@playwright/test';

const ci = Boolean(process.env.CI);
const apiPort = ci ? 3000 : 3001;
const webPort = ci ? 5173 : 5174;
const webOrigin = `http://localhost:${webPort}`;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: ci,
  retries: ci ? 1 : 0,
  reporter: ci ? 'github' : 'list',
  use: {
    baseURL: webOrigin,
    trace: 'retain-on-failure',
    ...devices['Desktop Chrome'],
  },
  webServer: [
    {
      command: 'pnpm --filter @repo/api dev',
      url: `http://127.0.0.1:${apiPort}/api/health/live`,
      reuseExistingServer: !ci,
      timeout: 120_000,
      stdout: 'pipe',
      stderr: 'pipe',
      env: {
        NODE_ENV: 'test',
        PORT: String(apiPort),
        CORS_ORIGIN: webOrigin,
        WEB_APP_URL: webOrigin,
        WEBAUTHN_RP_ID: 'localhost',
        WEBAUTHN_ORIGIN: webOrigin,
        RESEND_API_KEY: process.env.RESEND_API_KEY ?? 're_test_api_key',
        MAIL_FROM: process.env.MAIL_FROM ?? 'SLIC <test@example.com>',
        RECOVERY_PHRASE_SECRET: process.env.RECOVERY_PHRASE_SECRET ?? 'a'.repeat(64),
      },
    },
    {
      command: `pnpm --filter @repo/web run dev --host localhost --port ${webPort} --bypass-lock`,
      url: webOrigin,
      reuseExistingServer: !ci,
      timeout: 120_000,
      env: { API_URL: `http://127.0.0.1:${apiPort}` },
    },
  ],
});
