import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 30_000,
  retries: 0,
  // La API de demostración usa el puerto fijo 8787.
  workers: 1,
  forbidOnly: !!process.env.CI,
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
});
