import { expect, test } from '@playwright/test';

const DEMO_EMAIL = process.env.E2E_EMAIL ?? 'demo@essenziat.dev';
const DEMO_PASSWORD = process.env.E2E_PASSWORD ?? 'DemoPass1234';

async function signIn(page: import('@playwright/test').Page) {
  await page.goto('/login');
  await page.locator('#email').fill(DEMO_EMAIL);
  await page.locator('#password').fill(DEMO_PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/$/);
}

test.describe('authentication', () => {
  test('sends signed-out visitors to the login page', async ({ page }) => {
    await page.goto('/events');
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole('heading', { name: 'Sign in to ESSENZIAT' })).toBeVisible();
  });

  test('rejects an incorrect password with a readable message', async ({ page }) => {
    await page.goto('/login');
    await page.locator('#email').fill(DEMO_EMAIL);
    await page.locator('#password').fill('DefinitelyWrong123');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByText('Email or password is incorrect.')).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });

  test('signs the demo owner in, keeps the session and navigates the workspace', async ({ page }) => {
    await signIn(page);
    await expect(page.getByRole('heading', { name: /Good (morning|afternoon|evening)/ })).toBeVisible();

    await page.reload();
    await expect(page.getByRole('heading', { name: /Good (morning|afternoon|evening)/ })).toBeVisible();

    await page.getByRole('link', { name: 'Events', exact: true }).first().click();
    await expect(page).toHaveURL(/\/events$/);
    await expect(page.getByRole('heading', { name: /Events/ }).first()).toBeVisible();

    await page.getByRole('link', { name: 'Venues', exact: true }).first().click();
    await expect(page).toHaveURL(/\/venues$/);
    await expect(page.getByRole('heading', { name: /Venues/ }).first()).toBeVisible();
  });
});
