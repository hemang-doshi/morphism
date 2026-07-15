import { expect, test } from './fixtures';

test('landing route renders the product entry point @cross-browser', async ({ page }) => {
  await page.goto('/');

  await expect(page).toHaveTitle(/Morphism/i);
  await expect(page.getByRole('main')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

test('reduced-motion project exposes the user preference @motion', async ({ page }) => {
  await page.goto('/');

  await expect
    .poll(() => page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches))
    .toBe(true);
});
