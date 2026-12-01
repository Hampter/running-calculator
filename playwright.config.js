import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: 'http://127.0.0.1:4199',
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile-chromium', use: { ...devices['Pixel 7'] } },
  ],
  webServer: [
    {
      command: 'npm run dev -- --host 127.0.0.1 --port 4199 --strictPort',
      url: 'http://127.0.0.1:4199',
      reuseExistingServer: false,
      env: { VITE_SUPABASE_URL: '', VITE_SUPABASE_PUBLISHABLE_KEY: '' },
    },
    {
      command: 'npm run dev -- --host 127.0.0.1 --port 4200 --strictPort',
      url: 'http://127.0.0.1:4200',
      reuseExistingServer: false,
      env: { VITE_SUPABASE_URL: 'https://supabase-test.invalid', VITE_SUPABASE_PUBLISHABLE_KEY: 'test-publishable-key' },
    },
  ],
});