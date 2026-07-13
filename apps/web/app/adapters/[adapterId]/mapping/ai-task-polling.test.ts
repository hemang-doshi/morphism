import { describe, expect, it, vi } from 'vitest';

import { startAIAnalysisPolling } from './ai-task-polling';

describe('AI analysis polling', () => {
  it('keeps polling while the provider returns the same active status', async () => {
    vi.useFakeTimers();
    const updates: string[] = [];
    const statuses = ['analyzing', 'analyzing', 'failed'];
    const stop = startAIAnalysisPolling({
      load: async () => ({ status: statuses.shift() ?? 'failed' }),
      isActive: (task) => task.status === 'analyzing',
      onUpdate: (task) => updates.push(task.status),
      onError: () => undefined,
      intervalMs: 650,
    });

    await vi.advanceTimersByTimeAsync(1_950);

    expect(updates).toEqual(['analyzing', 'analyzing', 'failed']);
    stop();
    vi.useRealTimers();
  });
});
