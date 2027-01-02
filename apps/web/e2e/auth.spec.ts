import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';

test('registers, signs in, and deletes an account with a virtual passkey', async ({ page }) => {
  test.setTimeout(45_000);
  const context = page.context();
  const authenticator = await context.newCDPSession(page);
  await authenticator.send('WebAuthn.enable');
  const { authenticatorId } = await authenticator.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'usb',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });

  const username = `auth${randomUUID().replaceAll('-', '').slice(0, 20)}`;
  await page.goto('/sign-up');
  await page.getByRole('textbox', { name: 'Username' }).fill(username);
  await page.getByRole('textbox', { name: 'Email address' }).fill(`${username}@example.test`);
  await page.getByRole('button', { name: 'Create account with passkey' }).click();
  await expect
    .poll(async () => (await context.cookies()).some((cookie) => cookie.name === 'session'))
    .toBe(true);

  // Save a recovery phrase, lose the passkey, get back in.
  await page.goto('/settings/recovery');
  const phrase = await page.evaluate(async () => {
    const response = await fetch('/api/auth/recovery-phrase', { method: 'POST' });
    const { phrase: words } = (await response.json()) as { phrase: string };
    await fetch('/api/auth/recovery-phrase/confirm', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ phrase: words }),
    });
    return words;
  });
  await authenticator.send('WebAuthn.clearCredentials', { authenticatorId });
  await context.clearCookies();
  await page.goto('/recover');
  await page.getByRole('textbox', { name: 'Username' }).fill(username);
  await page.getByRole('textbox', { name: 'Recovery phrase (12 words)' }).fill(phrase);
  await page.getByRole('button', { name: 'Recover account' }).click();
  await expect
    .poll(async () => (await context.cookies()).some((cookie) => cookie.name === 'session'))
    .toBe(true);

  await context.clearCookies();
  await page.goto('/sign-in');
  await page.getByRole('textbox', { name: 'Username (optional)' }).fill(username);
  await page.getByRole('button', { name: 'Continue with passkey' }).click();
  await expect
    .poll(async () => (await context.cookies()).some((cookie) => cookie.name === 'session'))
    .toBe(true);

  await page.goto('/settings/danger');
  await expect(page.getByRole('heading', { name: 'Danger zone' })).toBeVisible();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('button', { name: 'Delete account', exact: true }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
  await expect
    .poll(async () => (await context.cookies()).every((cookie) => cookie.name !== 'session'))
    .toBe(true);
  await authenticator.send('WebAuthn.removeVirtualAuthenticator', { authenticatorId });
  await authenticator.detach();
});
