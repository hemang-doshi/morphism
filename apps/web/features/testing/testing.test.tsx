import '@testing-library/jest-dom/vitest';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ExternalCallPreview } from '@morphism/domain';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const routeMocks = vi.hoisted(() => ({
  confirmLiveVerification: vi.fn(),
  currentSafeTests: vi.fn(),
  integrationName: vi.fn(),
  previewLiveVerification: vi.fn(),
  runSafeTests: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock('./api/testing', () => ({
  testingApi: routeMocks,
}));

import { LiveCallGuardDialog } from './components/live-call-guard-dialog';
import { LiveVerificationPanel } from './components/live-verification-panel';
import { TestReadinessSummary, type SafeTestResult } from './components/test-readiness-summary';
import { TestsRoute } from './components/tests-route';

const tests: SafeTestResult[] = [
  { id: 'schema', name: 'Destination schema', group: 'Contract integrity', status: 'passed', blocking: true, detail: 'All required fields are defined.' },
  { id: 'mapping', name: 'Mapping completeness', group: 'Mapping safety', status: 'failed', blocking: true, detail: 'pricing.currency is unmapped.' },
  { id: 'warning', name: 'Identifier uniqueness', group: 'Data quality', status: 'warning', blocking: false, detail: 'One sample identifier repeats.' },
];

const preview: ExternalCallPreview = {
  environment: 'staging',
  method: 'POST',
  endpoint: 'https://staging.example.test/products',
  payload: { sku: '[masked]', title: '[masked]' },
  credentialLabel: 'Staging catalogue · service account',
  credentialStorage: 'encrypted',
  sideEffect: 'Creates one disposable test product in staging.',
  confirmationToken: 'token',
  expiresAt: '2026-07-14T00:02:00.000Z',
};

const currentVerification = {
  contractChecksum: `sha256:${'a'.repeat(64)}`,
  completedAt: '2026-07-14T00:00:01.000Z',
  status: 'passed' as const,
  tests: [tests[0]!],
};

function renderRoute() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <TestsRoute integrationId="integration_1" />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  routeMocks.currentSafeTests.mockResolvedValue(currentVerification);
  routeMocks.runSafeTests.mockResolvedValue(currentVerification);
});

describe('automatic Tests workspace', () => {
  it('loads current evidence with GET and starts no verification on mount', async () => {
    renderRoute();

    expect(screen.getByRole('status')).toHaveTextContent('Loading current safe test results');
    expect(await screen.findByText('Local verification passed')).toBeInTheDocument();
    expect(routeMocks.currentSafeTests).toHaveBeenCalledWith(
      'integration_1',
      expect.any(AbortSignal),
    );
    expect(routeMocks.runSafeTests).not.toHaveBeenCalled();
  });

  it('runs safe tests only after an explicit action and never retries the mutation', async () => {
    const user = userEvent.setup();
    routeMocks.runSafeTests.mockRejectedValue(new Error('Verification worker unavailable.'));
    renderRoute();

    await screen.findByText('Local verification passed');
    await user.click(screen.getByRole('button', { name: 'Run safe tests again' }));

    expect(await screen.findByRole('heading', { name: 'Safe tests could not run' })).toBeInTheDocument();
    await waitFor(() => expect(routeMocks.runSafeTests).toHaveBeenCalledTimes(1));
  });

  it('offers a deliberate first run when no evidence exists for the active checksum', async () => {
    const user = userEvent.setup();
    routeMocks.currentSafeTests.mockResolvedValue(null);
    renderRoute();

    expect(await screen.findByRole('heading', { name: 'No current test run' })).toBeInTheDocument();
    expect(routeMocks.runSafeTests).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Run safe tests' }));
    await waitFor(() => expect(routeMocks.runSafeTests).toHaveBeenCalledTimes(1));
  });

  it('collapses passing groups and opens blocking failures by default', () => {
    render(<TestReadinessSummary tests={tests} stale={false} />);
    expect(screen.getByText('1 blocking failure')).toBeInTheDocument();
    expect(screen.getByText('pricing.currency is unmapped.')).toBeVisible();
    expect(screen.getByText('All required fields are defined.')).not.toBeVisible();
    expect(screen.getByText('One sample identifier repeats.')).toBeVisible();
  });

  it('is honest when no live connector exists', () => {
    render(<LiveVerificationPanel capability={null} />);
    expect(screen.getByText(/No business API connection is configured/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /verify live/i })).not.toBeInTheDocument();
  });

  it('makes the capability-backed live preparation action explicit', async () => {
    const user = userEvent.setup();
    const onPrepare = vi.fn();
    render(
      <LiveVerificationPanel
        capability={{ connectionLabel: 'Staging catalogue', environments: ['staging'] }}
        onPrepare={onPrepare}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Prepare live verification' }));
    expect(onPrepare).toHaveBeenCalledWith('staging');
  });

  it('shows the exact staging request before allowing a live call', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    render(<LiveCallGuardDialog integrationName="Supplier catalogue" preview={preview} onConfirm={onConfirm} onCancel={() => undefined} />);
    expect(screen.getByText('staging')).toBeInTheDocument();
    expect(screen.getByText('https://staging.example.test/products')).toBeInTheDocument();
    expect(screen.getByText(/\[masked\]/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Send staging request' }));
    expect(onConfirm).toHaveBeenCalledWith('token');
  });

  it('requires stronger typed confirmation for production and supports cancellation', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(<LiveCallGuardDialog integrationName="Supplier catalogue" preview={{ ...preview, environment: 'production' }} onConfirm={onConfirm} onCancel={onCancel} />);
    expect(screen.getByRole('button', { name: 'Send production request' })).toBeDisabled();
    await user.type(screen.getByLabelText('Type Integration name to confirm'), 'Supplier catalogue');
    expect(screen.getByRole('button', { name: 'Send production request' })).toBeEnabled();
    await user.click(screen.getByRole('button', { name: 'Cancel live request' }));
    expect(onCancel).toHaveBeenCalledOnce();
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
