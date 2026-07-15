import '@testing-library/jest-dom/vitest';

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { PropsWithChildren } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { BuildRoute } from './components/build-route';
import type { BuildTask } from './components/build-progress';

const buildMocks = vi.hoisted(() => ({
  cancel: vi.fn(),
  current: vi.fn(),
  finalize: vi.fn(),
  poll: vi.fn(),
  preview: vi.fn(),
  providers: vi.fn(),
  start: vi.fn(),
  task: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams('integrationId=integration_1'),
}));

vi.mock('./api/build', () => ({
  buildApi: buildMocks,
}));

vi.mock('../providers/hooks/use-ai-analysis-task', () => ({
  startVisibleTaskPolling: buildMocks.poll,
}));

vi.mock('./components/provider-gate', () => ({
  VerifiedProviderGate: ({ children }: PropsWithChildren) => children,
}));

vi.mock('./components/creation-shell', () => ({
  CreationShell: ({ children }: PropsWithChildren) => children,
}));

function task(status: BuildTask['status']): BuildTask {
  return {
    id: 'task_1',
    status,
    stage: status,
    attemptCount: 1,
    retryAt: null,
    failure:
      status === 'failed'
        ? { code: 'API_RESTARTED', message: 'The API restarted during this build.' }
        : null,
    result:
      status === 'completed'
        ? {
            proposals: [],
            clarifications: [],
            provenance: {},
            usage: { inputTokens: 10, outputTokens: 5 },
            application: {
              draftChecksum: `sha256:${'a'.repeat(64)}`,
              proposalCount: 3,
              clarificationCount: 1,
              verificationRunId: 'ivr_1',
            },
          }
        : null,
    createdAt: '2026-07-14T00:00:00.000Z',
    updatedAt: '2026-07-14T00:00:01.000Z',
    completedAt: status === 'completed' ? '2026-07-14T00:00:01.000Z' : null,
  };
}

beforeEach(() => {
  buildMocks.current.mockResolvedValue(null);
  buildMocks.finalize.mockImplementation(async (value: BuildTask) => ({
    proposalCount: value.result?.application?.proposalCount ?? 0,
    clarificationCount: value.result?.application?.clarificationCount ?? 0,
  }));
  buildMocks.poll.mockReturnValue(vi.fn());
});

describe('Build route recovery', () => {
  it('links directly to provider settings when no verified credential is usable', async () => {
    buildMocks.providers.mockResolvedValue([]);

    render(<BuildRoute />);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No usable verified provider is available',
    );
    expect(screen.getByRole('link', { name: 'Open provider settings' })).toHaveAttribute(
      'href',
      '/settings',
    );
  });

  it('rediscovers and resumes polling an active persisted build after reload', async () => {
    buildMocks.current.mockResolvedValue(task('analyzing'));

    render(<BuildRoute />);

    expect(await screen.findByRole('heading', { name: 'Comparing contract meaning' })).toBeInTheDocument();
    expect(buildMocks.poll).toHaveBeenCalledWith(
      expect.objectContaining({ load: expect.any(Function), onUpdate: expect.any(Function) }),
    );
    expect(buildMocks.providers).not.toHaveBeenCalled();
  });

  it('restores the server-applied completed state after reload', async () => {
    buildMocks.current.mockResolvedValue(task('completed'));

    render(<BuildRoute />);

    expect(await screen.findByRole('heading', { name: 'Your Integration is ready for focused review.' })).toBeInTheDocument();
    expect(screen.getByText(/3 proposed mappings · 1 clarification decisions/i)).toBeInTheDocument();
    expect(buildMocks.finalize).toHaveBeenCalledWith(expect.objectContaining({ status: 'completed' }));
    expect(buildMocks.providers).not.toHaveBeenCalled();
  });

  it('keeps an active task visible and reports a failed cancellation without claiming success', async () => {
    const user = userEvent.setup();
    buildMocks.current.mockResolvedValue(task('analyzing'));
    buildMocks.cancel.mockRejectedValue(new Error('Cancellation could not be confirmed.'));

    render(<BuildRoute />);

    await user.click(await screen.findByRole('button', { name: 'Cancel build' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Cancellation could not be confirmed.');
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Cancel build' })).toBeEnabled();
    });
    expect(screen.getByRole('heading', { name: 'Comparing contract meaning' })).toBeInTheDocument();
  });
});
