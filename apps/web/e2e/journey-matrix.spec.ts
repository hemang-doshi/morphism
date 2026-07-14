import { expect, test } from './fixtures';
import { installSeededApi } from './helpers/seeded-api';

test('an unverified workspace cannot bypass mandatory provider onboarding', async ({ page }) => {
  await installSeededApi(page, { unverifiedOnboarding: true });
  await page.goto('/integrations');
  await expect(page).toHaveURL(/\/onboarding\/provider$/);
  await expect(page.getByRole('heading', { name: 'Choose your AI provider' })).toBeVisible();
});

test.describe('provider failure recovery', () => {
  test.use({
    expectedConsoleMessages: [
      /Failed to load resource: the server responded with a status of 503[^\n]*provider_failure_fixture\/test/i,
    ],
  });

  test('is retryable and clears session credentials on reload', async ({ page }) => {
    const fixture = await installSeededApi(page, { providerFailureScenario: true });
    await page.goto('/onboarding/provider');
    await page.getByLabel('API key').fill('e2e-session-key-never-sent');
    await page.getByRole('button', { name: 'Connect provider' }).click();
    await expect(
      page.getByRole('heading', { name: 'External request confirmation' }),
    ).toBeVisible();
    await expect(page.getByText('integrationDataIncluded')).toBeVisible();

    await page.getByRole('button', { name: 'Verify provider' }).click();
    await expect(page.getByText(/transport is not configured/i)).toBeVisible();
    await page.getByRole('button', { name: 'Verify provider' }).click();
    await expect.poll(fixture.providerVerificationAttempts).toBe(2);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByLabel('API key')).toHaveValue('');
    await expect(
      page.getByRole('heading', { name: 'External request confirmation' }),
    ).toHaveCount(0);
  });
});

test('returning user resolves a consequential decision with the scoped keyboard shortcut', async ({ seededPage }) => {
  await seededPage.goto('/integrations/adp_sample/decisions');
  await expect(
    seededPage.getByRole('heading', { name: 'Should currency_code populate price.currency?' }),
  ).toBeVisible();
  await seededPage.keyboard.press('a');
  await expect(seededPage.getByRole('status').filter({ hasText: 'Decision resolved' })).toBeVisible();
  await expect(
    seededPage.getByRole('heading', { name: 'Which source field is the durable destination SKU?' }),
  ).toBeFocused();
});

test('a rule requires confirmation and records its active-draft impact', async ({ seededPage }) => {
  await seededPage.goto('/integrations/adp_sample/context-rules');
  await expect(seededPage.getByRole('heading', { name: 'Context & Rules' })).toBeVisible();
  await seededPage
    .getByLabel('Rule text')
    .fill('Interpret supplier timestamps as America/Los_Angeles before converting to UTC.');
  await seededPage.getByRole('button', { name: 'Add rule' }).click();
  await expect(seededPage.getByRole('heading', { name: 'Confirm provider request' })).toBeVisible();
  await seededPage.getByRole('button', { name: 'Send rule to provider' }).click();
  await expect(seededPage.getByText(/Review the closed interpretation/i)).toBeVisible();
  await seededPage.getByRole('button', { name: 'Confirm interpretation' }).click();
  await expect(seededPage.getByText('Revision 2')).toBeVisible();
  await expect(seededPage.getByRole('status')).toContainText('Interpretation confirmed');
});

test('version review surfaces drift impact without mutating the approved version', async ({ seededPage }) => {
  await seededPage.goto('/integrations/adp_sample/versions');
  await expect(
    seededPage.getByRole('heading', { name: 'Versions', exact: true }),
  ).toBeVisible();
  await seededPage.locator('summary').filter({ hasText: 'Technical contract diff' }).click();
  await expect(seededPage.getByText('target.sku')).toBeVisible();
  await expect(seededPage.getByText(/required product identifier source is not confirmed/i)).toBeVisible();
  await expect(seededPage.getByText('Recommended v2.0.0')).toBeVisible();
  await expect(seededPage.getByRole('heading', { name: 'Version approval is blocked' })).toBeVisible();
  await expect(seededPage.getByRole('button', { name: /Approve version/ })).toHaveCount(0);
});

test('unsupported live and GitHub capabilities stay absent while package download remains honest', async ({ seededPage }) => {
  await seededPage.goto('/integrations/adp_sample/tests');
  await expect(seededPage.getByRole('heading', { name: 'Live verification unavailable' })).toBeVisible();
  await expect(seededPage.getByRole('button', { name: /Prepare live verification/i })).toHaveCount(0);

  await seededPage.goto('/integrations/adp_sample/export');
  await expect(seededPage.getByRole('heading', { name: 'GitHub delivery is not connected' })).toBeVisible();
  await expect(seededPage.getByRole('button', { name: /pull request/i })).toHaveCount(0);
  await expect(seededPage.getByRole('button', { name: 'Download TypeScript package' })).toBeVisible();
});

test('the test-only staging capability previews and confirms one explicit live request', async ({ page }) => {
  const fixture = await installSeededApi(page);
  await page.goto('/integrations/adp_sample/tests?capabilityFixture=staging');

  await page.getByRole('button', { name: 'Prepare live verification' }).click();
  await expect(page.getByRole('heading', { name: 'Confirm staging verification' })).toBeVisible();
  await expect(page.getByText('staging.catalogue.example.test/products/verify')).toBeVisible();
  await expect(page.getByText('POST', { exact: true })).toBeVisible();
  await expect(page.getByText('Staging catalogue test fixture')).toBeVisible();
  await expect(page.getByText(/isolated staging fixture/i)).toBeVisible();

  await page.getByRole('button', { name: 'Send staging request' }).click();
  await expect(page.getByRole('status')).toHaveText(
    'staging verification passed for the displayed request.',
  );
  await expect.poll(fixture.liveConfirmationAttempts).toBe(1);
});

test('production confirmation requires the Integration name and cancellation sends nothing', async ({ page }) => {
  const fixture = await installSeededApi(page);
  await page.goto('/integrations/adp_sample/tests?capabilityFixture=production');

  await page.getByRole('button', { name: 'Prepare live verification' }).click();
  await expect(page.getByRole('heading', { name: 'Confirm production verification' })).toBeVisible();
  await expect(page.getByText('Production changes real data')).toBeVisible();
  const send = page.getByRole('button', { name: 'Send production request' });
  await expect(send).toBeDisabled();
  await page
    .getByLabel('Type Integration name to confirm')
    .fill('Supplier catalogue to Marketplace Product');
  await expect(send).toBeEnabled();
  await page.getByRole('button', { name: 'Cancel live request' }).click();
  await expect(page.getByRole('heading', { name: 'Confirm production verification' })).toHaveCount(0);
  await expect.poll(fixture.liveConfirmationAttempts).toBe(0);
});

test('build fails closed when no usable verified provider transport exists', async ({ seededPage }) => {
  await seededPage.goto('/integrations/new/build?integrationId=adp_sample');
  await expect(seededPage.getByRole('heading', { name: 'Build the first draft' })).toBeVisible();
  await expect(seededPage.getByText(/No usable verified provider/i)).toBeVisible();
  await expect(seededPage.getByRole('button', { name: /Approve preview and build/i })).toHaveCount(0);
});

test.describe('mobile creation and decision review', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('keeps creation and exception review usable at the phone viewport', async ({ seededPage }) => {
    await seededPage.goto('/integrations/new');
    await expect(
      seededPage.getByRole('heading', { name: /What are you trying to connect/i }),
    ).toBeVisible();
    expect(
      await seededPage.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(1);

    await seededPage.goto('/integrations/adp_sample/decisions');
    await expect(
      seededPage.getByRole('heading', { name: 'Should currency_code populate price.currency?' }),
    ).toBeVisible();
    await seededPage.getByRole('button', { name: 'Open navigation' }).click();
    await expect(seededPage.getByRole('navigation', { name: 'Mobile primary' })).toBeVisible();
  });
});
