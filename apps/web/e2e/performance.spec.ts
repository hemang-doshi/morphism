import type { Page, Route } from '@playwright/test';

import { expect, test } from './fixtures';

const API_ORIGIN = process.env.MORPHISM_E2E_API_ORIGIN ?? 'http://127.0.0.1:4400';
const INTEGRATION_ID = 'adp_sample';
const FIXED_TIME = '2026-07-14T08:30:00.000Z';
const NEXT_TIME = '2026-07-14T09:15:00.000Z';

const responseHeaders = {
  'access-control-allow-credentials': 'true',
  'access-control-allow-origin':
    process.env.MORPHISM_E2E_WEB_ORIGIN ?? 'http://127.0.0.1:3300',
  'content-type': 'application/json; charset=utf-8',
};

function isApiPath(url: URL, path: string) {
  return url.origin === API_ORIGIN && url.pathname === `/api/v1${path}`;
}

async function respond(route: Route, body: unknown) {
  await route.fulfill({
    status: 200,
    headers: responseHeaders,
    body: JSON.stringify(body),
  });
}

function integrationFixture(index: number) {
  const number = String(index).padStart(4, '0');
  return {
    id: `adp_perf_${number}`,
    name: `Partner ${number} to Commerce Product`,
    purpose: `Normalize partner ${number} catalogue rows for the commerce contract.`,
    source: { label: `Partner ${number} catalogue`, kind: 'file', format: 'CSV' },
    destination: {
      label: 'Commerce Product',
      kind: 'json_schema',
      format: 'JSON Schema',
    },
    status: 'needs_review',
    nextAction: 'review_decisions',
    openDecisionCount: 2,
    blockingFailureCount: 0,
    warningCount: 1,
    activeDraftVersion: '1.1.0-draft',
    approvedVersion: '1.0.0',
    lastVerifiedAt: FIXED_TIME,
    lastExportedAt: null,
    updatedAt: NEXT_TIME,
  };
}

function decisionFixture(index: number, category = index % 5 === 0 ? 'risk' : 'semantic_conflict') {
  const number = String(index).padStart(4, '0');
  return {
    id: `mapping:field_${number}`,
    integrationId: INTEGRATION_ID,
    title: `Review field ${number}`,
    question: `Should source_${number} populate destination_${number}?`,
    category,
    severity: category === 'risk' ? 'warning' : 'blocking',
    status: 'open',
    recommendation: {
      id: 'accept',
      label: 'Accept recommendation',
      description: 'Use the compatible direct mapping.',
      recommended: true,
    },
    options: [
      {
        id: 'accept',
        label: 'Accept recommendation',
        description: 'Use the compatible direct mapping.',
        recommended: true,
      },
      {
        id: 'defer',
        label: 'Keep unresolved',
        description: 'Keep this path open for review.',
        recommended: false,
      },
    ],
    sourceRefs: [{ path: `source_${number}`, label: `source_${number}` }],
    destinationRefs: [
      { path: `destination_${number}`, label: `destination_${number}` },
    ],
    evidence: [{ label: 'Compatible types', value: 'string → string' }],
    consequences: [
      { optionId: 'accept', description: 'The active draft mapping changes.' },
      { optionId: 'defer', description: 'Version approval remains blocked.' },
    ],
    affectedArtifacts: [{ kind: 'mapping', id: `map_${number}` }],
    canPromoteToRule: false,
  };
}

async function routeIntegrations(page: Page, integrations: unknown[]) {
  await page.route(
    (url) => isApiPath(url, '/integrations'),
    async (route) => respond(route, integrations),
  );
}

async function routeDecisions(page: Page, decisions: unknown[]) {
  await page.route(
    (url) => isApiPath(url, `/integrations/${INTEGRATION_ID}/decisions`),
    async (route) =>
      respond(route, {
        items: decisions,
        draftChecksum: `sha256:${'d'.repeat(64)}`,
      }),
  );
}

test('decision queue filter paints within 200 ms for 500 consequential decisions', async ({
  seededPage,
}, testInfo) => {
  const decisions = Array.from({ length: 500 }, (_, index) => decisionFixture(index));
  await routeDecisions(seededPage, decisions);
  await seededPage.goto(`/integrations/${INTEGRATION_ID}/decisions`);

  const queue = seededPage.getByRole('list', { name: 'Integration decisions' });
  await expect(queue.getByRole('listitem')).toHaveCount(500);

  const riskFilter = seededPage.getByRole('button', { name: 'Risk', exact: true });
  const latencyMs = await riskFilter.evaluate((button) => {
    const decisionQueue = document.querySelector('[aria-label="Integration decisions"]');
    if (!decisionQueue) throw new Error('The decision queue was not rendered.');

    return new Promise<number>((resolve, reject) => {
      const startedAt = performance.now();
      const timeout = window.setTimeout(() => {
        observer.disconnect();
        reject(new Error('The risk filter did not settle within five seconds.'));
      }, 5_000);
      const finishWhenPainted = () => {
        const pressed = button.getAttribute('aria-pressed') === 'true';
        const itemCount = decisionQueue.querySelectorAll(':scope > li').length;
        if (!pressed || itemCount !== 100) return;
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            window.clearTimeout(timeout);
            observer.disconnect();
            resolve(performance.now() - startedAt);
          });
        });
      };
      const observer = new MutationObserver(finishWhenPainted);
      observer.observe(decisionQueue, { childList: true, subtree: true });
      observer.observe(button, { attributes: true, attributeFilter: ['aria-pressed'] });
      (button as HTMLButtonElement).click();
      finishWhenPainted();
    });
  });

  await expect(riskFilter).toHaveAttribute('aria-pressed', 'true');
  await expect(queue.getByRole('listitem')).toHaveCount(100);
  expect(latencyMs).toBeLessThan(200);
  await testInfo.attach('queue-filter-performance.json', {
    body: JSON.stringify({ fixtureDecisions: 500, visibleRisks: 100, latencyMs }, null, 2),
    contentType: 'application/json',
  });
});

test('the Integration library remains searchable and operable with 500 rows', async ({
  seededPage,
}, testInfo) => {
  const integrations = Array.from({ length: 500 }, (_, index) => integrationFixture(index));
  await routeIntegrations(seededPage, integrations);
  await seededPage.goto('/integrations');

  const list = seededPage.getByRole('list', { name: 'Integrations' });
  await expect(list.getByRole('listitem')).toHaveCount(500);

  const lastIntegration = list.getByRole('listitem').last();
  await lastIntegration.scrollIntoViewIfNeeded();
  await expect(
    lastIntegration.getByRole('link', { name: 'Partner 0499 to Commerce Product' }),
  ).toBeVisible();
  await expect(
    lastIntegration.getByRole('link', { name: 'Review decisions', exact: true }),
  ).toHaveAttribute('href', '/integrations/adp_perf_0499/decisions');

  const search = seededPage.getByRole('search').getByLabel('Search Integrations');
  await search.fill('Partner 0499');
  await search.press('Enter');
  await expect(seededPage).toHaveURL(/\/integrations\?query=Partner(?:\+|%20)0499$/);
  await expect(list.getByRole('listitem')).toHaveCount(1);
  await expect(
    list.getByRole('link', { name: 'Partner 0499 to Commerce Product' }),
  ).toBeVisible();

  await testInfo.attach('integration-library-performance.json', {
    body: JSON.stringify(
      {
        fixtureIntegrations: 500,
        exercised: ['full list render', 'last-row scroll', 'primary action', 'unique search'],
        filteredRows: 1,
      },
      null,
      2,
    ),
    contentType: 'application/json',
  });
});

test('the Canvas groups a 500×500 relationship into a bounded graph with semantic parity', async ({
  seededPage,
}, testInfo) => {
  const decision = decisionFixture(0, 'risk');
  decision.sourceRefs = Array.from({ length: 500 }, (_, index) => ({
    path: `source_${String(index).padStart(3, '0')}`,
    label: `source_${String(index).padStart(3, '0')}`,
  }));
  decision.destinationRefs = Array.from({ length: 500 }, (_, index) => ({
    path: `destination_${String(index).padStart(3, '0')}`,
    label: `destination_${String(index).padStart(3, '0')}`,
  }));
  await routeDecisions(seededPage, [decision]);
  await seededPage.goto(`/integrations/${INTEGRATION_ID}/canvas`);

  await expect(
    seededPage.getByRole('heading', { name: 'Source → Destination canvas' }),
  ).toBeVisible();
  await seededPage.getByRole('button', { name: 'Compact', exact: true }).click();
  await seededPage.getByRole('button', { name: 'Fit view' }).click();

  const relationshipTable = seededPage.getByRole('table', {
    name: 'Source to destination relationships',
  });
  const relationship = relationshipTable.getByRole('row').nth(1);
  await expect(relationship).toContainText('source_000');
  await expect(relationship).toContainText('source_499');
  await expect(relationship).toContainText('destination_000');
  await expect(relationship).toContainText('destination_499');

  const graph = seededPage.locator('.react-flow');
  await expect(graph.locator('.react-flow__node')).toHaveCount(29);
  await expect(graph.locator('.react-flow__edge')).toHaveCount(26);
  await expect(
    graph.locator('[aria-label="Source field group 13, 20 fields"]'),
  ).toHaveCount(1);
  await expect(
    graph.locator('[aria-label="Destination field group 13, 20 fields"]'),
  ).toHaveCount(1);

  await testInfo.attach('canvas-grouping-performance.json', {
    body: JSON.stringify(
      {
        sourceFields: 500,
        destinationFields: 500,
        relationships: 1,
        graphNodes: 29,
        graphEdges: 26,
        semanticRows: 1,
      },
      null,
      2,
    ),
    contentType: 'application/json',
  });
});
