import { defineConfig, devices } from '@playwright/test';

const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  // The suite runs against the Vite dev server (on-demand module transforms), so the first
  // navigation of a heavy lazy view can take several seconds on a busy machine. The default
  // 30s cap cut off legitimate full-session flows; give every test room to finish.
  timeout: 90_000,
  reporter: [['html', { open: 'never' }], ['list']],
  use: {
    baseURL: 'http://localhost:3000',
    // The app follows the device language on a first launch, so the suite declares one instead of
    // relying on the machine's: Arabic keeps every spec's existing Arabic-first expectations.
    locale: 'ar-EG',
    // A failed run has to leave a trace. With retries: 0 an 'on-first-retry' trace is never recorded,
    // so every nightly failure arrived with a screenshot and no trace. 'retain-on-failure' records a
    // trace for each test and keeps the file only when that test fails, so a green run stores nothing
    // extra and the report only grows on the failures that need diagnosing.
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    ...(executablePath ? { launchOptions: { executablePath } } : {}),
  },
  projects: [
    { name: 'desktop-light', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
    { name: 'mobile-light', use: { ...devices['Pixel 5'] } },
  ],
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:3000',
    reuseExistingServer: true,
    timeout: 120_000,
  },
});