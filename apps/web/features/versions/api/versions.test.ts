import { afterEach, describe, expect, it, vi } from 'vitest';

import { versionsApi } from './versions';

afterEach(() => vi.unstubAllGlobals());

describe('versionsApi', () => {
  it('approves and publishes a personal draft through the Integration façade', async () => {
    const request = vi.fn().mockImplementation(async () =>
      new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } }),
    );
    vi.stubGlobal('fetch', request);

    await versionsApi.approveAndPublish('int_1', {
      draftId: 'draft_1',
      expectedDraftChecksum: 'sha256:draft-1',
      semanticVersion: '2.0.0',
      change: 'major',
    } as Parameters<typeof versionsApi.approveAndPublish>[1]);

    expect(request).toHaveBeenNthCalledWith(
      1,
      'http://127.0.0.1:4100/api/v1/integrations/int_1/versions/request-approval?draftId=draft_1&expectedDraftChecksum=sha256%3Adraft-1',
      expect.objectContaining({ method: 'POST' }),
    );
    expect(request).toHaveBeenNthCalledWith(
      2,
      'http://127.0.0.1:4100/api/v1/integrations/int_1/versions/approve?draftId=draft_1&expectedDraftChecksum=sha256%3Adraft-1',
      expect.objectContaining({ method: 'POST' }),
    );
    expect(request).toHaveBeenNthCalledWith(
      3,
      'http://127.0.0.1:4100/api/v1/integrations/int_1/versions/publish?draftId=draft_1&expectedDraftChecksum=sha256%3Adraft-1',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ semanticVersion: '2.0.0', confirmedChange: 'major' }),
      }),
    );
  });

  it('resumes a personal approval without repeating completed transitions', async () => {
    const request = vi.fn().mockImplementation(async () =>
      new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } }),
    );
    vi.stubGlobal('fetch', request);

    await versionsApi.approveAndPublish('int_1', {
      draftId: 'draft_1',
      expectedDraftChecksum: 'sha256:draft-1',
      draftStatus: 'in_review',
      actorApproved: true,
      semanticVersion: '2.0.0',
      change: 'major',
    } as Parameters<typeof versionsApi.approveAndPublish>[1]);

    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith(
      'http://127.0.0.1:4100/api/v1/integrations/int_1/versions/publish?draftId=draft_1&expectedDraftChecksum=sha256%3Adraft-1',
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('exposes independent team approval transitions', async () => {
    const request = vi.fn().mockImplementation(async () =>
      new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } }),
    );
    vi.stubGlobal('fetch', request);

    const identity = {
      draftId: 'draft_1',
      expectedDraftChecksum: 'sha256:draft-1',
    } as Parameters<typeof versionsApi.publish>[1];
    await versionsApi.requestApproval('int_1', identity);
    await versionsApi.review(
      'int_1',
      'rejected',
      'The currency behavior needs evidence.',
      identity,
    );
    await versionsApi.publish('int_1', {
      ...identity,
      semanticVersion: '2.0.0',
      change: 'major',
    });

    expect(request).toHaveBeenNthCalledWith(
      1,
      'http://127.0.0.1:4100/api/v1/integrations/int_1/versions/request-approval?draftId=draft_1&expectedDraftChecksum=sha256%3Adraft-1',
      expect.objectContaining({ method: 'POST' }),
    );
    expect(request).toHaveBeenNthCalledWith(
      2,
      'http://127.0.0.1:4100/api/v1/integrations/int_1/versions/approve?draftId=draft_1&expectedDraftChecksum=sha256%3Adraft-1',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          decision: 'rejected',
          comment: 'The currency behavior needs evidence.',
        }),
      }),
    );
    expect(request).toHaveBeenNthCalledWith(
      3,
      'http://127.0.0.1:4100/api/v1/integrations/int_1/versions/publish?draftId=draft_1&expectedDraftChecksum=sha256%3Adraft-1',
      expect.objectContaining({ method: 'POST' }),
    );
  });
});
