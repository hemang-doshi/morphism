import { expect, test } from './fixtures';
import { normalizeLocation, staticLegacyRoutes } from './helpers/legacy-routes';

const BASE_URL = process.env.MORPHISM_E2E_WEB_ORIGIN ?? 'http://127.0.0.1:3300';

for (const route of staticLegacyRoutes) {
  test(`${route.source} redirects to ${route.target} @legacy`, async ({ request }) => {
    const response = await request.get(route.source, { maxRedirects: 0 });
    expect([307, 308]).toContain(response.status());
    expect(normalizeLocation(response.headers().location ?? '', BASE_URL)).toBe(route.target);
  });
}
