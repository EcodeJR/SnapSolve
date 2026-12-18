import { defineConfig } from '@playwright/test';
export default defineConfig({
  outputDir: 'test-results-offline',
  testDir: './tests',
  testMatch: 'offline.production.js',
  workers: 1,
  use: { baseURL: 'http://127.0.0.1:5174', channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome' },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 5174',
    url: 'http://127.0.0.1:5174',
    reuseExistingServer: false,
  },
});
