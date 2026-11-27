import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests run against a live development server.
 *
 *   1. npm run dev          (dynamic ports; note the "Ready →" URL)
 *   2. E2E_BASE_URL=http://localhost:<port> npm run test:e2e
 *
 * The app assigns its own ports, so the base URL is supplied instead of hardcoding one.
 * The seeded demo workspace is read-only in these journeys; nothing is created or deleted.
 */
export default defineConfig({
  testDir: './tests/e2e',
  timeout: 45_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://127.0.0.1:5173',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    viewport: { width: 1440, height: 960 },
    // Headless Chromium can lose its GPU process in some Windows/RDP sessions. CI keeps
    // headless mode; set PW_HEADED=1 locally to run the same journeys in a visible window.
    headless: process.env.PW_HEADED !== '1',
    launchOptions: { args: ['--disable-gpu', '--no-sandbox'] },
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], channel: 'chromium' } }],
});
