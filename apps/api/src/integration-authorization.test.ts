import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import {
  createClarification,
  createIntegration,
  getContractVersion,
  getIntegrationRecord,
  migrateDatabase,
  publishContractVersion,
} from '@morphism/database';
import { contractChecksum } from '@morphism/governance';

import { buildApp } from './app.js';

const homes: string[] = [];

afterEach(() => {
  delete process.env.MORPHISM_HOME;
  for (const home of homes.splice(0)) rmSync(home, { recursive: true, force: true });
});

describe('Integration authorization', () => {
  it('does not grant mutation roles from capability-looking query text', async () => {
    const home = mkdtempSync(join(tmpdir(), 'morphism-integration-authorization-'));
    homes.push(home);
    process.env.MORPHISM_HOME = home;
    migrateDatabase();
    const integration = createIntegration({ name: 'Protected Integration' });
    const draft = getContractVersion(integration.activeDraftVersionId)!;
    publishContractVersion({
      contractId: draft.id,
      semanticVersion: '1.0.0',
      contract: {
        ...draft.contract,
        metadata: {
          ...(draft.contract.metadata as Record<string, unknown>),
          version: '1.0.0',
          status: 'published',
        },
      },
      actorId: 'usr_local',
      expectedDraftChecksum: contractChecksum(draft.contract),
    });
    const app = await buildApp();

    for (const member of [
      {
        email: 'owner@morphism.local',
        displayName: 'Local owner',
        password: 'owner-password-2026',
        role: 'owner',
      },
      {
        email: 'reviewer@example.test',
        displayName: 'Reviewer',
        password: 'reviewer-password-2026',
        role: 'reviewer',
      },
      {
        email: 'operator@example.test',
        displayName: 'Operator',
        password: 'operator-password-2026',
        role: 'operator',
      },
    ] as const) {
      const created = await app.inject({
        method: 'POST',
        url: '/api/v1/workspace/members',
        payload: { ...member, rawDataAccess: false },
      });
      expect(created.statusCode).toBe(201);
    }
    const enabled = await app.inject({
      method: 'PATCH',
      url: '/api/v1/workspace',
      payload: { name: 'Team workspace', mode: 'team', approval: 'one_reviewer' },
    });
    expect(enabled.statusCode).toBe(200);

    const login = async (email: string, password: string) => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: { email, password },
      });
      expect(response.statusCode).toBe(200);
      return String(response.headers['set-cookie']).split(';')[0]!;
    };
    const reviewerCookie = await login('reviewer@example.test', 'reviewer-password-2026');
    const operatorCookie = await login('operator@example.test', 'operator-password-2026');

    const unauthorizedManifest = await app.inject({
      method: 'GET',
      url: `/api/v1/integrations/${integration.id}/export/manifest`,
      headers: { cookie: reviewerCookie },
    });
    expect(unauthorizedManifest.statusCode).toBe(403);

    const attempts = [
      {
        cookie: reviewerCookie,
        url: `/api/v1/integrations/${integration.id}?probe=/versions/approve`,
      },
      {
        cookie: operatorCookie,
        url: `/api/v1/integrations/${integration.id}?probe=/export/manifest`,
      },
    ];
    for (const attempt of attempts) {
      const response = await app.inject({
        method: 'PATCH',
        url: attempt.url,
        headers: { cookie: attempt.cookie },
        payload: { name: 'Unauthorized rename' },
      });
      expect(response.statusCode).toBe(403);
    }
    expect(getIntegrationRecord(integration.id)?.name).toBe('Protected Integration');
    const rawExport = await app.inject({
      method: 'POST',
      url: `/api/v1/integrations/${integration.id}/export/download?includeValues=true`,
      headers: { cookie: operatorCookie },
    });
    expect(rawExport.statusCode).toBe(403);
    expect(rawExport.body).not.toContain('contract_json');

    await app.close();
  });

  it('redacts restricted clarification content from raw-data-denied Integration views', async () => {
    const home = mkdtempSync(join(tmpdir(), 'morphism-integration-clarification-auth-'));
    homes.push(home);
    process.env.MORPHISM_HOME = home;
    migrateDatabase();
    const integration = createIntegration({ name: 'Restricted clarification Integration' });
    const markers = {
      question: 'PRIVATE_QUESTION_MARKER',
      reason: 'PRIVATE_REASON_MARKER',
      context: 'PRIVATE_CONTEXT_MARKER',
      enum: 'PRIVATE_ENUM_MARKER',
    };
    const clarification = createClarification({
      contractId: integration.activeDraftVersionId,
      mappingRuleId: 'restricted_mapping',
      question: `Which identifier is canonical? ${markers.question}`,
      reason: `A restricted partner value requires confirmation. ${markers.reason}`,
      context: { field: 'partner_id', reason: markers.context },
      responseSchema: { type: 'string', enum: [markers.enum] },
      sensitivity: 'restricted',
      actorId: 'usr_local',
    });
    const app = await buildApp();

    for (const member of [
      {
        email: 'owner@morphism.local',
        displayName: 'Local owner',
        password: 'owner-password-2026',
        role: 'owner',
        rawDataAccess: true,
      },
      {
        email: 'reviewer@example.test',
        displayName: 'Restricted reviewer',
        password: 'reviewer-password-2026',
        role: 'reviewer',
        rawDataAccess: false,
      },
      {
        email: 'mapper@example.test',
        displayName: 'Restricted mapper',
        password: 'mapper-password-2026',
        role: 'mapper',
        rawDataAccess: false,
      },
    ] as const) {
      expect(
        (
          await app.inject({
            method: 'POST',
            url: '/api/v1/workspace/members',
            payload: member,
          })
        ).statusCode,
      ).toBe(201);
    }
    expect(
      (
        await app.inject({
          method: 'PATCH',
          url: '/api/v1/workspace',
          payload: { name: 'Team workspace', mode: 'team', approval: 'one_reviewer' },
        })
      ).statusCode,
    ).toBe(200);

    const login = async (email: string, password: string) => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: { email, password },
      });
      expect(response.statusCode).toBe(200);
      return String(response.headers['set-cookie']).split(';')[0]!;
    };
    const reviewerCookie = await login('reviewer@example.test', 'reviewer-password-2026');
    const mapperCookie = await login('mapper@example.test', 'mapper-password-2026');
    const ownerCookie = await login('owner@morphism.local', 'owner-password-2026');

    for (const path of [
      `/api/v1/adapters/${integration.id}/versions`,
      `/api/v1/integrations/${integration.id}/decisions`,
    ]) {
      const restricted = await app.inject({
        method: 'GET',
        url: path,
        headers: { cookie: reviewerCookie },
      });
      expect(restricted.statusCode).toBe(200);
      for (const marker of Object.values(markers)) expect(restricted.body).not.toContain(marker);

      const rawAuthorized = await app.inject({
        method: 'GET',
        url: path,
        headers: { cookie: ownerCookie },
      });
      expect(rawAuthorized.statusCode).toBe(200);
      expect(rawAuthorized.body).toContain(markers.question);
      expect(rawAuthorized.body).toContain(markers.reason);
      expect(rawAuthorized.body).toContain(markers.enum);
      if (path.includes('/versions')) expect(rawAuthorized.body).toContain(markers.context);
    }

    const decisionState = await app.inject({
      method: 'GET',
      url: `/api/v1/integrations/${integration.id}/decisions`,
      headers: { cookie: mapperCookie },
    });
    expect(decisionState.statusCode).toBe(200);
    for (const [expectedDraftChecksum, statusCode] of [
      [decisionState.json().draftChecksum as string, 200],
      [`sha256:${'0'.repeat(64)}`, 409],
    ] as const) {
      const response = await app.inject({
        method: 'PATCH',
        url: `/api/v1/integrations/${integration.id}/decisions/clarification:${clarification.id}`,
        headers: { cookie: mapperCookie },
        payload: {
          optionId: 'defer',
          promoteToRule: false,
          expectedDraftChecksum,
        },
      });
      expect(response.statusCode).toBe(statusCode);
      for (const marker of Object.values(markers)) expect(response.body).not.toContain(marker);
    }

    await app.close();
  });
});
