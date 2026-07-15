import { expect, test } from './fixtures';

const nextTheme = { light: 'dark', dark: 'system', system: 'light' } as const;
const nextDensity = { comfortable: 'compact', compact: 'comfortable' } as const;

test('theme and density controls persist their exact preference without hydration drift @theme', async ({ seededPage }) => {
  await seededPage.goto('/connections');
  await expect(
    seededPage.getByRole('heading', { name: 'Connections', exact: true }),
  ).toBeVisible();

  const storedBefore = await seededPage.evaluate(() => ({
    theme: localStorage.getItem('morphism-theme') as 'light' | 'dark' | 'system',
    density: localStorage.getItem('morphism-density') as 'comfortable' | 'compact',
  }));
  const expectedTheme = nextTheme[storedBefore.theme];
  const expectedDensity = nextDensity[storedBefore.density];

  await seededPage.getByRole('button', { name: /Theme: .* Change theme/ }).click();
  await seededPage.getByRole('button', { name: /Density: .* Change density/ }).click();

  await expect(seededPage.locator('html')).toHaveAttribute('data-theme-preference', expectedTheme);
  await expect(seededPage.locator('html')).toHaveAttribute('data-density', expectedDensity);
  await expect
    .poll(() =>
      seededPage.evaluate(() => ({
        theme: localStorage.getItem('morphism-theme'),
        density: localStorage.getItem('morphism-density'),
      })),
    )
    .toEqual({ theme: expectedTheme, density: expectedDensity });

  await seededPage.reload({ waitUntil: 'domcontentloaded' });
  await expect(seededPage.locator('html')).toHaveAttribute('data-theme-preference', expectedTheme);
  await expect(seededPage.locator('html')).toHaveAttribute('data-density', expectedDensity);
  await expect
    .poll(() => seededPage.evaluate(() => document.documentElement.style.colorScheme))
    .toMatch(/^(light|dark)$/);
});
