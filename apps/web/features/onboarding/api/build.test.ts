import { afterEach, describe, expect, it, vi } from 'vitest';

import { buildApi } from './build';

afterEach(() => vi.unstubAllGlobals());

describe('buildApi.finalize', () => {
  it('requires the persistent task to have applied its result server-side', async () => {
    const result = await buildApi.finalize({
      id: 'task_1',
      status: 'completed',
      stage: 'completed',
      attemptCount: 1,
      retryAt: null,
      failure: null,
      result: {
        proposals: [{ source: 'sku', target: 'product.sku', status: 'suggested' }],
        clarifications: [],
        provenance: {},
        usage: { inputTokens: 10, outputTokens: 5 },
        application: {
          draftChecksum: `sha256:${'a'.repeat(64)}`,
          proposalCount: 1,
          clarificationCount: 0,
          verificationRunId: 'ivr_1',
        },
      },
      createdAt: '2026-07-14T00:00:00.000Z',
      updatedAt: '2026-07-14T00:00:01.000Z',
      completedAt: '2026-07-14T00:00:01.000Z',
    });

    expect(result).toEqual({ proposalCount: 1, clarificationCount: 0 });
  });

  it('discovers the latest persistent build for an Integration', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ task: null }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      ),
    );

    await expect(buildApi.current('integration/1')).resolves.toBeNull();
    expect(fetch).toHaveBeenCalledWith(
      'http://127.0.0.1:4100/api/v1/integrations/integration%2F1/build',
      expect.objectContaining({ credentials: 'include' }),
    );
  });
});
