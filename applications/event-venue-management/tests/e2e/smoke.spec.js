const { test, expect } = require('@playwright/test');
test('smoke', async ({ page }) => {
  await page.goto('http://127.0.0.1:5173/login');
  await expect(page.getByRole('heading', { name: 'Sign in to ESSENZIAT' })).toBeVisible();
});
