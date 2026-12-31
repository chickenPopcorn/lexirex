import { defineConfig, devices } from '@playwright/test';
import { SUPABASE } from './e2e/fake-supabase';

// Its own port and folder, so a running preview is never mistaken for the build under test.
const PORT = 52531;
const OUT = 'e2e/.dist';
const executablePath = process.env.CHROMIUM_PATH;

export default defineConfig({
  testDir: 'e2e',
  testMatch: '*.e2e.ts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: `http://127.0.0.1:${PORT}`,
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
    launchOptions: {
      args: ['--autoplay-policy=no-user-gesture-required'],
      ...(executablePath ? { executablePath } : {}),
    },
  },
  webServer: {
    command: `npx vite build --outDir ${OUT} --emptyOutDir && npx vite preview --outDir ${OUT} --port ${PORT} --strictPort`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: false,
    env: {
      TALESAURUS_SUPABASE_URL: SUPABASE,
      TALESAURUS_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
    },
  },
});
