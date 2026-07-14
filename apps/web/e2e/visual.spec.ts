import { expect, test } from './fixtures';
import { screenCatalog } from './helpers/screen-catalog';
import { openScreen } from './helpers/screens';

for (const screen of screenCatalog) {
  test(`${screen.label} visual evidence @visual`, async ({ seededPage }) => {
    await openScreen(seededPage, screen);
    await seededPage.evaluate(() => {
      const suppressNextDevPortal = () => {
        document.querySelectorAll<HTMLElement>('nextjs-portal').forEach((portal) => {
          portal.style.setProperty('display', 'none', 'important');
          portal.style.setProperty('visibility', 'hidden', 'important');
        });
      };
      new MutationObserver(suppressNextDevPortal).observe(document.documentElement, {
        childList: true,
        subtree: true,
      });
      suppressNextDevPortal();
    });
    await seededPage
      .getByRole('button', { name: 'Open Next.js Dev Tools' })
      .evaluateAll((buttons) =>
        buttons.forEach((button) => {
          const element = button as HTMLElement;
          element.style.setProperty('display', 'none', 'important');
          element.style.setProperty('visibility', 'hidden', 'important');
        }),
      );
    await expect(seededPage).toHaveScreenshot(`${screen.id}.png`, {
      animations: 'disabled',
      // Hiding the caret mutates form-control inline styles and can race React
      // hydration in development mode. No field is focused in catalog states.
      caret: 'initial',
      fullPage: true,
    });
  });
}
