import { afterEach, describe, expect, it, vi } from 'vitest';

import { testingApi } from './testing';

afterEach(() => vi.unstubAllGlobals());

describe('testingApi', () => {
  it('reads the newest local verification for the current draft without starting a run', async () => {
    const currentLocalRun = {
      id: 'verification_current',
      integrationId: 'int_1',
      contractChecksum: `sha256:${'c'.repeat(64)}`,
      kind: 'local',
      environment: null,
      status: 'passed',
      summary: {
        total: 1,
        passed: 1,
        failed: 0,
        warnings: 0,
        checks: [
          {
            id: 'schema',
            name: 'Destination schema',
            status: 'passed',
            blocking: true,
            detail: 'Schema is valid.',
          },
        ],
      },
      createdAt: '2026-07-14T00:00:01.000Z',
      completedAt: '2026-07-14T00:00:02.000Z',
    } as const;
    const request = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify([
          {
            ...currentLocalRun,
            id: 'verification_live',
            kind: 'live',
            environment: 'staging',
          },
          currentLocalRun,
        ]),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', request);

    await expect(testingApi.currentSafeTests('int_1')).resolves.toEqual({
      contractChecksum: `sha256:${'c'.repeat(64)}`,
      completedAt: '2026-07-14T00:00:02.000Z',
      status: 'passed',
      tests: [expect.objectContaining({ id: 'schema', status: 'passed' })],
    });
    expect(request).toHaveBeenCalledWith(
      'http://127.0.0.1:4100/api/v1/integrations/int_1/verification?current=true',
      expect.objectContaining({ credentials: 'include' }),
    );
    expect(request.mock.calls[0]?.[1]).not.toHaveProperty('method');
  });

  it('returns no current result honestly when the active checksum has not been verified', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      ),
    );

    await expect(testingApi.currentSafeTests('int_1')).resolves.toBeNull();
  });

  it('runs and presents the persisted checksum-scoped local verification', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            id: 'verification_1',
            integrationId: 'int_1',
            contractChecksum: `sha256:${'a'.repeat(64)}`,
            kind: 'local',
            environment: null,
            status: 'failed',
            summary: {
              total: 2,
              passed: 1,
              failed: 1,
              warnings: 0,
              checks: [
                { id: 'schema', name: 'Destination schema', status: 'passed', blocking: true, detail: 'Schema is valid.' },
                { id: 'mapping', name: 'Mapping completeness', status: 'failed', blocking: true, detail: 'currency is unmapped.' },
              ],
            },
            createdAt: '2026-07-14T00:00:00.000Z',
            completedAt: '2026-07-14T00:00:01.000Z',
          }),
          { status: 201, headers: { 'content-type': 'application/json' } },
        ),
      ),
    );

    const result = await testingApi.runSafeTests('int_1');

    expect(fetch).toHaveBeenCalledWith(
      'http://127.0.0.1:4100/api/v1/integrations/int_1/verification',
      expect.objectContaining({ method: 'POST', credentials: 'include' }),
    );
    expect(result).toEqual({
      contractChecksum: `sha256:${'a'.repeat(64)}`,
      completedAt: '2026-07-14T00:00:01.000Z',
      status: 'failed',
      tests: [
        expect.objectContaining({ id: 'schema', status: 'passed', group: 'Contract test bench' }),
        expect.objectContaining({ id: 'mapping', status: 'failed', blocking: true }),
      ],
    });
  });

  it('rejects malformed verification summaries instead of inventing test evidence', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            id: 'verification_1',
            integrationId: 'int_1',
            contractChecksum: 'not-a-checksum',
            kind: 'local',
            environment: null,
            status: 'passed',
            summary: {},
            createdAt: '2026-07-14T00:00:00.000Z',
            completedAt: null,
          }),
          { status: 201, headers: { 'content-type': 'application/json' } },
        ),
      ),
    );

    await expect(testingApi.runSafeTests('int_1')).rejects.toThrow();
  });

  it('requests an exact live-call preview and confirms only with its token', async () => {
    const preview = {
      environment: 'production',
      method: 'POST',
      endpoint: 'https://api.example.test/products',
      payload: { sku: '[masked]' },
      credentialLabel: 'Production catalogue',
      credentialStorage: 'encrypted',
      sideEffect: 'Creates one disposable product.',
      confirmationToken: 'confirmation_1',
      expiresAt: '2026-07-14T00:02:00.000Z',
    } as const;
    const liveRun = {
      id: 'verification_live_1',
      integrationId: 'int_1',
      contractChecksum: `sha256:${'b'.repeat(64)}`,
      kind: 'live',
      environment: 'production',
      status: 'passed',
      summary: {
        total: 1,
        passed: 1,
        failed: 0,
        warnings: 0,
        checks: [{ id: 'response', name: 'Response contract', status: 'passed', blocking: true, detail: 'Matched.' }],
      },
      createdAt: '2026-07-14T00:00:00.000Z',
      completedAt: '2026-07-14T00:00:01.000Z',
    } as const;
    const request = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(preview), { status: 200, headers: { 'content-type': 'application/json' } }))
      .mockResolvedValueOnce(new Response(JSON.stringify(liveRun), { status: 201, headers: { 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', request);

    await expect(testingApi.previewLiveVerification('int_1', 'production')).resolves.toEqual(preview);
    await expect(testingApi.confirmLiveVerification('int_1', 'confirmation_1')).resolves.toEqual(liveRun);

    expect(request).toHaveBeenNthCalledWith(
      1,
      'http://127.0.0.1:4100/api/v1/integrations/int_1/live-verification/preview',
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ environment: 'production' }) }),
    );
    expect(request).toHaveBeenNthCalledWith(
      2,
      'http://127.0.0.1:4100/api/v1/integrations/int_1/live-verification',
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ confirmationToken: 'confirmation_1' }) }),
    );
  });
});
