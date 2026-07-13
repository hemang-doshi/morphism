import '@testing-library/jest-dom/vitest';

import { render, screen } from '@testing-library/react';
import type {
  IntegrationActivityItem,
  IntegrationDetail,
  IntegrationStatus,
} from '@morphism/domain';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { IntegrationLocalNav } from './components/integration-local-nav';
import { IntegrationOverview } from './components/integration-overview';
import { readinessMessage } from './model/presentation';

const pathname = vi.hoisted(() => ({ value: '/integrations/integration_1/decisions' }));

vi.mock('next/navigation', () => ({
  usePathname: () => pathname.value,
}));

const detail: IntegrationDetail = {
  id: 'integration_1',
  name: 'Supplier catalogue',
  purpose: 'Normalize supplier products into the internal catalogue contract.',
  source: { label: 'Supplier products', kind: 'sample_json', format: 'JSON' },
  destination: { label: 'Catalogue API', kind: 'json_schema', format: 'JSON Schema' },
  status: 'needs_review',
  nextAction: 'review_decisions',
  openDecisionCount: 3,
  blockingFailureCount: 0,
  warningCount: 1,
  activeDraftVersion: '1.1',
  approvedVersion: '1.0',
  lastVerifiedAt: '2026-07-13T08:00:00.000Z',
  lastExportedAt: null,
  updatedAt: '2026-07-14T08:00:00.000Z',
  readiness: {
    status: 'needs_review',
    nextAction: 'review_decisions',
    setupComplete: true,
    buildInProgress: false,
    openDecisionCount: 3,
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

const activity: IntegrationActivityItem[] = [
  {
    id: 'audit_internal_9',
    integrationId: detail.id,
    kind: 'audit',
    title: 'Draft built',
    summary: 'Morphism built draft v1.1 after the source contract changed.',
    status: 'completed',
    createdAt: '2026-07-14T07:30:00.000Z',
  },
];

describe('Integration workspace', () => {
  beforeEach(() => {
    pathname.value = '/integrations/integration_1/decisions';
  });

  it('exposes the seven local destinations and marks the current destination', () => {
    render(<IntegrationLocalNav integrationId={detail.id} />);

    expect(
      screen.getAllByRole('link').map((link) => link.textContent),
    ).toEqual([
      'Overview',
      'Decisions',
      'Canvas',
      'Tests',
      'Context & Rules',
      'Versions',
      'Export',
    ]);
    expect(screen.getByRole('link', { name: 'Decisions' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('shows readiness, separated versions, contracts, activity, and one real next action', () => {
    render(<IntegrationOverview integration={detail} activity={activity} />);

    expect(
      screen.getByText('Morphism built the first version. Review 3 decisions before testing.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Review decisions' })).toHaveAttribute(
      'href',
      '/integrations/integration_1/decisions',
    );
    expect(screen.getByText('Supplier products')).toBeInTheDocument();
    expect(screen.getByText('Catalogue API')).toBeInTheDocument();
    expect(screen.getByText('Approved v1.0')).toBeInTheDocument();
    expect(screen.getByText('Draft v1.1')).toBeInTheDocument();
    expect(screen.getByText(activity[0]!.summary)).toBeInTheDocument();
    expect(screen.queryByText(activity[0]!.id)).not.toBeInTheDocument();
  });

  it('states the capability-backed delivery path without offering a fabricated pull request', () => {
    render(<IntegrationOverview integration={detail} activity={[]} />);

    expect(screen.getByText(/package download is available/i)).toBeInTheDocument();
    expect(screen.getByText(/github pull request creation is not connected/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /create pull request/i })).not.toBeInTheDocument();
  });
});

describe('readinessMessage', () => {
  it.each<[
    IntegrationStatus,
    Partial<Pick<IntegrationDetail, 'openDecisionCount' | 'blockingFailureCount'>>,
    string,
  ]>([
    ['drafting', {}, 'Building the first version of your Integration.'],
    [
      'needs_review',
      { openDecisionCount: 2 },
      'Morphism built the first version. Review 2 decisions before testing.',
    ],
    ['tests_failing', { blockingFailureCount: 2 }, '2 failures block approval.'],
    [
      'ready_for_live_verification',
      {},
      'Your Integration is locally verified. A live request still requires confirmation.',
    ],
    ['ready', {}, 'Integration ready.'],
    ['update_available', {}, 'A new draft is ready. v1.0 remains approved.'],
    ['archived', {}, 'This Integration is archived. Its approved versions remain unchanged.'],
  ])('uses consequential copy for %s', (status, overrides, expected) => {
    expect(readinessMessage({ ...detail, ...overrides, status })).toBe(expected);
  });
});
