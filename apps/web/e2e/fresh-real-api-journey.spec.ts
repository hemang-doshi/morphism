import { readFile } from 'node:fs/promises';

import { expect, test } from './fixtures';

const SOURCE_SAMPLE = JSON.stringify({ sku: 'SKU-001' }, null, 2);
const DESTINATION_SCHEMA = JSON.stringify(
  {
    type: 'object',
    properties: { sku: { type: 'string' } },
    required: ['sku'],
    additionalProperties: false,
  },
  null,
  2,
);

test('fresh workspace completes the real local API arc through an approved ZIP download', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const browserExternalRequests: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (
      (url.protocol === 'http:' || url.protocol === 'https:') &&
      url.hostname !== '127.0.0.1'
    ) {
      browserExternalRequests.push(request.url());
    }
  });

  await test.step('verify a session-only BYOK provider through the test-gated API transport', async () => {
    await page.goto('/integrations');
    await expect(page).toHaveURL(/\/onboarding\/provider$/);
    await page.getByLabel('API key').fill('in-process-test-key');
    await page.getByRole('button', { name: 'Advanced setup' }).click();
    await page.getByLabel('Model').fill('morphism-test-model');
    await page.getByRole('button', { name: 'Connect provider' }).click();

    await expect(
      page.getByRole('heading', { name: 'External request confirmation' }),
    ).toBeVisible();
    await expect(page.getByText('integrationDataIncluded')).toBeVisible();
    await expect(page.getByText(/openai · morphism-test-model · session/i)).toBeVisible();
    await page.getByRole('button', { name: 'Verify provider' }).click();
    await expect(page.getByRole('heading', { name: 'Provider connected' })).toBeVisible();
    await page.getByRole('link', { name: /Continue to your first integration/i }).click();
  });

  let integrationId = '';
  await test.step('describe and confirm the Integration through the real intent façade', async () => {
    await expect(
      page.getByRole('heading', { name: /What are you trying to connect/i }),
    ).toBeVisible();
    await page
      .getByRole('textbox', { name: 'Integration description', exact: true })
      .fill('Transform representative supplier JSON into our required marketplace product schema.');
    await page.getByRole('button', { name: 'Understand this integration' }).click();
    await expect(page.getByRole('heading', { name: 'Confirm provider request' })).toBeVisible();
    await page.getByRole('button', { name: 'Send description to provider' }).click();

    await expect(page).toHaveURL(/\/integrations\/new\/confirm\?integrationId=/);
    integrationId = new URL(page.url()).searchParams.get('integrationId') ?? '';
    expect(integrationId).not.toBe('');
    await expect(page.getByRole('heading', { name: /Morphism understood this as/i })).toBeVisible();
    await expect(page.getByLabel('Source label')).toHaveValue('Representative source JSON');
    await expect(page.getByLabel('Destination label')).toHaveValue('Destination JSON Schema');
    await page.getByRole('button', { name: 'Confirm and provide contracts' }).click();
  });

  await test.step('profile source JSON and save a destination JSON Schema through real persistence', async () => {
    await expect(
      page.getByRole('heading', { name: /How would you like to define the source/i }),
    ).toBeVisible();
    await page.getByRole('button', { name: /Paste representative JSON/i }).click();
    await page.getByLabel('Representative source JSON').fill(SOURCE_SAMPLE);
    await page.getByRole('button', { name: 'Profile representative JSON' }).click();
    await expect(page.getByRole('heading', { name: 'representative-source.json' })).toBeVisible({
      timeout: 30_000,
    });
    await page.getByRole('button', { name: 'Continue to destination' }).click();

    await expect(
      page.getByRole('heading', { name: /What should a valid destination look like/i }),
    ).toBeVisible();
    await page.getByLabel('Contract name').fill('Marketplace Product');
    await page.getByLabel('JSON Schema').fill(DESTINATION_SCHEMA);
    await page.getByRole('button', { name: 'Validate and save destination' }).click();
    await expect(page.getByRole('status')).toContainText('Destination contract saved');
    await page.getByRole('button', { name: 'Continue to optional context' }).click();
  });

  await test.step('build through the persisted AI task and resolve its consequential mapping', async () => {
    await expect(page.getByRole('heading', { name: 'Add context or rules' })).toBeVisible();
    await page.getByRole('button', { name: 'Skip for now' }).click();
    await expect(page.getByRole('heading', { name: 'Build the first draft' })).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Review the exact outbound boundary' }),
    ).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(/no raw values/i)).toBeVisible();
    await page.getByRole('button', { name: /Approve preview and build/i }).click();
    await expect(
      page.getByRole('heading', { name: 'Your Integration is ready for focused review.' }),
    ).toBeVisible({ timeout: 60_000 });
    await page.getByRole('button', { name: /Review consequential decisions/i }).click();

    await expect(page.getByRole('heading', { name: 'How should Morphism produce sku?' })).toBeVisible();
    await expect(page.getByText('Morphism could not determine a safe recommendation.')).toBeVisible();
    await page.getByLabel('Source field').selectOption('sku');
    await page.getByRole('button', { name: 'Choose another source' }).click();
    await expect(page.getByRole('status')).toContainText('Decision resolved');
    await expect(page.getByRole('complementary', { name: 'Decision queue' })).toContainText('0 open');
  });

  await test.step('run safe tests, publish an immutable version, and download the compiled ZIP', async () => {
    await page.goto(`/integrations/${encodeURIComponent(integrationId)}/tests`);
    await expect(page.getByRole('heading', { name: 'Local verification passed' })).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByRole('heading', { name: 'Live verification unavailable' })).toBeVisible();

    await page.goto(`/integrations/${encodeURIComponent(integrationId)}/versions`);
    const approve = page.getByRole('button', { name: 'Approve version' });
    await expect(approve).toBeEnabled({ timeout: 30_000 });
    await approve.click();
    await expect(page.getByRole('status')).toHaveText(
      'Version approved and published through the existing governance gates.',
      { timeout: 30_000 },
    );

    await page.goto(`/integrations/${encodeURIComponent(integrationId)}/export`);
    await expect(page.getByRole('heading', { name: 'Package manifest' })).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByRole('heading', { name: 'GitHub delivery is not connected' })).toBeVisible();
    const downloadEvent = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download TypeScript package' }).click();
    const download = await downloadEvent;
    expect(download.suggestedFilename()).toMatch(/^morphism-.+\.zip$/);
    const archivePath = await download.path();
    expect(archivePath).not.toBeNull();
    const archive = await readFile(archivePath!);
    expect(archive.byteLength).toBeGreaterThan(200);
    expect(archive.subarray(0, 4).toString('hex')).toBe('504b0304');
    await expect(page.getByRole('status')).toContainText('is ready in your downloads');
  });

  expect(browserExternalRequests).toEqual([]);
});
