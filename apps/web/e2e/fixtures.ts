import { expect, test as base, type ConsoleMessage, type Page } from '@playwright/test';

import { installSeededApi } from './helpers/seeded-api';

const hydrationSignals = [
  /hydration/i,
  /server rendered html/i,
  /did not match/i,
  /content does not match/i,
  /react has detected a change in the order of hooks/i,
];

const developmentOnlyWarnings = [
  /\.woff2[^\n]*was preloaded using link preload but not used within a few seconds/i,
  /^\[Fast Refresh\] performing full reload\b/i,
];

type BrowserFixtures = {
  clientErrorGuard: void;
  expectedConsoleMessages: RegExp[];
  seededPage: Page;
};

export const test = base.extend<BrowserFixtures>({
  expectedConsoleMessages: [[], { option: true }],
  clientErrorGuard: [
    async ({ expectedConsoleMessages, page }, use, testInfo) => {
      const failures: string[] = [];

      const onConsole = (message: ConsoleMessage) => {
        const text = message.text();
        const location = message.location();
        const rendered = `console.${message.type()}: ${text}${
          location.url ? ` (${location.url}:${location.lineNumber ?? 0})` : ''
        }`;
        if (
          developmentOnlyWarnings.some((warning) => warning.test(text)) ||
          expectedConsoleMessages.some((expected) => expected.test(rendered))
        ) {
          return;
        }
        if (
          message.type() === 'error' ||
          message.type() === 'warning' ||
          hydrationSignals.some((signal) => signal.test(text))
        ) {
          failures.push(rendered);
        }
      };
      const onPageError = (error: Error) => failures.push(`pageerror: ${error.stack ?? error.message}`);

      page.on('console', onConsole);
      page.on('pageerror', onPageError);
      await use();
      page.off('console', onConsole);
      page.off('pageerror', onPageError);

      if (failures.length > 0) {
        await testInfo.attach('client-errors.txt', {
          body: failures.join('\n\n'),
          contentType: 'text/plain',
        });
      }
      expect(failures, 'Browser console warnings/errors, page errors, and hydration errors').toEqual([]);
    },
    { auto: true },
  ],
  seededPage: async ({ page }, use) => {
    await installSeededApi(page);
    await use(page);
  },
});

export { expect } from '@playwright/test';
