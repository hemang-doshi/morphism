import '@testing-library/jest-dom/vitest';

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { IntegrationDecision } from '@morphism/domain';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { decisionsClient } from './api/decisions';
import { DecisionsRoute } from './components/decisions-route';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const decision: IntegrationDecision = {
  id: 'mapping:sku',
  integrationId: 'integration_1',
  title: 'Confirm the SKU mapping',
  question: 'Should supplier_sku map to sku?',
  category: 'business_ambiguity',
  severity: 'blocking',
  status: 'open',
  recommendation: {
    id: 'accept',
    label: 'Use supplier_sku',
    description: 'Map supplier_sku to sku.',
    recommended: true,
  },
  options: [
    {
      id: 'accept',
      label: 'Use supplier_sku',
      description: 'Map supplier_sku to sku.',
      recommended: true,
    },
  ],
  sourceRefs: [{ path: 'supplier_sku', label: 'supplier_sku' }],
  destinationRefs: [{ path: 'sku', label: 'sku' }],
  evidence: [],
  consequences: [{ optionId: 'accept', description: 'The mapping becomes part of the draft.' }],
  affectedArtifacts: [{ kind: 'mapping', id: 'sku' }],
  canPromoteToRule: false,
};

describe('DecisionsRoute cache consistency', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('keeps the resolved decision cache stable while invalidating every related Integration view', async () => {
    const user = userEvent.setup();
    const list = vi
      .spyOn(decisionsClient, 'list')
      .mockResolvedValueOnce({
        decisions: [decision],
        draftChecksum: 'sha256:draft-1',
      })
      .mockResolvedValue({ decisions: [], draftChecksum: 'sha256:draft-2' });
    vi.spyOn(decisionsClient, 'resolve').mockResolvedValue({
      applied: true,
      decision: { ...decision, status: 'resolved' },
      draftChecksum: 'sha256:draft-2',
    });
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');

    render(
      <QueryClientProvider client={queryClient}>
        <DecisionsRoute integrationId="integration_1" />
      </QueryClientProvider>,
    );

    await user.click(await screen.findByRole('button', { name: 'Accept recommendation' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Decision resolved');
    await waitFor(() => {
      const keys = invalidate.mock.calls.map(([filters]) => filters?.queryKey);
      expect(keys).toEqual(expect.arrayContaining([
        ['integration', 'integration_1', 'detail'],
        ['integration-tests', 'integration_1'],
        ['integration-rules', 'integration_1'],
        ['integration-versions', 'integration_1'],
        ['integration', 'integration_1', 'export-manifest'],
      ]));
      expect(keys).not.toContainEqual(['integration', 'integration_1', 'decisions']);
    });
    expect(list).toHaveBeenCalledTimes(1);
  });
});
