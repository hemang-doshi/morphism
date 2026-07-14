// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import type { IntegrationCreationDraft } from '@morphism/domain';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const navigation = vi.hoisted(() => ({
  integrationId: 'integration_1',
  push: vi.fn(),
  replace: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: navigation.push, replace: navigation.replace }),
  useSearchParams: () =>
    new URLSearchParams(`integrationId=${encodeURIComponent(navigation.integrationId)}`),
}));

vi.mock('./components/provider-gate', () => ({
  VerifiedProviderGate: ({ children }: { children: ReactNode }) => children,
}));

import { creationDraftApi } from './api/creation-draft';
import { IntentRoute } from './components/intent-route';

const draft: IntegrationCreationDraft = {
  id: 'draft_1',
  goal: 'Normalize supplier catalogue rows into our product contract.',
  sourceDescriptor: null,
  destinationDescriptor: null,
  sourceArtifactId: null,
  targetSchemaId: null,
  contextRules: [],
  currentStep: 'intent',
  createdIntegrationId: 'integration_1',
  updatedAt: '2026-07-14T00:00:00.000Z',
};

function renderRoute() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <IntentRoute />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  vi.restoreAllMocks();
  navigation.push.mockReset();
  navigation.replace.mockReset();
});

describe('recoverable Integration intent route', () => {
  it('loads the existing creation draft and restores its saved goal', async () => {
    const get = vi.spyOn(creationDraftApi, 'get').mockResolvedValue(draft);

    renderRoute();

    expect(await screen.findByLabelText('Integration description')).toHaveValue(draft.goal);
    expect(screen.getByText('Local workspace')).toBeInTheDocument();
    expect(screen.queryByText('Draft saved locally')).not.toBeInTheDocument();
    expect(get).toHaveBeenCalledWith('integration_1', expect.anything());
    expect(navigation.replace).not.toHaveBeenCalled();
  });

  it('continues a recovered draft at its persisted step', async () => {
    vi.spyOn(creationDraftApi, 'get').mockResolvedValue({
      ...draft,
      currentStep: 'destination',
    });

    renderRoute();

    await waitFor(() => {
      expect(navigation.replace).toHaveBeenCalledWith(
        '/integrations/new/destination?integrationId=integration_1',
      );
    });
  });
});
