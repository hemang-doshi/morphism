import { expectNoSeriousAccessibilityViolations } from './helpers/accessibility';
import { screenCatalog } from './helpers/screen-catalog';
import { openScreen } from './helpers/screens';
import { test } from './fixtures';

for (const screen of screenCatalog) {
  test(`${screen.label} has no serious automated accessibility violations @a11y`, async ({ seededPage }, testInfo) => {
    await openScreen(seededPage, screen);
    await expectNoSeriousAccessibilityViolations(seededPage, testInfo);
  });
}
