import '@testing-library/jest-dom/vitest';

import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { ActivityView } from './components/activity-view';
import { aggregateActivity } from './model/activity';

const execution = {
  id: 'exe_01',
  contractVersionId: 'cv_approved',
  status: 'completed' as const,
  production: true,
  outputFormat: 'json' as const,
  inputFilename: 'supplier-products.json',
  inputChecksum: 'sha256:input',
  outputChecksum: 'sha256:output',
  acceptedRows: 42,
  rejectedRows: 1,
  error: null,
  startedAt: '2026-07-14T09:00:00.000Z',
  completedAt: '2026-07-14T09:00:04.000Z',
  expiresAt: '2026-07-21T09:00:04.000Z',
  traceId: 'trace_01',
  createdAt: '2026-07-14T09:00:00.000Z',
  progress: 100,
  cancellationRequested: false,
  artifacts: { output: true, report: true, html: false, lineage: true, rejected: true },
};

const audit = {
  chainValid: true,
  events: [
    {
      id: 'evt_ai',
      actorId: 'usr_local',
      action: 'ai.completed',
      subjectType: 'ai_call',
      subjectId: 'aic_01',
      metadata: { secret: 'must-never-render', rawResponse: 'private' },
      eventHash: 'hash_ai',
      createdAt: '2026-07-14T09:01:00.000Z',
    },
    {
      id: 'evt_integration',
      actorId: 'usr_local',
      action: 'integration.created',
      subjectType: 'adapter',
      subjectId: 'adp_01',
      metadata: { localPath: '/Users/private/input.json' },
      eventHash: 'hash_integration',
      createdAt: '2026-07-14T08:00:00.000Z',
    },
  ],
};

describe('Activity workspace', () => {
  it('combines run state and classified evidence in newest-first order', () => {
    const items = aggregateActivity([execution], audit);

    expect(items.map((item) => item.id)).toEqual(['audit:evt_ai', 'execution:exe_01', 'audit:evt_integration']);
    expect(items[0]).toMatchObject({ kind: 'ai', title: 'AI draft completed' });
    expect(items[1]).toMatchObject({
      kind: 'execution',
      title: 'Run completed',
      href: '/activity/executions/exe_01',
    });
    expect(items[1]?.summary).toContain('42 accepted');
    expect(items[1]?.summary).not.toMatch(/live verification/i);
  });

  it('shows conclusions first and keeps identifiers in an expandable technical disclosure', async () => {
    const user = userEvent.setup();
    render(<ActivityView state={{ kind: 'ready', items: aggregateActivity([execution], audit), chainValid: true }} />);

    expect(screen.getByText('Run completed')).toBeInTheDocument();
    expect(screen.getByText(/42 accepted rows and 1 rejected row/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /open run details/i })).toHaveAttribute(
      'href',
      '/activity/executions/exe_01',
    );
    expect(screen.queryByText('must-never-render')).not.toBeInTheDocument();
    expect(screen.queryByText('/Users/private/input.json')).not.toBeInTheDocument();

    const executionItem = screen.getByText('Run completed').closest('article');
    expect(executionItem).not.toBeNull();
    const disclosure = within(executionItem!).getByText('Technical details');
    await user.click(disclosure);
    expect(screen.getByText('trace_01')).toBeVisible();
    expect(within(executionItem!).getByText(/raw provider responses.*hidden reasoning/i)).toBeVisible();
  });

  it('renders controlled loading, error, and empty states', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    const { rerender } = render(<ActivityView state={{ kind: 'loading' }} />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading workspace activity');

    rerender(<ActivityView state={{ kind: 'error', message: 'Activity unavailable.', onRetry }} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Activity unavailable.');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledOnce();

    rerender(<ActivityView state={{ kind: 'ready', items: [], chainValid: true }} />);
    expect(screen.getByText('No activity yet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open Integrations' })).toHaveAttribute(
      'href',
      '/integrations',
    );
  });
});
