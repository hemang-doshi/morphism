import { expect, test } from './fixtures';
import { normalizeLocation, staticLegacyRoutes } from './helpers/legacy-routes';

const BASE_URL = 'http://127.0.0.1:3000';

for (const route of staticLegacyRoutes) {
  test(`${route.source} redirects to ${route.target} @legacy`, async ({ request }) => {
    const response = await request.get(route.source, { maxRedirects: 0 });
    expect([307, 308]).toContain(response.status());
    expect(normalizeLocation(response.headers().location ?? '', BASE_URL)).toBe(route.target);
  });
}

test('setup redirect is data-dependent and remains on the Integration surface @legacy', async ({ request }) => {
  const response = await request.get('/adapters/adp_sample/setup', { maxRedirects: 0 });
  expect([307, 308]).toContain(response.status());

  const target = normalizeLocation(response.headers().location ?? '', BASE_URL);
  const isIntegrationOverview = target === '/integrations/adp_sample';
  const isRecoverableCreationStep =
    target.startsWith('/integrations/new/') && new URL(target, BASE_URL).searchParams.get('draft') === 'adp_sample';

  expect(isIntegrationOverview || isRecoverableCreationStep).toBe(true);
});
