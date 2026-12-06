import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.describe('Sign-up page', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('**/api/auth/session', async (route) => {
      await route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({
          statusCode: 401,
          message: 'Unauthorized',
        }),
      });
    });
  });

  test('renders the registration form', async ({ page }) => {
    await page.goto('/sign-up');

    await expect(
      page.getByRole('heading', { name: 'Create your account' }),
    ).toBeVisible();

    await expect(page.getByRole('textbox', { name: 'Username' })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Email' })).toBeVisible();

    await expect(page.locator('form')).toBeVisible();

    await expect(
      page.getByRole('button', { name: 'Create account with passkey' }),
    ).toBeVisible();
  });

  test('has no WCAG 2.1 A/AA accessibility violations', async ({ page }) => {
    await page.goto('/sign-up');

    await expect(page.getByRole('heading', { name: 'Create your account' })).toBeVisible();

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();

    expect(results.violations).toEqual([]);
  });
});

test.describe('API health', () => {
  test('live endpoint responds successfully', async ({ request }) => {
    const response = await request.get('/api/health/live');

    expect(response.status()).toBe(200);
  });
});
