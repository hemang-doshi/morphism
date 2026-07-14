import '@testing-library/jest-dom/vitest';

import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { BuildProgress, type BuildTask } from './components/build-progress';
import { startVisibleTaskPolling } from '../providers/hooks/use-ai-analysis-task';

function task(status: BuildTask['status'], stage = status): BuildTask {
  return {
    id: 'task_1',
    status,
    stage,
    attemptCount: status === 'retrying' ? 2 : 1,
    retryAt: status === 'retrying' ? '2026-07-14T00:01:00.000Z' : null,
    failure: status === 'failed' ? { code: 'PROVIDER_TIMEOUT', message: 'The provider timed out.' } : null,
    result: status === 'completed' ? { proposals: [], clarifications: [], provenance: {}, usage: { inputTokens: 10, outputTokens: 5 } } : null,
    createdAt: '2026-07-14T00:00:00.000Z',
    updatedAt: '2026-07-14T00:00:01.000Z',
    completedAt: status === 'completed' ? '2026-07-14T00:00:01.000Z' : null,
  };
}

describe('Build progress', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it.each([
    ['queued', 'Queued securely'],
    ['preparing_context', 'Preparing minimized context'],
    ['analyzing', 'Comparing contract meaning'],
    ['retrying', 'Retrying provider request'],
    ['completed', 'First draft built'],
    ['failed', 'Build needs attention'],
    ['cancelled', 'Build cancelled'],
  ] as const)('presents %s as a calm persisted stage', (status, label) => {
    render(<BuildProgress task={task(status)} />);
    expect(screen.getByRole('heading', { name: label })).toBeInTheDocument();
  });

  it('exposes cancellation only for active tasks', async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();
    const { rerender } = render(<BuildProgress task={task('analyzing')} onCancel={onCancel} />);
    await user.click(screen.getByRole('button', { name: 'Cancel build' }));
    expect(onCancel).toHaveBeenCalledOnce();
    rerender(<BuildProgress task={task('completed')} onCancel={onCancel} />);
    expect(screen.queryByRole('button', { name: 'Cancel build' })).not.toBeInTheDocument();
  });

  it('guards duplicate cancellation while the server acknowledgement is pending', () => {
    render(<BuildProgress task={task('analyzing')} onCancel={vi.fn()} cancelPending />);

    expect(screen.getByRole('button', { name: 'Cancelling build…' })).toBeDisabled();
  });

  it('stops polling after a terminal task', async () => {
    vi.useFakeTimers();
    const load = vi
      .fn()
      .mockResolvedValueOnce(task('analyzing'))
      .mockResolvedValueOnce(task('completed'));
    const onUpdate = vi.fn();
    const stop = startVisibleTaskPolling({ load, onUpdate, intervalMs: 100 });

    await act(async () => vi.advanceTimersByTimeAsync(100));
    expect(load).toHaveBeenCalledTimes(1);
    await act(async () => vi.advanceTimersByTimeAsync(100));
    expect(load).toHaveBeenCalledTimes(2);
    await act(async () => vi.advanceTimersByTimeAsync(500));
    expect(load).toHaveBeenCalledTimes(2);
    stop();
    vi.useRealTimers();
  });

  it('does not schedule a wake-up timer while hidden and resumes on visibility', async () => {
    vi.useFakeTimers();
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    const load = vi.fn().mockResolvedValue(task('analyzing'));
    const stop = startVisibleTaskPolling({ load, onUpdate: vi.fn(), intervalMs: 100 });

    expect(vi.getTimerCount()).toBe(0);
    await act(async () => vi.advanceTimersByTimeAsync(1_000));
    expect(load).not.toHaveBeenCalled();

    hidden.mockReturnValue(false);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(vi.getTimerCount()).toBe(1);
    await act(async () => vi.advanceTimersByTimeAsync(0));
    expect(load).toHaveBeenCalledOnce();

    stop();
    hidden.mockRestore();
    online.mockRestore();
    vi.useRealTimers();
  });

  it('clears a pending wake-up timer while offline and resumes on the online event', async () => {
    vi.useFakeTimers();
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    const load = vi.fn().mockResolvedValue(task('analyzing'));
    const stop = startVisibleTaskPolling({ load, onUpdate: vi.fn(), intervalMs: 100 });

    await act(async () => vi.advanceTimersByTimeAsync(100));
    expect(load).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(1);

    online.mockReturnValue(false);
    window.dispatchEvent(new Event('offline'));
    expect(vi.getTimerCount()).toBe(0);
    await act(async () => vi.advanceTimersByTimeAsync(1_000));
    expect(load).toHaveBeenCalledOnce();

    online.mockReturnValue(true);
    window.dispatchEvent(new Event('online'));
    expect(vi.getTimerCount()).toBe(1);
    await act(async () => vi.advanceTimersByTimeAsync(0));
    expect(load).toHaveBeenCalledTimes(2);

    stop();
    hidden.mockRestore();
    online.mockRestore();
    vi.useRealTimers();
  });
});
