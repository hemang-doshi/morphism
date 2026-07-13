import { expect, test } from './fixtures';

test('landing keeps its primary content inside the viewport @responsive', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, 'horizontal page overflow in CSS pixels').toBeLessThanOrEqual(1);
});
