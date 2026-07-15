import { expect, test } from './fixtures';

const labels = ['Integrations', 'Connections', 'Activity', 'Settings'] as const;

test('shell exposes the exact primary IA and keyboard skip target', async ({ seededPage }) => {
  await seededPage.goto('/connections');
  await expect(
    seededPage.getByRole('heading', { name: 'Connections', exact: true }),
  ).toBeVisible();

  const desktopNavigation = seededPage.getByTestId('desktop-navigation');
  await expect(desktopNavigation).toBeVisible();
  const primary = desktopNavigation.getByRole('navigation', { name: 'Primary' });
  await expect(primary.getByRole('link')).toHaveText(labels);
  await expect(primary.getByRole('link', { name: 'Connections' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(seededPage.getByRole('main')).toHaveCount(1);

  await seededPage.keyboard.press('Home');
  await seededPage.keyboard.press('Tab');
  await expect(seededPage.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  await seededPage.keyboard.press('Enter');
  await expect(seededPage.getByRole('main')).toBeFocused();
});

test('responsive shell provides a focus-contained mobile navigation @responsive', async ({ seededPage }) => {
  await seededPage.goto('/connections');
  await expect(
    seededPage.getByRole('heading', { name: 'Connections', exact: true }),
  ).toBeVisible();
  const mobileTrigger = seededPage.getByRole('button', { name: 'Open navigation' });

  if (await mobileTrigger.isVisible()) {
    await mobileTrigger.focus();
    await seededPage.keyboard.press('Enter');
    const mobilePrimary = seededPage.getByRole('navigation', { name: 'Mobile primary' });
    await expect(mobilePrimary.getByRole('link')).toHaveText(labels);
    await expect(seededPage.getByRole('dialog')).toBeVisible();
    await seededPage.keyboard.press('Escape');
    await expect(seededPage.getByRole('dialog')).toHaveCount(0);
    await expect(mobileTrigger).toBeFocused();
  } else {
    await expect(seededPage.getByTestId('desktop-navigation')).toBeVisible();
  }
});
