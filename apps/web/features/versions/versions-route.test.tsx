import '@testing-library/jest-dom/vitest';

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { versionsApi } from './api/versions';
import { VersionsRoute } from './components/versions-route';
import type { VersionWorkspaceData } from './components/version-workspace';

const readyVersion: VersionWorkspaceData = {
  versions: [
    {
      id: 'draft_1',
      status: 'draft',
      semanticVersion: null,
      checksum: null,
      createdBy: 'usr_local',
      createdAt: '2026-07-14T00:00:00.000Z',
      publishedAt: null,
    },
  ],
  review: {
    draftId: 'draft_1',
    draftChecksum: 'sha256:draft-1',
    changes: [],
    recommendation: { change: 'patch', version: '1.0.1', reasons: [] },
    approvals: [],
    clarifications: [],
    quality: { tests: [], blocking: false, reconciliation: [], exceptions: [] },
  },
};

describe('VersionsRoute cache consistency', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('refreshes workspace, activity, export, versions, and library state after publication', async () => {
    const user = userEvent.setup();
    vi.spyOn(versionsApi, 'get').mockResolvedValue(readyVersion);
    vi.spyOn(versionsApi, 'session').mockResolvedValue({
      workspace: {
        id: 'org_local',
        name: 'Morphism',
        mode: 'personal',
        policy: { approval: 'self' },
      },
      actor: {
        id: 'usr_local',
        email: 'local@morphism.dev',
        displayName: 'Local owner',
        role: 'owner',
        rawDataAccess: true,
      },
    });
    vi.spyOn(versionsApi, 'approveAndPublish').mockResolvedValue(undefined);
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');

    render(
      <QueryClientProvider client={queryClient}>
        <VersionsRoute integrationId="integration_1" />
      </QueryClientProvider>,
    );

    await user.click(await screen.findByRole('button', { name: 'Approve version' }));

    await waitFor(() => {
      const keys = invalidate.mock.calls.map(([filters]) => filters?.queryKey);
      expect(keys).toEqual(expect.arrayContaining([
        ['integration', 'integration_1', 'detail'],
        ['integration', 'integration_1', 'activity'],
        ['integration', 'integration_1', 'export-manifest'],
        ['integration-versions', 'integration_1'],
        ['integrations'],
      ]));
    });
  });
});
