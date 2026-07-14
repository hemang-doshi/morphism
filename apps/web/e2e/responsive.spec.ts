import { expect, test } from './fixtures';
import { screenCatalog } from './helpers/screen-catalog';
import {
  expectNoHorizontalOverflow,
  openScreen,
  standaloneTargetViolations,
} from './helpers/screens';

const responsiveRouteClasses = new Set([
  'landing',
  'provider-onboarding',
  'integration-library',
  'intent',
  'overview',
  'decisions',
  'canvas',
  'activity',
  'settings',
]);

for (const screen of screenCatalog.filter((entry) => responsiveRouteClasses.has(entry.id))) {
  test(`${screen.label} has no viewport overflow and usable standalone targets @responsive`, async ({ seededPage }) => {
    await openScreen(seededPage, screen);
    await expectNoHorizontalOverflow(seededPage, screen.label);
    const violations = await standaloneTargetViolations(seededPage);
    expect(violations, `${screen.label} standalone targets smaller than 24×24 CSS pixels`).toEqual([]);
  });
}
