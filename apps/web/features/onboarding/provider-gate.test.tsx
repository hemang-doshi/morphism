// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  replace: vi.fn(),
  status: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  usePathname: () => '/integrations/new/build',
  useRouter: () => ({ replace: mocks.replace }),
  useSearchParams: () => new URLSearchParams('integrationId=integration_1'),
}));

vi.mock('@/features/integrations/api/integrations', () => ({
  integrationQueryKeys: { onboarding: ['onboarding', 'status'] },
  integrationsApi: { onboardingStatus: mocks.status },
}));

import { VerifiedProviderGate } from './components/provider-gate';

function renderGate(children: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <VerifiedProviderGate>{children}</VerifiedProviderGate>
    </QueryClientProvider>,
  );
}

describe('VerifiedProviderGate recovery', () => {
  it('preserves the interrupted local path when session-only provider state is lost', async () => {
    mocks.status.mockResolvedValue({ providerConfigured: false });

    renderGate(<p>Protected build</p>);

    await waitFor(() => {
      expect(mocks.replace).toHaveBeenCalledWith(
        '/onboarding/provider?next=%2Fintegrations%2Fnew%2Fbuild%3FintegrationId%3Dintegration_1',
      );
    });
  });
});
