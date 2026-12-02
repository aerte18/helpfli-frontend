import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  // The separate DiscoveryForm flow is retired; cover the integrated Home instead.
  testMatch: 'marketplace-integrated.spec.ts',
  timeout: 45000,
  expect: { timeout: 15000 },
  workers: 1,
  reporter: 'list',
  outputDir: '.test-artifacts/discovery',
  use: {
    baseURL: 'http://127.0.0.1:5182',
    trace: 'retain-on-failure', screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 5182 --strictPort',
    url: 'http://127.0.0.1:5182',
    reuseExistingServer: false,
    timeout: 30000,
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
