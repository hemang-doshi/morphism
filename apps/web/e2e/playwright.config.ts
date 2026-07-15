import { defineConfig, devices, type PlaywrightTestConfig } from '@playwright/test';
import path from 'node:path';

const repositoryRoot = path.resolve(__dirname, '../../..');
const webPort = Number(process.env.MORPHISM_E2E_WEB_PORT ?? 3300);
const apiPort = Number(process.env.MORPHISM_E2E_API_PORT ?? 4400);
const workerHealthPort = Number(process.env.MORPHISM_E2E_WORKER_HEALTH_PORT ?? 4500);
const webOrigin = `http://127.0.0.1:${webPort}`;
const apiOrigin = `http://127.0.0.1:${apiPort}`;
const workerHealthOrigin = `http://127.0.0.1:${workerHealthPort}`;
const e2eHome =
  process.env.MORPHISM_E2E_HOME ??
  path.join(repositoryRoot, '.morphism-e2e', `playwright-${process.pid}`);

process.env.MORPHISM_E2E_HOME = e2eHome;
process.env.MORPHISM_E2E_WEB_ORIGIN = webOrigin;
process.env.MORPHISM_E2E_API_ORIGIN = apiOrigin;

const noVisualOrMotion = /@visual|@motion/;

function preferenceState(theme: 'light' | 'dark', density: 'comfortable' | 'compact') {
  return {
    cookies: [],
    origins: [
      {
        origin: webOrigin,
        localStorage: [
          { name: 'morphism-theme', value: theme },
          { name: 'morphism-density', value: density },
        ],
      },
    ],
  } satisfies NonNullable<PlaywrightTestConfig['use']>['storageState'];
}

export default defineConfig({
  testDir: '.',
  testMatch: '**/*.spec.ts',
  outputDir: path.join(repositoryRoot, 'test-results', 'playwright'),
  snapshotPathTemplate: '{testDir}/__screenshots__/{projectName}/{testFilePath}/{arg}{ext}',
  globalSetup: './global-setup.ts',
  globalTeardown: './global-teardown.ts',
  // The seeded runtime is process-isolated but not worker-isolated yet.
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  // The real-API journey mutates one process-isolated workspace. Until retries receive an
  // attempt-isolated runtime, rerunning against prior state would be misleading rather than safe.
  retries: 0,
  workers: 1,
  reporter: process.env.CI
    ? [['github'], ['html', { open: 'never', outputFolder: path.join(repositoryRoot, 'playwright-report') }]]
    : [['line'], ['html', { open: 'never', outputFolder: path.join(repositoryRoot, 'playwright-report') }]],
  expect: {
    timeout: 10_000,
    toHaveScreenshot: {
      animations: 'disabled',
      maxDiffPixelRatio: 0.01,
      stylePath: path.join(__dirname, 'screenshot.css'),
    },
  },
  use: {
    baseURL: webOrigin,
    locale: 'en-US',
    timezoneId: 'Asia/Kolkata',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    {
      name: 'journeys-chromium',
      grepInvert: noVisualOrMotion,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 1000 },
        colorScheme: 'light',
        storageState: preferenceState('light', 'comfortable'),
      },
    },
    {
      name: 'theme-dark-compact',
      grep: /@theme/,
      grepInvert: noVisualOrMotion,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 1000 },
        colorScheme: 'dark',
        storageState: preferenceState('dark', 'compact'),
      },
    },
    {
      name: 'desktop-firefox',
      grep: /@cross-browser/,
      grepInvert: noVisualOrMotion,
      use: {
        ...devices['Desktop Firefox'],
        viewport: { width: 1280, height: 800 },
        storageState: preferenceState('light', 'comfortable'),
      },
    },
    {
      name: 'tablet-webkit',
      grep: /@responsive/,
      grepInvert: noVisualOrMotion,
      use: {
        ...devices['Desktop Safari'],
        viewport: { width: 768, height: 1024 },
        storageState: preferenceState('light', 'comfortable'),
      },
    },
    {
      name: 'mobile-chromium',
      grep: /@responsive|@a11y/,
      grepInvert: noVisualOrMotion,
      use: {
        ...devices['Pixel 5'],
        viewport: { width: 390, height: 844 },
        colorScheme: 'light',
        storageState: preferenceState('light', 'comfortable'),
      },
    },
    {
      name: 'reduced-motion-chromium',
      grep: /@motion/,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1280, height: 800 },
        contextOptions: { reducedMotion: 'reduce' },
        storageState: preferenceState('light', 'comfortable'),
      },
    },
    {
      name: 'visual-1440-light-comfortable',
      grep: /@visual/,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 1000 },
        colorScheme: 'light',
        storageState: preferenceState('light', 'comfortable'),
      },
    },
    {
      name: 'visual-1440-dark-compact',
      grep: /@visual/,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 1000 },
        colorScheme: 'dark',
        storageState: preferenceState('dark', 'compact'),
      },
    },
    {
      name: 'visual-1280-light-comfortable',
      grep: /@visual/,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1280, height: 800 },
        colorScheme: 'light',
        storageState: preferenceState('light', 'comfortable'),
      },
    },
    {
      name: 'visual-768-light-comfortable',
      grep: /@visual/,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 768, height: 1024 },
        colorScheme: 'light',
        storageState: preferenceState('light', 'comfortable'),
      },
    },
    {
      name: 'visual-390-light-comfortable',
      grep: /@visual/,
      use: {
        ...devices['Pixel 5'],
        viewport: { width: 390, height: 844 },
        colorScheme: 'light',
        storageState: preferenceState('light', 'comfortable'),
      },
    },
    {
      name: 'visual-390-dark-compact',
      grep: /@visual/,
      use: {
        ...devices['Pixel 5'],
        viewport: { width: 390, height: 844 },
        colorScheme: 'dark',
        storageState: preferenceState('dark', 'compact'),
      },
    },
  ],
  webServer: [
    {
      command:
        'pnpm migrate && pnpm seed && pnpm --filter @morphism/api exec tsx src/server.ts',
      cwd: repositoryRoot,
      url: `${apiOrigin}/health`,
      timeout: 180_000,
      reuseExistingServer: false,
      stdout: 'pipe',
      stderr: 'pipe',
      env: {
        NODE_ENV: 'test',
        MORPHISM_HOME: e2eHome,
        MORPHISM_FORCE_SEED: '1',
        MORPHISM_API_PORT: String(apiPort),
        MORPHISM_TEST_PROVIDER_TRANSPORT: '1',
        MORPHISM_UI_ORIGINS: webOrigin,
      },
    },
    {
      command: 'pnpm exec tsx apps/web/e2e/worker-server.ts',
      cwd: repositoryRoot,
      url: `${workerHealthOrigin}/health`,
      timeout: 180_000,
      reuseExistingServer: false,
      stdout: 'pipe',
      stderr: 'pipe',
      env: {
        NODE_ENV: 'test',
        MORPHISM_HOME: e2eHome,
        MORPHISM_E2E_WORKER_HEALTH_PORT: String(workerHealthPort),
      },
    },
    {
      command:
        `pnpm --filter @morphism/web run clean && ` +
        `pnpm --filter @morphism/web exec next build --webpack && ` +
        `pnpm --filter @morphism/web exec next start --hostname 127.0.0.1 --port ${webPort}`,
      cwd: repositoryRoot,
      url: webOrigin,
      timeout: 300_000,
      reuseExistingServer: false,
      stdout: 'pipe',
      stderr: 'pipe',
      env: {
        NEXT_PUBLIC_API_URL: `${apiOrigin}/api/v1`,
        NEXT_PUBLIC_MORPHISM_API_URL: apiOrigin,
        NEXT_PUBLIC_MORPHISM_TEST_CAPABILITY_FIXTURE: '1',
      },
    },
  ],
});
