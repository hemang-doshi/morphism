import { defineConfig, devices, type PlaywrightTestConfig } from '@playwright/test';
import path from 'node:path';

const repositoryRoot = path.resolve(__dirname, '../../..');
const webOrigin = 'http://127.0.0.1:3000';
const apiOrigin = 'http://127.0.0.1:4100';
const e2eHome =
  process.env.MORPHISM_E2E_HOME ??
  path.join(repositoryRoot, '.morphism-e2e', `playwright-${process.pid}`);

process.env.MORPHISM_E2E_HOME = e2eHome;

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
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: process.env.CI
    ? [['github'], ['html', { open: 'never', outputFolder: path.join(repositoryRoot, 'playwright-report') }]]
    : [['line'], ['html', { open: 'never', outputFolder: path.join(repositoryRoot, 'playwright-report') }]],
  expect: {
    timeout: 10_000,
    toHaveScreenshot: { animations: 'disabled', maxDiffPixelRatio: 0.01 },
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
  webServer: {
    command: 'pnpm dev',
    cwd: repositoryRoot,
    url: webOrigin,
    timeout: 180_000,
    reuseExistingServer: false,
    stdout: 'pipe',
    stderr: 'pipe',
    env: {
      MORPHISM_HOME: e2eHome,
      MORPHISM_FORCE_SEED: '1',
      NEXT_PUBLIC_MORPHISM_API_URL: apiOrigin,
    },
  },
});
