import { defineConfig, devices } from '@playwright/test';

// Another working copy may already serve the site on 4173: PW_PORT gives this one its own.
const port = Number(process.env['PW_PORT'] ?? 4173);
const baseURL = `http://localhost:${String(port)}`;

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env['CI']),
  retries: process.env['CI'] ? 2 : 0,
  use: {
    baseURL,
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: `npm run build && npm run preview -- --port ${String(port)} --strictPort`,
    url: baseURL,
    reuseExistingServer: !process.env['CI'],
    // The build type-checks the whole project first: 80 s and more on a modest PC, where
    // Playwright's default of 60 s gave up before the server was up.
    timeout: 300_000,
  },
});
