import '@testing-library/jest-dom/vitest';

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { IntegrationSummary } from '@morphism/domain';
import { describe, expect, it } from 'vitest';

import { IntegrationList } from './components/integration-list';
import { IntegrationFilterBar } from './components/integration-filter-bar';
import { filterIntegrations } from './model/library';

const base: Omit<IntegrationSummary, 'id' | 'name' | 'status' | 'nextAction'> = {
  purpose: 'Normalize supplier products into the catalogue contract.',
  source: { label: 'Supplier API', kind: 'sample_json', format: 'JSON' },
  destination: { label: 'Catalogue API', kind: 'json_schema', format: 'JSON Schema' },
  openDecisionCount: 0,
  blockingFailureCount: 0,
  warningCount: 0,
  activeDraftVersion: '0.2.0',
  approvedVersion: null,
  lastVerifiedAt: null,
  lastExportedAt: null,
  updatedAt: '2026-07-13T16:30:00.000Z',
};

const integrations: IntegrationSummary[] = [
  { ...base, id: 'draft', name: 'Draft supplier import', status: 'drafting', nextAction: 'continue_setup' },
  {
    ...base,
    id: 'review',
    name: 'Product catalogue',
    status: 'needs_review',
    nextAction: 'review_decisions',
    openDecisionCount: 3,
  },
  {
    ...base,
    id: 'tests',
    name: 'Order normalization',
    status: 'tests_failing',
    nextAction: 'resolve_tests',
    blockingFailureCount: 2,
  },
  {
    ...base,
    id: 'live',
    name: 'Warehouse sync',
    status: 'ready_for_live_verification',
    nextAction: 'run_live_verification',
  },
  {
    ...base,
    id: 'update',
    name: 'Returns feed',
    status: 'update_available',
    nextAction: 'review_update',
    approvedVersion: '1.4.0',
  },
  {
    ...base,
    id: 'approve',
    name: 'Ready draft',
    status: 'ready',
    nextAction: 'approve_version',
  },
  {
    ...base,
    id: 'download',
    name: 'Published catalogue',
    status: 'ready',
    nextAction: 'download_package',
    approvedVersion: '2.0.0',
  },
  {
    ...base,
    id: 'archived',
    name: 'Legacy partner feed',
    status: 'archived',
    nextAction: 'open',
  },
];

describe('Integration library', () => {
  it('shows exactly one status-driven primary action for each Integration', () => {
    render(<IntegrationList integrations={integrations} />);

    for (const action of [
      'Continue setup',
      'Review decisions',
      'Resolve failures',
      'Verify live',
      'Review update',
      'Approve version',
      'Download package',
      'Open integration',
    ]) {
      expect(screen.getByRole('link', { name: action })).toBeInTheDocument();
    }
    expect(screen.getAllByRole('listitem')).toHaveLength(integrations.length);
  });

  it('supports a keyboard-reachable overflow menu without competing primary actions', async () => {
    const user = userEvent.setup();
    render(<IntegrationList integrations={[integrations[1]!]} />);

    await user.tab();
    expect(screen.getByRole('link', { name: 'Product catalogue' })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('link', { name: 'Review decisions' })).toHaveFocus();
    await user.tab();
    await user.keyboard('{Enter}');

    expect(screen.getByRole('menuitem', { name: 'Open overview' })).toBeVisible();
    expect(screen.getByRole('menuitem', { name: 'Archive integration' })).toBeVisible();
  });

  it('filters by URL-addressable status groups and source/destination search', () => {
    expect(filterIntegrations(integrations, { status: 'attention', query: '' }).map((item) => item.id)).toEqual([
      'review',
      'tests',
      'live',
    ]);
    expect(filterIntegrations(integrations, { status: 'updates', query: '' }).map((item) => item.id)).toEqual([
      'update',
    ]);
    expect(filterIntegrations(integrations, { status: 'all', query: 'catalogue api' })).toHaveLength(8);
    expect(filterIntegrations(integrations, { status: 'archived', query: 'legacy' })).toHaveLength(1);
  });

  it('renders a useful filtered empty state', () => {
    render(<IntegrationList integrations={[]} filtered />);
    expect(screen.getByText('No Integrations match these filters.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Clear filters' })).toHaveAttribute('href', '/integrations');
  });

  it('keeps status and search state in shareable URLs', () => {
    render(<IntegrationFilterBar active="attention" query="supplier" />);

    expect(screen.getByRole('link', { name: 'Needs attention' })).toHaveAttribute(
      'href',
      '/integrations?status=attention&query=supplier',
    );
    expect(screen.getByRole('link', { name: 'Ready' })).toHaveAttribute(
      'href',
      '/integrations?status=ready&query=supplier',
    );
    expect(screen.getByRole('searchbox')).toHaveValue('supplier');
  });
});
