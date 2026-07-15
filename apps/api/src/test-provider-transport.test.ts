import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import {
  attachSourceToDraft,
  attachTargetSchema,
  createSourceArtifact,
  migrateDatabase,
  openDatabase,
} from '@morphism/database';

import { buildApp } from './app.js';
import { testProviderTransportDependencies } from './test-provider-transport.js';

const homes: string[] = [];
const originalNodeEnvironment = process.env.NODE_ENV;
const originalTransportFlag = process.env.MORPHISM_TEST_PROVIDER_TRANSPORT;

afterEach(() => {
  if (originalNodeEnvironment === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = originalNodeEnvironment;
  if (originalTransportFlag === undefined) delete process.env.MORPHISM_TEST_PROVIDER_TRANSPORT;
  else process.env.MORPHISM_TEST_PROVIDER_TRANSPORT = originalTransportFlag;
  delete process.env.MORPHISM_HOME;
  for (const home of homes.splice(0)) rmSync(home, { recursive: true, force: true });
});

describe('in-process provider test transport', () => {
  it.each([
    [{ NODE_ENV: 'production', MORPHISM_TEST_PROVIDER_TRANSPORT: '1' }],
    [{ NODE_ENV: 'test' }],
    [{ NODE_ENV: 'test', MORPHISM_TEST_PROVIDER_TRANSPORT: '0' }],
  ])('is disabled unless both test-only gates are exact', (environment) => {
    expect(testProviderTransportDependencies(environment)).toBeUndefined();
  });

  it('verifies a provider and deterministically interprets intent and rules when enabled', async () => {
    const home = mkdtempSync(join(tmpdir(), 'morphism-test-provider-transport-'));
    homes.push(home);
    process.env.MORPHISM_HOME = home;
    process.env.NODE_ENV = 'test';
    process.env.MORPHISM_TEST_PROVIDER_TRANSPORT = '1';
    const transport = testProviderTransportDependencies(process.env);
    expect(transport).toBeDefined();
    const mapping = await transport!.runMappingAI({
      config: {
        id: 'provider_test',
        provider: 'openai',
        model: 'morphism-test-model',
        privacyAcknowledged: true,
        retentionWarning: 'Test transport retains nothing.',
      },
      secret: 'in-process-test-key',
      preview: {} as never,
      sourceNames: new Set(['sku']),
      targetNames: new Set(['sku']),
    });
    expect(mapping.response).toMatchObject({
      proposals: [
        {
          target: 'sku',
          sources: ['sku'],
          transform: { op: 'identity', input: { op: 'field', name: 'sku' } },
        },
      ],
      clarifications: [],
    });
    expect(mapping.responseFingerprint).toMatch(/^sha256:[a-f0-9]{64}$/);
    migrateDatabase();

    const app = await buildApp();
    const provider = await app.inject({
      method: 'POST',
      url: '/api/v1/ai/providers',
      payload: {
        provider: 'openai',
        model: 'morphism-test-model',
        apiKey: 'in-process-test-key',
        privacyAcknowledged: true,
      },
    });
    expect(provider.statusCode).toBe(201);

    const providerPreview = await app.inject({
      method: 'POST',
      url: `/api/v1/ai/providers/${provider.json().id}/test-preview`,
    });
    const verified = await app.inject({
      method: 'POST',
      url: `/api/v1/ai/providers/${provider.json().id}/test`,
      payload: { confirmationToken: providerPreview.json().confirmationToken },
    });
    expect(verified.statusCode).toBe(200);
    expect(verified.json()).toEqual({ ok: true });

    const created = await app.inject({
      method: 'POST',
      url: '/api/v1/integrations',
      payload: { name: 'Recoverable test draft' },
    });
    expect(created.statusCode).toBe(201);
    const integrationId = created.json().id as string;
    const capabilities = await app.inject({
      method: 'GET',
      url: `/api/v1/integrations/${integrationId}/capabilities`,
    });
    expect(capabilities.json()).toMatchObject({
      githubPullRequest: false,
      liveVerification: false,
      packageDownload: true,
    });
    const goal = 'Transform supplier catalogue rows into marketplace products.';
    const intentPreview = await app.inject({
      method: 'POST',
      url: `/api/v1/integrations/${integrationId}/interpret-intent/preview`,
      payload: { goal },
    });
    const interpreted = await app.inject({
      method: 'POST',
      url: `/api/v1/integrations/${integrationId}/interpret-intent`,
      payload: { goal, confirmationToken: intentPreview.json().confirmationToken },
    });
    expect(interpreted.statusCode).toBe(200);
    expect(interpreted.json()).toMatchObject({
      currentStep: 'confirm',
      sourceDescriptor: { label: 'Representative source JSON', kind: 'sample_json' },
      destinationDescriptor: { label: 'Destination JSON Schema', kind: 'json_schema' },
    });

    const source = createSourceArtifact({
      adapterId: integrationId,
      filename: 'supplier.json',
      format: 'json',
      checksum: 'sha256:test-provider-source',
      sizeBytes: 20,
      retain: false,
      tempPath: join(home, 'temp', 'supplier.json'),
      mimeType: 'application/json',
    });
    attachTargetSchema(integrationId, {
      name: 'Marketplace product',
      schema: {
        type: 'object',
        properties: { sku: { type: 'string' } },
        required: ['sku'],
      },
    });
    const database = openDatabase();
    database.sqlite
      .prepare("UPDATE source_artifacts SET status='ready',profile_json=? WHERE id=?")
      .run(
        JSON.stringify({
          fingerprint: 'sha256:test-provider-profile',
          fields: [{ name: 'sku', inferredType: 'string' }],
          previewRows: [],
        }),
        source.id,
      );
    database.sqlite.close();
    attachSourceToDraft(integrationId, source.id);

    const ruleText = 'Require sku on every marketplace product.';
    const rulePreview = await app.inject({
      method: 'POST',
      url: `/api/v1/integrations/${integrationId}/rules/preview`,
      payload: { text: ruleText },
    });
    const rule = await app.inject({
      method: 'POST',
      url: `/api/v1/integrations/${integrationId}/rules`,
      payload: { text: ruleText, confirmationToken: rulePreview.json().confirmationToken },
    });
    expect(rule.statusCode).toBe(201);
    expect(rule.json()).toMatchObject({
      text: ruleText,
      status: 'active',
      structured: {
        kind: 'validation',
        target: 'sku',
        validation: { op: 'required' },
      },
    });
    expect(rule.body).not.toContain('in-process-test-key');

    await app.close();
  });
});
