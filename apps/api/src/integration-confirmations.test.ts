import { describe, expect, it } from 'vitest';

import { IntegrationConfirmationStore } from './integration-confirmations.js';

describe('Integration external-call confirmations', () => {
  it('binds a one-use token to actor, integration, provider revision, operation, and request', () => {
    let now = 1_000;
    const store = new IntegrationConfirmationStore({ now: () => now, ttlMs: 120_000 });
    const issued = store.issue({
      actorId: 'usr_1',
      integrationId: 'adp_1',
      providerConfigId: 'aip_1',
      providerRevision: 'sha256:provider',
      operation: 'intent',
      requestFingerprint: 'sha256:request',
    });

    expect(
      store.consume(issued.token, {
        actorId: 'usr_other',
        integrationId: 'adp_1',
        providerConfigId: 'aip_1',
        providerRevision: 'sha256:provider',
        operation: 'intent',
        requestFingerprint: 'sha256:request',
      }),
    ).toEqual({ kind: 'mismatch' });
    expect(
      store.consume(issued.token, {
        actorId: 'usr_1',
        integrationId: 'adp_1',
        providerConfigId: 'aip_1',
        providerRevision: 'sha256:provider',
        operation: 'intent',
        requestFingerprint: 'sha256:request',
      }),
    ).toEqual({ kind: 'confirmed' });
    expect(
      store.consume(issued.token, {
        actorId: 'usr_1',
        integrationId: 'adp_1',
        providerConfigId: 'aip_1',
        providerRevision: 'sha256:provider',
        operation: 'intent',
        requestFingerprint: 'sha256:request',
      }),
    ).toEqual({ kind: 'missing' });

    const expiring = store.issue({
      actorId: 'usr_1',
      integrationId: 'adp_1',
      providerConfigId: 'aip_1',
      providerRevision: 'sha256:provider',
      operation: 'rule',
      requestFingerprint: 'sha256:rule',
    });
    now += 120_001;
    expect(
      store.consume(expiring.token, {
        actorId: 'usr_1',
        integrationId: 'adp_1',
        providerConfigId: 'aip_1',
        providerRevision: 'sha256:provider',
        operation: 'rule',
        requestFingerprint: 'sha256:rule',
      }),
    ).toEqual({ kind: 'expired' });
  });
});
