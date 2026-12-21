import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './component-tests',
  outputDir: './test-results/catalog',
  workers: 1,
  retries: 0,
  reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:6006', trace: 'retain-on-failure' },
  webServer: {
    command:
      'pnpm exec vite preview --outDir storybook-static --host 127.0.0.1 --port 6006 --strictPort',
    url: 'http://127.0.0.1:6006/index.json',
    reuseExistingServer: false,
  },
  projects: [
    ...['light', 'dark'].flatMap((colorScheme) =>
      [
        { name: 'desktop', viewport: { width: 1280, height: 900 } },
        { name: 'mobile', viewport: { width: 320, height: 740 } },
      ].map(({ name, viewport }) => ({
        name: `${name}-${colorScheme}`,
        testMatch: [
          '**/catalog.spec.ts',
          '**/field.spec.ts',
          '**/select.spec.ts',
          '**/textarea.spec.ts',
          '**/runner.spec.ts',
          '**/progress.spec.ts',
        ],
        use: {
          viewport,
          colorScheme: colorScheme as 'light' | 'dark',
          reducedMotion: 'reduce' as const,
        },
      })),
    ),
    {
      name: 'documentation',
      testMatch: '**/docs.spec.ts',
      use: { viewport: { width: 1280, height: 900 } },
    },
  ],
});
