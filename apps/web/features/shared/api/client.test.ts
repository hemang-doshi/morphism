import { afterEach, describe, expect, it, vi } from 'vitest';

import { apiRequest } from './client';

afterEach(() => vi.unstubAllGlobals());

describe('apiRequest', () => {
  it('parses successful responses through the supplied runtime parser', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ id: 'int_1' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      ),
    );

    const result = await apiRequest('/integrations/int_1', {
      parse: (value) => value as { id: string },
    });

    expect(result).toEqual({ id: 'int_1' });
    expect(fetch).toHaveBeenCalledWith(
      'http://127.0.0.1:4100/api/v1/integrations/int_1',
      expect.objectContaining({ credentials: 'include' }),
    );
  });

  it('surfaces the server message, status, and trace id without swallowing the response', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: 'Draft changed', traceId: 'trc_1' }), {
          status: 409,
          headers: { 'content-type': 'application/json' },
        }),
      ),
    );

    await expect(apiRequest('/integrations/int_1')).rejects.toEqual(
      expect.objectContaining({
        name: 'ApiError',
        message: 'Draft changed',
        status: 409,
        traceId: 'trc_1',
      }),
    );
  });

  it('surfaces the API error envelope and nested trace id used by Fastify routes', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: {
              code: 'REQUEST_INVALID',
              message: 'Verify a provider before creating an Integration.',
              details: { traceId: 'trc_nested' },
            },
          }),
          {
            status: 409,
            headers: { 'content-type': 'application/json' },
          },
        ),
      ),
    );

    await expect(apiRequest('/integrations')).rejects.toEqual(
      expect.objectContaining({
        name: 'ApiError',
        message: 'Verify a provider before creating an Integration.',
        status: 409,
        traceId: 'trc_nested',
      }),
    );
  });
});
