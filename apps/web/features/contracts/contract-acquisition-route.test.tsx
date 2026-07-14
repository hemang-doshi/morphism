// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

const navigation = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));

vi.mock('next/navigation', () => ({
  useRouter: () => navigation,
  useSearchParams: () => new URLSearchParams('integrationId=integration_1'),
}));

vi.mock('@/features/onboarding/components/provider-gate', () => ({
  VerifiedProviderGate: ({ children }: { children: ReactNode }) => children,
}));

import { SourceContractRoute } from './components/contract-acquisition-route';

function renderRoute(securityClient: () => Promise<{ retentionAvailable: boolean }>) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <SourceContractRoute securityClient={securityClient} />
    </QueryClientProvider>,
  );
}

describe('source contract acquisition route', () => {
  it('reports security-status failures honestly and retries instead of asserting session mode', async () => {
    const user = userEvent.setup();
    const securityClient = vi
      .fn()
      .mockRejectedValue(new Error('Security status unavailable.'));

    renderRoute(securityClient);

    expect(await screen.findByRole('alert', {}, { timeout: 3_000 })).toHaveTextContent(
      'Security status unavailable.',
    );
    expect(screen.queryByText('Unavailable in session-only security mode.')).not.toBeInTheDocument();
    securityClient.mockResolvedValue({ retentionAvailable: true });
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByLabelText('Source contract file')).toBeInTheDocument();
    expect(securityClient).toHaveBeenCalledTimes(3);
  });
});
