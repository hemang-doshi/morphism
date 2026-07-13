import { expect, test as base, type ConsoleMessage } from '@playwright/test';

const hydrationSignals = [
  /hydration/i,
  /server rendered html/i,
  /did not match/i,
  /content does not match/i,
  /react has detected a change in the order of hooks/i,
];

export const test = base.extend<{ clientErrorGuard: void }>({
  clientErrorGuard: [
    async ({ page }, use, testInfo) => {
      const failures: string[] = [];

      const onConsole = (message: ConsoleMessage) => {
        const text = message.text();
        if (
          message.type() === 'error' ||
          message.type() === 'warning' ||
          hydrationSignals.some((signal) => signal.test(text))
        ) {
          const location = message.location();
          failures.push(
            `console.${message.type()}: ${text}${location.url ? ` (${location.url}:${location.lineNumber ?? 0})` : ''}`,
          );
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
});

export { expect } from '@playwright/test';
