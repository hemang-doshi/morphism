import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import { createSourceArtifact, migrateDatabase, openDatabase } from '@morphism/database';
import type { AIResponse } from '@morphism/provider-sdk';

import { buildApp } from './app.js';

const homes: string[] = [];

afterEach(() => {
  delete process.env.MORPHISM_HOME;
  for (const home of homes.splice(0)) rmSync(home, { recursive: true, force: true });
});

describe('local API foundation', () => {
  it('reports database health with the public schema', async () => {
    const home = mkdtempSync(join(tmpdir(), 'morphism-api-test-'));
    homes.push(home);
    process.env.MORPHISM_HOME = home;
    migrateDatabase();

    const app = await buildApp();
    const response = await app.inject({ method: 'GET', url: '/health' });
    await app.close();

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      status: 'ok',
      service: 'api',
      database: 'ready',
      version: '0.1.0',
    });
  });

  it('serves the versioned OpenAPI document', async () => {
    const app = await buildApp();
    const response = await app.inject({ method: 'GET', url: '/api/v1/openapi.json' });
    await app.close();

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      openapi: '3.0.3',
      info: { title: 'Morphism Local API' },
    });
  });

  it('creates a project, adapter, and versioned target through the public API', async () => {
    const home = mkdtempSync(join(tmpdir(), 'morphism-api-flow-'));
    homes.push(home);
    process.env.MORPHISM_HOME = home;
    migrateDatabase();
    const app = await buildApp();
    const projectResponse = await app.inject({
      method: 'POST',
      url: '/api/v1/projects',
      payload: { name: 'Acme', partnerName: 'Acme Supplies' },
    });
    expect(projectResponse.statusCode).toBe(201);
    const project = projectResponse.json() as { id: string };
    const adapterResponse = await app.inject({
      method: 'POST',
      url: `/api/v1/projects/${project.id}/adapters`,
      payload: { name: 'Products' },
    });
    expect(adapterResponse.statusCode).toBe(201);
    const adapter = adapterResponse.json() as { id: string };
    const targetResponse = await app.inject({
      method: 'POST',
      url: `/api/v1/adapters/${adapter.id}/target-schema`,
      payload: {
        name: 'Marketplace',
        mode: 'sample',
        value: { product: { sku: 'A' }, active: true },
      },
    });
    expect(targetResponse.statusCode).toBe(201);
    expect(targetResponse.json()).toMatchObject({
      target: { version: 1 },
      fields: expect.arrayContaining([expect.objectContaining({ path: 'product.sku' })]),
    });
    const normalized = await app.inject({
      method: 'POST',
      url: '/api/v1/target-schema/normalize',
      payload: {
        mode: 'visual',
        value: [{ path: 'price.amount', type: 'decimal', required: true, nullable: false }],
      },
    });
    expect(normalized.statusCode).toBe(200);
    expect(normalized.json()).toMatchObject({
      fields: expect.arrayContaining([expect.objectContaining({ path: 'price.amount' })]),
    });
    const invalid = await app.inject({
      method: 'POST',
      url: '/api/v1/target-schema/normalize',
      payload: { mode: 'json_schema', value: { type: 'array' } },
    });
    expect(invalid.statusCode).toBe(400);
    expect(invalid.json().error.message).toMatch(/arrays/i);
    const source = createSourceArtifact({
      adapterId: adapter.id,
      filename: 'source.csv',
      format: 'csv',
      checksum: 'sha256:test',
      sizeBytes: 20,
      retain: false,
      tempPath: join(home, 'source.csv'),
      mimeType: 'text/csv',
    });
    const { sqlite } = openDatabase();
    sqlite
      .prepare(
        "UPDATE source_artifacts SET status='ready',profile_json=?,row_count=2,field_count=2 WHERE id=?",
      )
      .run(
        JSON.stringify({
          rowCount: 2,
          fieldCount: 2,
          fields: [
            {
              name: 'sku',
              inferredType: 'string',
              candidateEnum: false,
              candidateIdentifier: true,
              commonValues: [],
              patterns: [],
              maskedSamples: ['A'],
              sensitiveKinds: [],
              neverShareable: false,
            },
            {
              name: 'active',
              inferredType: 'boolean',
              candidateEnum: false,
              candidateIdentifier: false,
              commonValues: [],
              patterns: [],
              maskedSamples: [true],
              sensitiveKinds: [],
              neverShareable: false,
            },
          ],
          representativeRows: [0, 1],
          failingRows: [],
          outlierRows: [],
          previewRows: [
            { index: 0, kinds: ['representative'], values: { sku: 'A', active: true } },
            { index: 1, kinds: ['representative'], values: { sku: 'A', active: false } },
          ],
          fingerprint: 'sha256:test',
        }),
        source.id,
      );
    sqlite.close();
    const suggestions = await app.inject({
      method: 'POST',
      url: `/api/v1/adapters/${adapter.id}/suggestions/heuristic`,
    });
    expect(suggestions.statusCode).toBe(200);
    const suggestion = (
      suggestions.json() as { suggestions: Array<Record<string, unknown>> }
    ).suggestions.find((item) => item.target === 'product.sku')!;
    expect(suggestion).toMatchObject({ sources: ['sku'], requiresApproval: true });
    const unsafeIgnore = await app.inject({
      method: 'PATCH',
      url: `/api/v1/adapters/${adapter.id}/mappings`,
      payload: { mappings: [], ignoredSources: [{ name: 'sku' }] },
    });
    expect(unsafeIgnore.statusCode).toBe(400);
    expect(unsafeIgnore.json().error.message).toMatch(/reason is required/i);
    const saved = await app.inject({
      method: 'PATCH',
      url: `/api/v1/adapters/${adapter.id}/mappings`,
      payload: {
        mappings: [
          {
            id: suggestion.id,
            target: suggestion.target,
            sources: suggestion.sources,
            transform: suggestion.transform,
            status: 'approved',
            locked: true,
            reversible: suggestion.reversible,
            lossy: suggestion.lossy,
            suggestion: {
              mapping_type: suggestion.mappingType,
              deterministic_score: suggestion.deterministicScore,
              combined_confidence: suggestion.combinedConfidence,
              evidence: suggestion.evidence,
              assumptions: suggestion.assumptions,
              risks: suggestion.risks,
              human_approval_required: true,
            },
          },
        ],
        ignoredSources: [],
      },
    });
    expect(saved.statusCode).toBe(200);
    const workspace = await app.inject({ method: 'GET', url: `/api/v1/adapters/${adapter.id}` });
    expect(workspace.json()).toMatchObject({
      adapter: { id: adapter.id },
      sources: [expect.objectContaining({ status: 'ready' })],
      target: { name: 'Marketplace' },
      draft: { mappings: [expect.objectContaining({ target: 'product.sku', status: 'approved' })] },
    });
    const qualitySaved = await app.inject({
      method: 'PATCH',
      url: `/api/v1/adapters/${adapter.id}/quality`,
      payload: {
        failurePolicy: 'quarantine',
        validations: [
          {
            id: 'sku_unique',
            target: 'product.sku',
            rule: { op: 'unique' },
            severity: 'error',
          },
        ],
        reconciliation: [
          {
            id: 'rows_balance',
            op: 'row_count',
            expectation: 'input_equals_accepted_plus_rejected',
            severity: 'error',
          },
        ],
        fixtures: [
          {
            id: 'fixture_one',
            name: 'Single SKU',
            input: [{ sku: 'A', active: true }],
            origin: 'manual',
            accepted: false,
          },
        ],
      },
    });
    expect(qualitySaved.statusCode).toBe(200);
    const quality = await app.inject({
      method: 'GET',
      url: `/api/v1/adapters/${adapter.id}/quality`,
    });
    expect(quality.statusCode).toBe(200);
    expect(quality.json()).toMatchObject({
      config: { failurePolicy: 'quarantine' },
      analysis: {
        counts: { input: 2, rejected: 2 },
        reconciliation: [expect.objectContaining({ id: 'rows_balance', passed: true })],
      },
      tests: expect.arrayContaining([
        expect.objectContaining({ id: 'mapping_completeness', status: 'failed' }),
        expect.objectContaining({ id: 'fixture_one_golden', status: 'needs_expected' }),
      ]),
    });
    const acceptedFixture = await app.inject({
      method: 'POST',
      url: `/api/v1/adapters/${adapter.id}/quality/fixtures/fixture_one/accept-expected`,
      payload: { confirmation: 'ACCEPT EXPECTED OUTPUT' },
    });
    expect(acceptedFixture.statusCode).toBe(200);
    expect(acceptedFixture.json()).toMatchObject({
      fixture: { id: 'fixture_one', accepted: true, expected: [{ product: { sku: 'A' } }] },
    });
    const generatedEdges = await app.inject({
      method: 'POST',
      url: `/api/v1/adapters/${adapter.id}/quality/fixtures/generate`,
    });
    expect(generatedEdges.statusCode).toBe(200);
    expect(generatedEdges.json().suggestions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: 'product.sku missing', accepted: false }),
      ]),
    );
    const unsafeDelete = await app.inject({
      method: 'DELETE',
      url: `/api/v1/projects/${project.id}`,
      payload: { confirmation: 'no' },
    });
    expect(unsafeDelete.statusCode).toBe(400);
    await app.close();
  });

  it('requires an exact privacy approval and keeps mocked AI proposals unapproved', async () => {
    const home = mkdtempSync(join(tmpdir(), 'morphism-api-ai-flow-'));
    homes.push(home);
    process.env.MORPHISM_HOME = home;
    migrateDatabase();
    const response = {
      proposals: [
        {
          id: 'ai_price',
          target: 'price.amount',
          sources: ['price'],
          transform: { op: 'identity', input: { op: 'field', name: 'price' } },
          modelConfidence: 0.98,
          evidence: ['The source and target describe a price amount.'],
          assumptions: ['Currency and unit remain unresolved.'],
          risks: ['Ambiguous major-versus-minor currency unit.'],
          clarificationQuestion: 'Is the source price expressed in major currency units?',
        },
      ],
      clarifications: [
        {
          id: 'clarify_price_unit',
          question: 'Is the source price expressed in major currency units?',
          targets: ['price.amount'],
          sources: ['price'],
        },
      ],
    } satisfies AIResponse;
    const app = await buildApp({
      runMappingAI: async () => ({
        response,
        usage: { inputTokens: 120, outputTokens: 80 },
        responseFingerprint: 'sha256:mock-response',
      }),
    });
    const project = (
      await app.inject({ method: 'POST', url: '/api/v1/projects', payload: { name: 'AI test' } })
    ).json() as { id: string };
    const adapter = (
      await app.inject({
        method: 'POST',
        url: `/api/v1/projects/${project.id}/adapters`,
        payload: { name: 'Price feed' },
      })
    ).json() as { id: string };
    await app.inject({
      method: 'POST',
      url: `/api/v1/adapters/${adapter.id}/target-schema`,
      payload: {
        name: 'Target',
        mode: 'visual',
        value: [{ path: 'price.amount', type: 'decimal', required: true, nullable: false }],
      },
    });
    const source = createSourceArtifact({
      adapterId: adapter.id,
      filename: 'source.csv',
      format: 'csv',
      checksum: 'sha256:ai-test',
      sizeBytes: 40,
      retain: false,
      tempPath: join(home, 'source.csv'),
      mimeType: 'text/csv',
    });
    const { sqlite } = openDatabase();
    sqlite
      .prepare(
        "UPDATE source_artifacts SET status='ready',profile_json=?,row_count=2,field_count=3 WHERE id=?",
      )
      .run(
        JSON.stringify({
          rowCount: 2,
          fieldCount: 3,
          fields: [
            {
              name: 'price',
              inferredType: 'decimal',
              nullPercentage: 0,
              uniquePercentage: 1,
              patterns: [],
              maskedSamples: ['12.50', '18.00'],
              sensitiveKinds: [],
              candidateSecret: false,
              neverShareable: false,
            },
            {
              name: 'api_token',
              inferredType: 'string',
              nullPercentage: 0,
              uniquePercentage: 1,
              patterns: [],
              maskedSamples: ['fixture_payment_secret_not_real'],
              sensitiveKinds: ['secret'],
              candidateSecret: true,
              neverShareable: false,
            },
            {
              name: 'internal_note',
              inferredType: 'string',
              nullPercentage: 0,
              uniquePercentage: 1,
              patterns: [],
              maskedSamples: ['do not send'],
              sensitiveKinds: [],
              candidateSecret: false,
              neverShareable: true,
            },
          ],
          representativeRows: [0, 1],
          failingRows: [],
          outlierRows: [],
          fingerprint: 'sha256:profile',
        }),
        source.id,
      );
    sqlite.close();
    const providerResponse = await app.inject({
      method: 'POST',
      url: '/api/v1/ai/providers',
      payload: {
        provider: 'openai',
        model: 'mock-model',
        apiKey: 'mock-secret-that-must-not-return',
        privacyAcknowledged: true,
        maxTokens: 500,
        timeoutMs: 2000,
      },
    });
    expect(providerResponse.statusCode).toBe(201);
    expect(providerResponse.body).not.toContain('mock-secret-that-must-not-return');
    const provider = providerResponse.json() as { id: string; secretStatus: string };
    expect(provider.secretStatus).toBe('session');
    const previewResponse = await app.inject({
      method: 'POST',
      url: `/api/v1/adapters/${adapter.id}/suggestions/ai/preview`,
      payload: { providerConfigId: provider.id },
    });
    expect(previewResponse.statusCode).toBe(200);
    const preview = previewResponse.json().preview as {
      contextFingerprint: string;
      fields: Array<{ name: string }>;
      excluded: Array<{ name: string }>;
      outboundPayload: unknown;
    };
    expect(preview.fields.map((field) => field.name)).toEqual(['price']);
    expect(preview.excluded.map((field) => field.name)).toEqual(['api_token', 'internal_note']);
    expect(JSON.stringify(preview.outboundPayload)).not.toContain('sk_live');
    const stale = await app.inject({
      method: 'POST',
      url: `/api/v1/adapters/${adapter.id}/suggestions/ai/run`,
      payload: { providerConfigId: provider.id, previewFingerprint: 'sha256:stale' },
    });
    expect(stale.statusCode).toBe(409);
    const run = await app.inject({
      method: 'POST',
      url: `/api/v1/adapters/${adapter.id}/suggestions/ai/run`,
      payload: { providerConfigId: provider.id, previewFingerprint: preview.contextFingerprint },
    });
    expect(run.statusCode).toBe(200);
    expect(run.json()).toMatchObject({
      proposals: [
        {
          target: 'price.amount',
          status: 'needs_clarification',
          suggestion: { human_approval_required: true },
        },
      ],
    });
    const workspace = await app.inject({
      method: 'GET',
      url: `/api/v1/adapters/${adapter.id}`,
    });
    expect(workspace.json().draft.mappings).toBeUndefined();
    const calls = await app.inject({ method: 'GET', url: '/api/v1/ai/calls' });
    expect(calls.json()).toEqual([
      expect.objectContaining({
        status: 'received',
        metadata: expect.objectContaining({ rawValuesIncluded: false }),
      }),
    ]);
    await app.close();
  });
});
