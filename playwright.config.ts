import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './e2e',
  outputDir: './test-results/app',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: 'list',
  use: { trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1280, height: 900 } } },
    {
      name: 'mobile',
      // Demo setup is API-heavy; its single case exercises both viewports.
      testIgnore: '**/demo.spec.ts',
      use: { viewport: { width: 320, height: 740 } },
    },
  ],
});
