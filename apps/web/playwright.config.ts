import { defineConfig, devices } from '@playwright/test';

const ci = Boolean(process.env.CI);

const recoverySecret = process.env.RECOVERY_PHRASE_SECRET;

console.log('[E2E ENV]', {
  recoverySecretExists: Boolean(recoverySecret),
  recoverySecretLength: recoverySecret?.length,
  recoverySecretHex: recoverySecret ? /^[0-9a-fA-F]{64}$/.test(recoverySecret) : false,
});

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: ci,
  retries: ci ? 1 : 0,
  reporter: ci ? 'github' : 'list',
  use: {
    baseURL: 'http://127.0.0.1:5173',
    trace: 'retain-on-failure',
    ...devices['Desktop Chrome'],
  },
  webServer: [
    {
      command: 'pnpm --filter @repo/api dev',
      url: 'http://127.0.0.1:3000/api/health/live',
      reuseExistingServer: !ci,
      timeout: 120_000,
      stdout: 'pipe',
      stderr: 'pipe',
      env: {
        ...process.env,
        RESEND_API_KEY: process.env.RESEND_API_KEY ?? 're_test_api_key',
        MAIL_FROM: process.env.MAIL_FROM ?? 'SLIC <test@example.com>',
        RECOVERY_PHRASE_SECRET: process.env.RECOVERY_PHRASE_SECRET ?? 'a'.repeat(64),
      },
    },
    {
      command: 'pnpm --filter @repo/web run dev --host 127.0.0.1',
      url: 'http://127.0.0.1:5173',
      reuseExistingServer: !ci,
      timeout: 120_000,
    },
  ],
});
