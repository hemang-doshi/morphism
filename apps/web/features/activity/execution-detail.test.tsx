// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import type { BrowserExecution } from './model/activity';
import {
  ExecutionDetailView,
  type ExecutionDetailClient,
} from './components/execution-detail-view';

const replace = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }));

const execution: BrowserExecution = {
  id: 'execution_1',
  contractVersionId: 'contract_1',
  status: 'failed',
  production: false,
  outputFormat: 'json',
  inputFilename: 'supplier.json',
  inputChecksum: 'sha256:input',
  outputChecksum: null,
  acceptedRows: 8,
  rejectedRows: 2,
  error: { message: 'Two rows failed validation.' },
  startedAt: '2026-07-14T00:00:00.000Z',
  completedAt: '2026-07-14T00:01:00.000Z',
  expiresAt: '2026-07-21T00:00:00.000Z',
  traceId: 'trace_1',
  createdAt: '2026-07-14T00:00:00.000Z',
  progress: 100,
  cancellationRequested: false,
  artifacts: { output: true, report: true, html: false, lineage: true, rejected: true },
};

function client(overrides: Partial<ExecutionDetailClient> = {}): ExecutionDetailClient {
  return {
    get: vi.fn().mockResolvedValue(execution),
    cancel: vi.fn().mockResolvedValue(undefined),
    rerunFailed: vi.fn().mockResolvedValue({ ...execution, id: 'execution_2', status: 'queued' }),
    remove: vi.fn().mockResolvedValue(undefined),
    artifactUrl: (id, kind) => `http://127.0.0.1:4100/api/v1/executions/${id}/artifacts/${kind}`,
    ...overrides,
  };
}

function renderView(value: ExecutionDetailClient) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <ExecutionDetailView executionId="execution_1" client={value} />
    </QueryClientProvider>,
  );
}

describe('Activity execution detail', () => {
  it('renders only presenter-approved artifact capabilities and no filesystem paths', async () => {
    renderView(client());

    expect(await screen.findByRole('heading', { name: 'supplier.json' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Download output' })).toHaveAttribute(
      'href',
      'http://127.0.0.1:4100/api/v1/executions/execution_1/artifacts/output',
    );
    expect(screen.getByRole('link', { name: 'Download lineage' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Open HTML report' })).not.toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/\/Users\/|outputPath|reportJsonPath/);
  });

  it('reruns retained rejected rows and navigates to the canonical Activity detail', async () => {
    const user = userEvent.setup();
    const rerunFailed = vi.fn().mockResolvedValue({ ...execution, id: 'execution_2', status: 'queued' });
    renderView(client({ rerunFailed }));

    await user.click(await screen.findByRole('button', { name: 'Rerun failed rows' }));
    expect(rerunFailed).toHaveBeenCalledWith('execution_1', {
      contractVersionId: 'contract_1',
      format: 'json',
      lineage: true,
    });
    expect(replace).toHaveBeenCalledWith('/activity/executions/execution_2');
  });

  it('requires explicit confirmation before deleting execution evidence', async () => {
    const user = userEvent.setup();
    const remove = vi.fn().mockResolvedValue(undefined);
    renderView(client({ remove }));

    await user.click(await screen.findByRole('button', { name: 'Delete run evidence' }));
    expect(screen.getByRole('alertdialog', { name: 'Delete this run evidence?' })).toBeInTheDocument();
    expect(remove).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Delete permanently' }));
    expect(remove).toHaveBeenCalledWith('execution_1');
    expect(replace).toHaveBeenCalledWith('/activity');
  });
});
