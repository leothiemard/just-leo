import { defineConfig, devices } from '@playwright/test';

// The tests run against a fresh build served as in production, or against a live site: BASE_URL=https://leothiemard.com
const live = process.env.BASE_URL;
const port = Number(process.env.PORT) || 4173;

export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: live ?? `http://localhost:${port}`,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } } },
    { name: 'webkit', use: { ...devices['iPhone 15'] } },
  ],
  webServer: live ? undefined : {
    command: 'node scripts/build.mjs && node scripts/serve.mjs',
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
  },
});
