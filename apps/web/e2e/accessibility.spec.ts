import { expectNoSeriousAccessibilityViolations } from './helpers/accessibility';
import { test } from './fixtures';

for (const route of ['/', '/onboarding/provider']) {
  test(`${route} has no serious automated accessibility violations @a11y`, async ({ page }, testInfo) => {
    await page.goto(route);
    await expectNoSeriousAccessibilityViolations(page, testInfo);
  });
}
