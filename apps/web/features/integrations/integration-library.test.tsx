import '@testing-library/jest-dom/vitest';

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { IntegrationSummary } from '@morphism/domain';
import { describe, expect, it, vi } from 'vitest';

import { IntegrationList } from './components/integration-list';
import { IntegrationFilterBar } from './components/integration-filter-bar';
import { filterIntegrations, integrationLibraryRedirect } from './model/library';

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
    const onArchive = vi.fn().mockResolvedValue(undefined);
    render(<IntegrationList integrations={[integrations[1]!]} onArchive={onArchive} />);

    await user.tab();
    expect(screen.getByRole('link', { name: 'Product catalogue' })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('link', { name: 'Review decisions' })).toHaveFocus();
    await user.tab();
    const trigger = screen.getByRole('button', { name: 'More integration actions' });
    expect(trigger).toHaveFocus();
    await user.keyboard('{Enter}');

    const openOverview = screen.getByRole('menuitem', { name: 'Open overview' });
    const archive = screen.getByRole('menuitem', { name: 'Archive integration' });
    expect(openOverview).toBeVisible();
    expect(openOverview).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(archive).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();

    await user.keyboard('{Enter}{ArrowDown}{Enter}');
    expect(onArchive).toHaveBeenCalledWith('review', true);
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

  it('starts creation only for a truly empty workspace, not an empty Collection scope', () => {
    expect(
      integrationLibraryRedirect({ providerConfigured: false, integrationCount: 0 }),
    ).toBe('/onboarding/provider');
    expect(
      integrationLibraryRedirect({ providerConfigured: true, integrationCount: 0 }),
    ).toBe('/integrations/new');
    expect(
      integrationLibraryRedirect({ providerConfigured: true, integrationCount: 4 }),
    ).toBeNull();
  });

  it('renders a useful filtered empty state', () => {
    const { container } = render(<IntegrationList integrations={[]} filtered />);
    expect(screen.getByText('No Integrations match these filters.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Clear filters' })).toHaveAttribute('href', '/integrations');
    expect(screen.queryByText('∅')).not.toBeInTheDocument();
    expect(container.querySelector('svg')).toBeInTheDocument();
  });

  it('keeps status and search state in shareable URLs', () => {
    render(
      <IntegrationFilterBar
        active="attention"
        collection="prj_legacy"
        query="supplier"
      />,
    );

    expect(screen.getByRole('link', { name: 'Needs attention' })).toHaveAttribute(
      'href',
      '/integrations?status=attention&query=supplier&collection=prj_legacy',
    );
    expect(screen.getByRole('link', { name: 'Ready' })).toHaveAttribute(
      'href',
      '/integrations?status=ready&query=supplier&collection=prj_legacy',
    );
    expect(screen.getByRole('searchbox')).toHaveValue('supplier');
    expect(screen.getByDisplayValue('prj_legacy')).toHaveAttribute('name', 'collection');
  });
});
