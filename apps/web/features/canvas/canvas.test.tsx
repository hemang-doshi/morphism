import '@testing-library/jest-dom/vitest';

import { render, screen, within } from '@testing-library/react';
import type { IntegrationDecision, IntegrationDetail } from '@morphism/domain';
import { describe, expect, it } from 'vitest';

import { CanvasAccessibleList } from './components/canvas-accessible-list';
import { buildCanvasModel, canvasRouteState } from './model/build-canvas-model';

const integration: IntegrationDetail = {
  id: 'integration_1',
  name: 'Supplier catalogue',
  purpose: 'Normalize supplier products into the catalogue contract.',
  source: { label: 'Supplier products', kind: 'sample_json', format: 'JSON' },
  destination: { label: 'Catalogue API', kind: 'json_schema', format: 'JSON Schema' },
  status: 'needs_review',
  nextAction: 'review_decisions',
  openDecisionCount: 2,
  blockingFailureCount: 0,
  warningCount: 1,
  activeDraftVersion: '1.1',
  approvedVersion: '1.0',
  lastVerifiedAt: null,
  lastExportedAt: null,
  updatedAt: '2026-07-14T00:00:00.000Z',
  readiness: {
    status: 'needs_review',
    nextAction: 'review_decisions',
    setupComplete: true,
    buildInProgress: false,
    openDecisionCount: 2,
    blockingFailureCount: 0,
    warningCount: 1,
    hasApprovedVersion: true,
    draftHasSubstantiveChanges: true,
    liveVerificationAvailable: false,
    liveVerificationRequired: false,
    liveVerificationPassed: false,
  },
  capabilities: {
    contracts: [],
    githubPullRequest: false,
    liveVerification: false,
    packageDownload: true,
  },
};

const decision: IntegrationDecision = {
  id: 'mapping:net-amount',
  integrationId: integration.id,
  title: 'Choose the pre-tax amount',
  question: 'Does AMT include tax?',
  category: 'business_ambiguity',
  severity: 'blocking',
  status: 'open',
  recommendation: {
    id: 'net',
    label: 'Use NET_AMT',
    description: 'Map NET_AMT to pricing.netAmount.',
    recommended: true,
  },
  options: [],
  sourceRefs: [
    { path: 'NET_AMT', label: 'NET_AMT' },
    { path: 'AMT', label: 'AMT' },
  ],
  destinationRefs: [{ path: 'pricing.netAmount', label: 'pricing.netAmount' }],
  evidence: [],
  consequences: [],
  affectedArtifacts: [
    { kind: 'mapping', id: 'pricing.netAmount' },
    { kind: 'test', id: 'price-fixture' },
  ],
  canPromoteToRule: true,
};

const riskDecision: IntegrationDecision = {
  ...decision,
  id: 'mapping:status',
  title: 'Protect missing product status',
  question: 'Should missing status values disable products?',
  category: 'risk',
  severity: 'warning',
  sourceRefs: [{ path: 'STATUS', label: 'STATUS' }],
  destinationRefs: [{ path: 'active', label: 'active' }],
  affectedArtifacts: [
    { kind: 'rule', id: 'status-fallback' },
    { kind: 'code', id: 'extensions/status.ts' },
  ],
};

describe('buildCanvasModel', () => {
  it('gives request errors precedence over an absent model', () => {
    expect(canvasRouteState({ pending: false, error: true, hasModel: false })).toBe('error');
    expect(canvasRouteState({ pending: true, error: false, hasModel: false })).toBe('loading');
    expect(canvasRouteState({ pending: false, error: false, hasModel: true })).toBe('ready');
  });

  it('builds a stable source → compiler → destination model from shared Integration decisions', () => {
    const model = buildCanvasModel(
      { integration, decisions: [decision, riskDecision] },
      { filter: 'all', grouping: 'comfortable', query: '' },
    );
    const repeated = buildCanvasModel(
      { integration, decisions: [decision, riskDecision] },
      { filter: 'all', grouping: 'comfortable', query: '' },
    );

    expect(model.nodes.map((node) => [node.type, node.data.label])).toEqual(
      expect.arrayContaining([
        ['sourceContract', 'Supplier products'],
        ['compiler', 'Morphism compiler'],
        ['destinationContract', 'Catalogue API'],
      ]),
    );
    expect(model.rows.map((row) => row.decisionId)).toEqual([decision.id, riskDecision.id]);
    expect(model.edges.some((edge) => edge.data.status === 'open')).toBe(true);
    expect(model).toEqual(repeated);
  });

  it('changes path state when the shared decision becomes resolved', () => {
    const open = buildCanvasModel(
      { integration, decisions: [decision] },
      { filter: 'all', grouping: 'comfortable', query: '' },
    );
    const resolved = buildCanvasModel(
      { integration, decisions: [{ ...decision, status: 'resolved' }] },
      { filter: 'all', grouping: 'comfortable', query: '' },
    );

    expect(open.edges.every((edge) => edge.data.status === 'open')).toBe(true);
    expect(resolved.edges.every((edge) => edge.data.status === 'verified')).toBe(true);
  });

  it('uses the same decision data for field search and expert filters', () => {
    const state = { integration, decisions: [decision, riskDecision] };

    expect(
      buildCanvasModel(state, { filter: 'all', grouping: 'comfortable', query: 'NET_AMT' }).rows
        .map((row) => row.decisionId),
    ).toEqual([decision.id]);
    expect(
      buildCanvasModel(state, { filter: 'risks', grouping: 'comfortable', query: '' }).rows.map(
        (row) => row.decisionId,
      ),
    ).toEqual([riskDecision.id]);
    expect(
      buildCanvasModel(state, { filter: 'rules', grouping: 'comfortable', query: '' }).rows.map(
        (row) => row.decisionId,
      ),
    ).toEqual([riskDecision.id]);
    expect(
      buildCanvasModel(state, { filter: 'custom_logic', grouping: 'comfortable', query: '' }).rows.map(
        (row) => row.decisionId,
      ),
    ).toEqual([riskDecision.id]);
  });

  it('groups a canonical 500×500 relationship without materializing a Cartesian graph', () => {
    const largeDecision: IntegrationDecision = {
      ...decision,
      sourceRefs: Array.from({ length: 500 }, (_, index) => ({
        path: `source.field_${index}`,
        label: `source.field_${index}`,
      })),
      destinationRefs: Array.from({ length: 500 }, (_, index) => ({
        path: `destination.field_${index}`,
        label: `destination.field_${index}`,
      })),
    };
    const startedAt = performance.now();
    const model = buildCanvasModel(
      { integration, decisions: [largeDecision] },
      { filter: 'all', grouping: 'compact', query: '' },
    );
    const duration = performance.now() - startedAt;

    expect(model.nodes.length).toBeLessThan(40);
    expect(model.edges.length).toBeLessThan(40);
    expect(model.rows[0]?.sourceFields).toHaveLength(500);
    expect(model.rows[0]?.destinationFields).toHaveLength(500);
    expect(duration).toBeLessThan(200);
  });

  it('spaces field groups by their rendered content and makes the canvas nodes draggable', () => {
    const decisions = Array.from({ length: 25 }, (_, index) => ({
      ...decision,
      id: `mapping:field-${index}`,
      sourceRefs: [{ path: `source.field_${index}`, label: `source.field_${index}` }],
      destinationRefs: [
        { path: `destination.field_${index}`, label: `destination.field_${index}` },
      ],
    }));
    const model = buildCanvasModel(
      { integration, decisions },
      { filter: 'all', grouping: 'comfortable', query: '' },
    );
    const sourceGroups = model.nodes.filter((node) => node.data.kind === 'source-group');

    expect(model.nodes.every((node) => node.draggable)).toBe(true);
    expect(sourceGroups).toHaveLength(3);
    expect(sourceGroups[1]!.position.y - sourceGroups[0]!.position.y).toBeGreaterThanOrEqual(330);
    expect(sourceGroups[2]!.position.y - sourceGroups[1]!.position.y).toBeGreaterThanOrEqual(330);
  });
});

describe('CanvasAccessibleList', () => {
  it('always provides semantic parity and routes each ambiguity to the shared Decisions surface', () => {
    const model = buildCanvasModel(
      { integration, decisions: [decision, riskDecision] },
      { filter: 'all', grouping: 'comfortable', query: '' },
    );
    render(<CanvasAccessibleList integrationId={integration.id} rows={model.rows} />);

    const table = screen.getByRole('table', { name: 'Source to destination relationships' });
    const scroller = screen.getByRole('region', {
      name: 'Scrollable source to destination relationships',
    });
    expect(scroller).toHaveAttribute('tabindex', '0');
    expect(within(table).getAllByRole('row')).toHaveLength(3);
    expect(within(table).getByText('NET_AMT, AMT')).toBeInTheDocument();
    expect(within(table).getByText('pricing.netAmount')).toBeInTheDocument();
    expect(
      within(table).getByRole('link', { name: `Open ${decision.title} in Decisions` }),
    ).toHaveAttribute(
      'href',
      '/integrations/integration_1/decisions?decision=mapping%3Anet-amount',
    );
  });
});
