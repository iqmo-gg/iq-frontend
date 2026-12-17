import { defineConfig, devices } from '@playwright/test';

// `E2E_DEV=1` tests the dev server instead, where React's Strict Mode runs every effect twice.
const dev = process.env.E2E_DEV === '1';
// Separate ports, so a leftover server of one kind is never mistaken for the other.
const PORT = dev ? 3101 : 3100;
const baseURL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: process.env.CI !== undefined,
  // No retries: a test that only passes on a second try is a flaky test, and should be seen.
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL,
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
    },
  ],
  webServer: {
    command: dev
      ? `npm run dev -- --port ${PORT}`
      : `npm run build && npm run start -- --port ${PORT}`,
    url: baseURL,
    reuseExistingServer: process.env.CI === undefined,
    timeout: 180_000,
    env: { NEXT_TELEMETRY_DISABLED: '1' },
  },
});
