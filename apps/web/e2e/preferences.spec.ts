import { expect, test } from './fixtures';

test('theme and density preferences survive reload without hydration drift @theme', async ({ page }, testInfo) => {
  const darkCompact = testInfo.project.name === 'theme-dark-compact';
  const expectedTheme = darkCompact ? 'dark' : 'light';
  const expectedDensity = darkCompact ? 'compact' : 'comfortable';

  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', expectedTheme);
  await expect(page.locator('html')).toHaveAttribute('data-density', expectedDensity);
  await expect
    .poll(() => page.evaluate(() => document.documentElement.style.colorScheme))
    .toBe(expectedTheme);

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', expectedTheme);
  await expect(page.locator('html')).toHaveAttribute('data-density', expectedDensity);
});
