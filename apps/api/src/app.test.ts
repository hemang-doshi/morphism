import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

import {
  attachSourceToDraft,
  createAdapter,
  createProject,
  createSourceArtifact,
  getContractVersion,
  migrateDatabase,
  openDatabase,
  publishContractVersion,
} from '@morphism/database';
import { parseContractYaml } from '@morphism/contract';
import { contractChecksum } from '@morphism/governance';
import type { AIResponse } from '@morphism/provider-sdk';

import { buildApp } from './app.js';

const homes: string[] = [];

async function waitForAIAnalysisTask(
  app: Awaited<ReturnType<typeof buildApp>>,
  taskId: string,
): Promise<Record<string, unknown>> {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const response = await app.inject({ method: 'GET', url: `/api/v1/ai/tasks/${taskId}` });
    const task = response.json() as Record<string, unknown>;
    if (['completed', 'failed', 'cancelled'].includes(String(task.status))) return task;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error(`AI analysis task ${taskId} did not complete in time.`);
}

afterEach(() => {
  delete process.env.MORPHISM_HOME;
  for (const home of homes.splice(0)) rmSync(home, { recursive: true, force: true });
});

describe('local API foundation', () => {
  it('rejects browser mutations from origins outside the configured local UI boundary', async () => {
    const home = mkdtempSync(join(tmpdir(), 'morphism-api-origin-'));
    homes.push(home);
    process.env.MORPHISM_HOME = home;
    const app = await buildApp();

    const rejected = await app.inject({
      method: 'POST',
      url: '/api/v1/projects',
      headers: { origin: 'https://evil.example' },
      payload: { name: 'Cross-site project' },
    });
    expect(rejected.statusCode).toBe(403);
    const allowed = await app.inject({
      method: 'POST',
      url: '/api/v1/projects',
      headers: { origin: 'http://127.0.0.1:3000' },
      payload: { name: 'Local project' },
    });
    expect(allowed.statusCode).toBe(201);
    await app.close();
  });

  it('strips local paths and raw profile values at the browser presentation boundary', async () => {
    const home = mkdtempSync(join(tmpdir(), 'morphism-api-profile-redaction-'));
    homes.push(home);
    process.env.MORPHISM_HOME = home;
    migrateDatabase();
    const project = createProject({ name: 'Privacy boundary' });
    const adapter = createAdapter(project.id, { name: 'Private catalogue' })!;
    const source = createSourceArtifact({
      adapterId: adapter.id,
      filename: 'private.json',
      format: 'json',
      checksum: 'sha256:private',
      sizeBytes: 20,
      retain: false,
      tempPath: join(home, 'private.json'),
      mimeType: 'application/json',
    });
    const database = openDatabase();
    database.sqlite
      .prepare(
        "UPDATE source_artifacts SET status='ready',encrypted_path=?,profile_json=? WHERE id=?",
      )
      .run(
        join(home, 'retained', 'private.enc'),
        JSON.stringify({
          rowCount: 1,
          fieldCount: 1,
          fingerprint: 'sha256:private-profile',
          fields: [
            {
              name: 'email',
              inferredType: 'string',
              minimum: '1',
              maximum: '9',
              median: '5',
              commonValues: [{ value: 'person@example.com', count: 1 }],
              maskedSamples: ['<EMAIL>'],
            },
          ],
          previewRows: [
            { index: 0, kinds: ['representative'], values: { email: '<EMAIL>' } },
          ],
        }),
        source.id,
      );
    database.sqlite.close();

    const app = await buildApp();
    const rawResponse = await app.inject({
      method: 'GET',
      url: `/api/v1/adapters/${adapter.id}`,
    });
    expect(rawResponse.statusCode).toBe(200);
    expect(rawResponse.json().sources[0]).not.toHaveProperty('encryptedPath');
    expect(rawResponse.body).not.toContain(join(home, 'retained'));

    const restricted = openDatabase();
    restricted.sqlite
      .prepare("UPDATE memberships SET raw_data_access=0 WHERE user_id='usr_local'")
      .run();
    restricted.sqlite.close();

    const redactedResponse = await app.inject({
      method: 'GET',
      url: `/api/v1/adapters/${adapter.id}`,
    });
    expect(redactedResponse.statusCode).toBe(200);
    const redacted = redactedResponse.json().sources[0];
    expect(redacted).not.toHaveProperty('encryptedPath');
    expect(redacted.profile.previewRows).toEqual([]);
    expect(redacted.profile.fields[0]).not.toHaveProperty('commonValues');
    expect(redacted.profile.fields[0]).not.toHaveProperty('maskedSamples');
    expect(redacted.profile.fields[0]).not.toHaveProperty('minimum');
    expect(redacted.profile.fields[0]).not.toHaveProperty('maximum');
    expect(redacted.profile.fields[0]).not.toHaveProperty('median');
    expect(redactedResponse.body).not.toContain('person@example.com');

    const portable = await app.inject({
      method: 'GET',
      url: `/api/v1/projects/${project.id}/export`,
    });
    expect(portable.statusCode).toBe(200);
    expect(portable.body).not.toContain('person@example.com');
    const valueBearing = await app.inject({
      method: 'GET',
      url: `/api/v1/projects/${project.id}/export?includeProfileValues=true`,
    });
    expect(valueBearing.statusCode).toBe(403);

    const drift = await app.inject({
      method: 'POST',
      url: '/api/v1/contracts/missing/drift',
      payload: { sourceArtifactId: source.id },
    });
    expect(drift.statusCode).toBe(403);
    await app.close();
  });

  it('requires both an owner or admin role and raw-data access for value-bearing project exports', async () => {
    const home = mkdtempSync(join(tmpdir(), 'morphism-api-project-export-auth-'));
    homes.push(home);
    process.env.MORPHISM_HOME = home;
    migrateDatabase();
    const project = createProject({ name: 'Restricted portability' });
    const adapter = createAdapter(project.id, { name: 'Private export' })!;
    const source = createSourceArtifact({
      adapterId: adapter.id,
      filename: 'private.json',
      format: 'json',
      checksum: 'sha256:private-export',
      sizeBytes: 20,
      retain: false,
      tempPath: join(home, 'private-export.json'),
      mimeType: 'application/json',
    });
    const database = openDatabase();
    database.sqlite
      .prepare("UPDATE source_artifacts SET status='ready',profile_json=? WHERE id=?")
      .run(
        JSON.stringify({
          fields: [
            {
              name: 'email',
              inferredType: 'string',
              commonValues: [{ value: 'private@example.test', count: 1 }],
            },
          ],
          previewRows: [],
        }),
        source.id,
      );
    database.sqlite.close();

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
        email: 'viewer@example.test',
        displayName: 'Raw-data viewer',
        password: 'viewer-password-2026',
        role: 'viewer',
        rawDataAccess: true,
      },
      {
        email: 'admin@example.test',
        displayName: 'Restricted admin',
        password: 'admin-password-2026',
        role: 'admin',
        rawDataAccess: false,
      },
    ]) {
      expect(
        (await app.inject({ method: 'POST', url: '/api/v1/workspace/members', payload: member }))
          .statusCode,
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
    const exportUrl = `/api/v1/projects/${project.id}/export?includeProfileValues=true`;
    const viewerCookie = await login('viewer@example.test', 'viewer-password-2026');
    expect(
      (
        await app.inject({ method: 'GET', url: exportUrl, headers: { cookie: viewerCookie } })
      ).statusCode,
    ).toBe(403);
    const adminCookie = await login('admin@example.test', 'admin-password-2026');
    expect(
      (
        await app.inject({ method: 'GET', url: exportUrl, headers: { cookie: adminCookie } })
      ).statusCode,
    ).toBe(403);
    const ownerCookie = await login('owner@morphism.local', 'owner-password-2026');
    const ownerExport = await app.inject({
      method: 'GET',
      url: exportUrl,
      headers: { cookie: ownerCookie },
    });
    expect(ownerExport.statusCode).toBe(200);
    expect(ownerExport.body).toContain('private@example.test');
    await app.close();
  });

  it('registers Mistral as a first-class AI provider', async () => {
    const home = mkdtempSync(join(tmpdir(), 'morphism-api-mistral-provider-'));
    homes.push(home);
    process.env.MORPHISM_HOME = home;

    const app = await buildApp();
    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/ai/providers',
      payload: {
        provider: 'mistral',
        model: 'mistral-large-latest',
        privacyAcknowledged: true,
      },
    });

    expect(response.statusCode).toBe(201);
    expect(response.json()).toMatchObject({
      provider: 'mistral',
      model: 'mistral-large-latest',
      endpointHost: 'api.mistral.ai',
    });
    await app.close();
  });

  it('migrates a stale local database before routes use newly added tables', async () => {
    const home = mkdtempSync(join(tmpdir(), 'morphism-api-stale-database-'));
    homes.push(home);
    process.env.MORPHISM_HOME = home;
    migrateDatabase();

    const stale = openDatabase();
    stale.sqlite.exec("DROP TABLE ai_analysis_tasks; UPDATE system_state SET value='0008' WHERE key='schema_version';");
    stale.sqlite.close();

    const app = await buildApp();
    const migrated = openDatabase();
    expect(
      migrated.sqlite
        .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='ai_analysis_tasks'")
        .get(),
    ).toEqual({ name: 'ai_analysis_tasks' });
    expect(
      migrated.sqlite.prepare("SELECT value FROM system_state WHERE key='schema_version'").get(),
    ).toEqual({ value: '0010' });
    migrated.sqlite.close();
    await app.close();
  });

  it('queues an idempotent production execution, runs it in the worker, and serves verifiable artifacts', async () => {
    const home = mkdtempSync(join(tmpdir(), 'morphism-api-execution-'));
    homes.push(home);
    process.env.MORPHISM_HOME = home;
    migrateDatabase();
    const project = createProject({ name: 'Execution test' });
    const adapter = createAdapter(project.id, { name: 'Supplier catalogue' })!;
    const draft = getContractVersion(adapter.activeDraftVersionId)!;
    const example = parseContractYaml(
      readFileSync(
        new URL('../../../examples/supplier-catalogue/contract.yaml', import.meta.url),
        'utf8',
      ),
    );
    const published = publishContractVersion({
      contractId: draft.id,
      semanticVersion: '1.0.0',
      contract: { ...example, metadata: { ...example.metadata, status: 'published' } },
      actorId: 'usr_local',
      expectedDraftChecksum: contractChecksum(draft.contract),
    })!.published;
    const app = await buildApp();
    const boundary = '----morphism-execution-test';
    const input = readFileSync(
      new URL('../../../examples/supplier-catalogue/fixtures/core.input.json', import.meta.url),
    );
    const payload = Buffer.concat([
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="input.json"\r\nContent-Type: application/json\r\n\r\n`,
      ),
      input,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);
    const request = {
      method: 'POST' as const,
      url: `/api/v1/contracts/${published.id}/execute?format=json&lineage=true`,
      headers: {
        'content-type': `multipart/form-data; boundary=${boundary}`,
        'idempotency-key': 'execution-test-one',
      },
      payload,
    };
    const queued = await app.inject(request);
    expect(queued.statusCode).toBe(202);
    const execution = queued.json() as { id: string; production: boolean };
    expect(execution.production).toBe(true);
    expect(queued.body).not.toContain(home);
    expect(queued.json()).toMatchObject({
      artifacts: { output: false, report: false, html: false, lineage: false, rejected: false },
    });
    expect((await app.inject(request)).json()).toMatchObject({ id: execution.id });

    const workspace = fileURLToPath(new URL('../../../', import.meta.url));
    const worker = spawn(
      process.execPath,
      ['--import', 'tsx', fileURLToPath(new URL('../../worker/src/worker.ts', import.meta.url))],
      { cwd: workspace, env: { ...process.env, MORPHISM_HOME: home }, stdio: 'pipe' },
    );
    let workerOutput = '';
    worker.stdout.on('data', (chunk) => {
      workerOutput += String(chunk);
    });
    worker.stderr.on('data', (chunk) => {
      workerOutput += String(chunk);
    });
    let completed: Record<string, unknown> | undefined;
    for (let attempt = 0; attempt < 80; attempt += 1) {
      await new Promise((done) => setTimeout(done, 50));
      if (worker.exitCode !== null)
        throw new Error(`Worker exited with ${worker.exitCode}: ${workerOutput}`);
      const response = await app.inject({
        method: 'GET',
        url: `/api/v1/executions/${execution.id}`,
      });
      const current = response.json() as Record<string, unknown>;
      if (['completed', 'failed'].includes(String(current.status))) {
        completed = current;
        break;
      }
    }
    worker.kill('SIGTERM');
    await new Promise<void>((done) => worker.once('exit', () => done()));
    expect(completed).toMatchObject({
      status: 'completed',
      production: true,
      acceptedRows: 2,
      rejectedRows: 0,
      progress: 100,
      artifacts: { output: true, report: true, html: true, lineage: true, rejected: true },
    });
    expect(JSON.stringify(completed)).not.toContain(home);
    const output = await app.inject({
      method: 'GET',
      url: `/api/v1/executions/${execution.id}/artifacts/output`,
    });
    expect(output.statusCode).toBe(200);
    expect(output.json()).toEqual(
      JSON.parse(
        readFileSync(
          new URL(
            '../../../examples/supplier-catalogue/fixtures/core.expected.json',
            import.meta.url,
          ),
          'utf8',
        ),
      ),
    );
    const exported = await app.inject({
      method: 'POST',
      url: `/api/v1/contracts/${published.id}/export`,
    });
    expect(exported.statusCode).toBe(201);
    expect(exported.json()).toMatchObject({ contractId: published.id });
    expect(exported.json()).not.toHaveProperty('directory');
    expect(exported.body).not.toContain(home);
    await app.close();
  }, 15_000);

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
    let returnNoOutput = false;
    const app = await buildApp({
      runMappingAI: async () => {
        if (returnNoOutput)
          throw Object.assign(new Error('No output generated.'), {
            name: 'AI_NoOutputGeneratedError',
          });
        return {
          response,
          usage: { inputTokens: 120, outputTokens: 80 },
          responseFingerprint: 'sha256:mock-response',
        };
      },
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
    expect(JSON.stringify(preview.outboundPayload)).not.toContain('fixture_payment_secret_not_real');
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
    expect(run.statusCode).toBe(202);
    const completed = await waitForAIAnalysisTask(app, run.json().taskId as string);
    expect(completed).toMatchObject({
      status: 'completed',
      result: {
        proposals: [
        {
          target: 'price.amount',
          status: 'needs_clarification',
          suggestion: { human_approval_required: true },
        },
        ],
      },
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
    returnNoOutput = true;
    const noOutput = await app.inject({
      method: 'POST',
      url: `/api/v1/adapters/${adapter.id}/suggestions/ai/run`,
      payload: { providerConfigId: provider.id, previewFingerprint: preview.contextFingerprint },
    });
    expect(noOutput.statusCode).toBe(202);
    const failed = await waitForAIAnalysisTask(app, noOutput.json().taskId as string);
    expect(failed).toMatchObject({
      status: 'failed',
      failure: {
        code: 'INVALID_PROVIDER_RESPONSE',
        message: 'Provider returned an invalid mapping proposal.',
      },
    });
    await app.close();
  });

  it('returns a safe provider connection error instead of a generic server failure', async () => {
    const home = mkdtempSync(join(tmpdir(), 'morphism-api-provider-error-'));
    homes.push(home);
    process.env.MORPHISM_HOME = home;
    migrateDatabase();
    const app = await buildApp({
      resolveModelCapabilities: async () => ({
        outputTokenLimit: 12_345,
        supportsStructuredOutput: true,
        discoveredAt: new Date().toISOString(),
        source: 'provider' as const,
      }),
      testProviderConnection: async ({ runtime }) => {
        expect(runtime).toMatchObject({ maxOutputTokens: 12_345 });
        throw Object.assign(new Error('Remote endpoint echoed credential test-key.'), {
          statusCode: 400,
          responseBody: JSON.stringify({
            error: { message: 'Remote endpoint echoed credential test-key.' },
          }),
        });
      },
    });
    const provider = await app.inject({
      method: 'POST',
      url: '/api/v1/ai/providers',
      payload: {
        provider: 'gemini',
        model: 'gemini-3.5-flash',
        apiKey: 'test-key',
        privacyAcknowledged: true,
      },
    });

    const result = await app.inject({
      method: 'POST',
      url: `/api/v1/ai/providers/${provider.json().id}/test`,
      payload: {},
    });
    expect(result.statusCode).toBe(400);

    const preview = await app.inject({
      method: 'POST',
      url: `/api/v1/ai/providers/${provider.json().id}/test-preview`,
    });
    expect(preview.statusCode).toBe(200);
    expect(preview.json()).toMatchObject({
      environment: 'development',
      method: 'POST',
      credentialStorage: 'session',
      sideEffect: expect.stringMatching(/connection verification/i),
    });
    expect(preview.body).not.toContain('test-key');

    const confirmed = await app.inject({
      method: 'POST',
      url: `/api/v1/ai/providers/${provider.json().id}/test`,
      payload: { confirmationToken: preview.json().confirmationToken },
    });

    expect(confirmed.statusCode).toBe(502);
    expect(confirmed.json()).toMatchObject({
      error: {
        message:
          'Provider connection test failed (HTTP 400). Check the provider, model, endpoint, and credential, then retry.',
      },
    });
    expect(confirmed.body).not.toContain('test-key');
    const reused = await app.inject({
      method: 'POST',
      url: `/api/v1/ai/providers/${provider.json().id}/test`,
      payload: { confirmationToken: preview.json().confirmationToken },
    });
    expect(reused.statusCode).toBe(409);

    const unsafeEndpoint = await app.inject({
      method: 'POST',
      url: '/api/v1/ai/providers',
      payload: {
        provider: 'openai_compatible',
        model: 'local-model',
        endpoint: 'http://localhost:11434/v1?api_key=SUPERSECRET',
        privacyAcknowledged: true,
        customEndpointAcknowledged: true,
      },
    });
    expect(unsafeEndpoint.statusCode).toBe(400);
    expect(unsafeEndpoint.body).not.toContain('SUPERSECRET');
    await app.close();
  });

  it('enforces team roles and publishes only after reviewer approval while preserving the version', async () => {
    const home = mkdtempSync(join(tmpdir(), 'morphism-api-governance-'));
    homes.push(home);
    process.env.MORPHISM_HOME = home;
    migrateDatabase();
    const app = await buildApp();

    const project = (
      await app.inject({
        method: 'POST',
        url: '/api/v1/projects',
        payload: { name: 'Governed catalogue' },
      })
    ).json() as { id: string };
    const adapter = (
      await app.inject({
        method: 'POST',
        url: `/api/v1/projects/${project.id}/adapters`,
        payload: { name: 'Products' },
      })
    ).json() as { id: string; activeDraftVersionId: string };
    expect(
      (
        await app.inject({
          method: 'POST',
          url: `/api/v1/adapters/${adapter.id}/target-schema`,
          payload: {
            name: 'Marketplace',
            mode: 'json_schema',
            value: {
              type: 'object',
              required: ['product'],
              properties: {
                product: {
                  type: 'object',
                  required: ['sku'],
                  properties: { sku: { type: 'string' } },
                },
              },
            },
          },
        })
      ).statusCode,
    ).toBe(201);
    const source = createSourceArtifact({
      adapterId: adapter.id,
      filename: 'catalogue.json',
      format: 'json',
      checksum: 'sha256:catalogue-v1',
      sizeBytes: 20,
      retain: false,
      tempPath: join(home, 'catalogue.json'),
      mimeType: 'application/json',
    });
    const { sqlite } = openDatabase();
    sqlite
      .prepare(
        "UPDATE source_artifacts SET status='ready',row_count=1,field_count=1,profile_json=? WHERE id=?",
      )
      .run(
        JSON.stringify({
          fingerprint: 'sha256:profile-v1',
          rowCount: 1,
          fieldCount: 1,
          fields: [
            {
              name: 'item_code',
              inferredType: 'string',
              nullPercentage: 0,
              candidateIdentifier: true,
              candidateEnum: false,
              commonValues: [{ value: 'SKU-1', count: 1 }],
              sensitiveKinds: [],
              neverShareable: false,
            },
          ],
          previewRows: [{ index: 0, kinds: ['representative'], values: { item_code: 'SKU-1' } }],
        }),
        source.id,
      );
    sqlite.close();
    attachSourceToDraft(adapter.id, source.id);
    expect(
      (
        await app.inject({
          method: 'PATCH',
          url: `/api/v1/adapters/${adapter.id}/mappings`,
          payload: {
            mappings: [
              {
                id: 'sku',
                target: 'product.sku',
                sources: ['item_code'],
                transform: { op: 'identity', input: { op: 'field', name: 'item_code' } },
                status: 'approved',
                locked: true,
                reversible: 'full',
              },
            ],
            ignoredSources: [],
          },
        })
      ).statusCode,
    ).toBe(200);
    expect(
      (
        await app.inject({
          method: 'PATCH',
          url: `/api/v1/adapters/${adapter.id}/quality`,
          payload: {
            failurePolicy: 'quarantine',
            validations: [],
            reconciliation: [],
            fixtures: [
              {
                id: 'golden',
                name: 'Golden row',
                input: [{ item_code: 'SKU-1' }],
                expected: [{ product: { sku: 'SKU-1' } }],
                origin: 'golden',
                accepted: true,
              },
            ],
          },
        })
      ).statusCode,
    ).toBe(200);

    const clarification = await app.inject({
      method: 'POST',
      url: `/api/v1/contracts/${adapter.activeDraftVersionId}/clarifications`,
      payload: {
        mappingRuleId: 'sku',
        question: 'Is item_code the canonical SKU?',
        reason: 'The supplier must confirm identifier semantics.',
        responseSchema: { type: 'boolean' },
        context: { field: 'item_code', sample: '<IDENTIFIER>' },
        sensitivity: 'internal',
      },
    });
    expect(clarification.statusCode).toBe(201);
    const clarificationId = clarification.json().id as string;
    const packet = await app.inject({
      method: 'GET',
      url: `/api/v1/contracts/${adapter.activeDraftVersionId}/clarifications/export?format=html`,
    });
    expect(packet.statusCode).toBe(200);
    expect(packet.body).toContain('Export answers as JSON');
    const imported = await app.inject({
      method: 'POST',
      url: `/api/v1/contracts/${adapter.activeDraftVersionId}/clarifications/import`,
      payload: {
        answers: [
          {
            id: clarificationId,
            answer: true,
            authorLabel: 'Supplier operations',
            answeredAt: '2026-07-10T12:00:00.000Z',
          },
        ],
      },
    });
    expect(imported.statusCode).toBe(200);
    expect(imported.json()).toMatchObject({
      suggestions: [
        { clarificationId, answer: true, status: 'suggested', automaticallyApplied: false },
      ],
    });

    const members = [
      {
        email: 'owner@morphism.local',
        displayName: 'Local owner',
        password: 'owner-password-2026',
        role: 'owner',
        rawDataAccess: true,
      },
      {
        email: 'mapper@example.test',
        displayName: 'Mapper',
        password: 'mapper-password-2026',
        role: 'mapper',
        rawDataAccess: true,
      },
      {
        email: 'reviewer@example.test',
        displayName: 'Reviewer',
        password: 'reviewer-password-2026',
        role: 'reviewer',
        rawDataAccess: false,
      },
    ];
    for (const member of members)
      expect(
        (await app.inject({ method: 'POST', url: '/api/v1/workspace/members', payload: member }))
          .statusCode,
      ).toBe(201);
    expect(
      (
        await app.inject({
          method: 'PATCH',
          url: '/api/v1/workspace',
          payload: { name: 'Team workspace', mode: 'team', approval: 'one_reviewer' },
        })
      ).statusCode,
    ).toBe(200);
    expect((await app.inject({ method: 'GET', url: '/api/v1/projects' })).statusCode).toBe(401);

    const login = async (email: string, password: string) => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: { email, password },
      });
      expect(response.statusCode).toBe(200);
      return String(response.headers['set-cookie']).split(';')[0]!;
    };
    const mapperCookie = await login('mapper@example.test', 'mapper-password-2026');
    expect(
      (
        await app.inject({
          method: 'POST',
          url: '/api/v1/ai/providers',
          headers: { cookie: mapperCookie },
          payload: { provider: 'openai', model: 'test', privacyAcknowledged: true },
        })
      ).statusCode,
    ).toBe(403);
    expect(
      (
        await app.inject({
          method: 'POST',
          url: `/api/v1/contracts/${adapter.activeDraftVersionId}/request-approval`,
          headers: { cookie: mapperCookie },
        })
      ).statusCode,
    ).toBe(200);
    expect(
      (
        await app.inject({
          method: 'POST',
          url: `/api/v1/contracts/${adapter.activeDraftVersionId}/publish`,
          headers: { cookie: mapperCookie },
          payload: { semanticVersion: '1.0.0', confirmedChange: 'major' },
        })
      ).statusCode,
    ).toBe(403);

    const reviewerCookie = await login('reviewer@example.test', 'reviewer-password-2026');
    expect(
      (
        await app.inject({
          method: 'GET',
          url: `/api/v1/sources/${source.id}`,
          headers: { cookie: reviewerCookie },
        })
      ).statusCode,
    ).toBe(403);
    expect(
      (
        await app.inject({
          method: 'GET',
          url: '/api/v1/ai/tasks/missing',
          headers: { cookie: reviewerCookie },
        })
      ).statusCode,
    ).toBe(403);
    expect(
      (
        await app.inject({
          method: 'POST',
          url: `/api/v1/contracts/${adapter.activeDraftVersionId}/approve`,
          headers: { cookie: reviewerCookie },
          payload: { decision: 'approved', comment: 'Checks and mappings reviewed.' },
        })
      ).statusCode,
    ).toBe(200);

    const ownerCookie = await login('owner@morphism.local', 'owner-password-2026');
    const publication = await app.inject({
      method: 'POST',
      url: `/api/v1/contracts/${adapter.activeDraftVersionId}/publish`,
      headers: { cookie: ownerCookie },
      payload: { semanticVersion: '1.0.0', confirmedChange: 'major' },
    });
    expect(publication.statusCode).toBe(200);
    expect(publication.json()).toMatchObject({
      published: { status: 'published', semanticVersion: '1.0.0' },
      selfApproved: false,
    });
    const publishedChecksum = publication.json().published.checksum as string;
    const versions = await app.inject({
      method: 'GET',
      url: `/api/v1/adapters/${adapter.id}/versions`,
      headers: { cookie: reviewerCookie },
    });
    expect(versions.statusCode).toBe(200);
    expect(versions.json().versions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: adapter.activeDraftVersionId,
          status: 'published',
          checksum: publishedChecksum,
        }),
        expect.objectContaining({ status: 'draft' }),
      ]),
    );
    const audit = await app.inject({
      method: 'GET',
      url: '/api/v1/audit',
      headers: { cookie: reviewerCookie },
    });
    expect(audit.statusCode).toBe(200);
    expect(audit.json()).toMatchObject({ chainValid: true });
    expect(audit.json().events.map((event: { action: string }) => event.action)).toEqual(
      expect.arrayContaining(['approval.requested', 'approval.approved', 'contract.published']),
    );

    const v2Source = createSourceArtifact({
      adapterId: adapter.id,
      filename: 'catalogue-v2.json',
      format: 'json',
      checksum: 'sha256:catalogue-v2',
      sizeBytes: 30,
      retain: false,
      tempPath: join(home, 'catalogue-v2.json'),
      mimeType: 'application/json',
    });
    const v2Database = openDatabase();
    v2Database.sqlite
      .prepare(
        "UPDATE source_artifacts SET status='ready',row_count=1,field_count=2,profile_json=? WHERE id=?",
      )
      .run(
        JSON.stringify({
          fingerprint: 'sha256:profile-v2',
          rowCount: 1,
          fieldCount: 2,
          fields: [
            {
              name: 'product_code',
              inferredType: 'string',
              nullPercentage: 0,
              candidateIdentifier: true,
              candidateEnum: false,
              commonValues: [{ value: 'SKU-1', count: 1 }],
            },
            {
              name: 'country_of_origin',
              inferredType: 'string',
              nullPercentage: 0,
              candidateIdentifier: false,
              candidateEnum: true,
              commonValues: [{ value: 'IN', count: 1 }],
            },
          ],
          previewRows: [
            {
              index: 0,
              kinds: ['representative'],
              values: { product_code: 'SKU-1', country_of_origin: 'IN' },
            },
          ],
        }),
        v2Source.id,
      );
    v2Database.sqlite.close();
    const drift = await app.inject({
      method: 'POST',
      url: `/api/v1/contracts/${adapter.activeDraftVersionId}/drift`,
      headers: { cookie: mapperCookie },
      payload: { sourceArtifactId: v2Source.id },
    });
    expect(drift.statusCode).toBe(200);
    expect(drift.json()).toMatchObject({
      publishedUnchanged: true,
      report: {
        blocking: true,
        findings: expect.arrayContaining([
          expect.objectContaining({
            kind: 'likely_rename',
            field: 'item_code',
            candidate: 'product_code',
            blocking: true,
          }),
          expect.objectContaining({ kind: 'added', field: 'country_of_origin' }),
        ]),
      },
      draft: { status: 'draft', sourceArtifactId: v2Source.id },
    });
    const afterDrift = await app.inject({
      method: 'GET',
      url: `/api/v1/adapters/${adapter.id}/versions`,
      headers: { cookie: reviewerCookie },
    });
    expect(
      afterDrift
        .json()
        .versions.find((version: { id: string }) => version.id === adapter.activeDraftVersionId),
    ).toMatchObject({ status: 'published', checksum: publishedChecksum });
    await app.close();
  });

  it('permits a visibly marked personal-mode self-approval and publication', async () => {
    const home = mkdtempSync(join(tmpdir(), 'morphism-api-personal-publish-'));
    homes.push(home);
    process.env.MORPHISM_HOME = home;
    migrateDatabase();
    const { sqlite } = openDatabase();
    const timestamp = '2026-07-10T00:00:00.000Z';
    const targetSchema = {
      type: 'object',
      required: ['sku'],
      properties: { sku: { type: 'string' } },
    };
    const profile = {
      fingerprint: 'sha256:personal-source',
      rowCount: 1,
      fieldCount: 1,
      fields: [
        {
          name: 'item_code',
          inferredType: 'string',
          nullPercentage: 0,
          candidateIdentifier: true,
          candidateEnum: false,
          commonValues: [{ value: 'SKU-1', count: 1 }],
        },
      ],
      previewRows: [{ index: 0, kinds: ['representative'], values: { item_code: 'SKU-1' } }],
    };
    const draft = {
      spec: 'morphism.contract.v1',
      metadata: { name: 'Personal catalogue', version: '0.1.0', status: 'draft' },
      mappings: [
        {
          id: 'sku',
          target: 'sku',
          sources: ['item_code'],
          transform: { op: 'identity', input: { op: 'field', name: 'item_code' } },
          status: 'approved',
          reversible: 'full',
        },
      ],
      validations: [],
      reconciliation: [
        {
          id: 'sku_unique_total',
          op: 'unique_count',
          field: 'sku',
          expected: 2,
          severity: 'error',
        },
      ],
      quality: {
        failurePolicy: 'quarantine',
        fixtures: [
          {
            id: 'golden',
            name: 'Golden row',
            input: [{ item_code: 'SKU-1' }],
            expected: [{ sku: 'SKU-1' }],
            origin: 'golden',
            accepted: true,
          },
        ],
      },
    };
    sqlite.exec('BEGIN IMMEDIATE');
    sqlite
      .prepare(
        "INSERT INTO projects(id,organisation_id,name,description,partner_name,status,created_by,created_at,updated_at) VALUES ('prj_personal','org_local','Personal','','','active','usr_local',?,?)",
      )
      .run(timestamp, timestamp);
    sqlite
      .prepare(
        "INSERT INTO adapters(id,project_id,name,description,active_draft_version_id,created_at,updated_at) VALUES ('adp_personal','prj_personal','Catalogue','','ctv_personal',?,?)",
      )
      .run(timestamp, timestamp);
    sqlite
      .prepare(
        "INSERT INTO source_artifacts(id,adapter_id,filename,format,checksum,size_bytes,row_count,field_count,retention_mode,profile_json,status,created_by,created_at) VALUES ('src_personal','adp_personal','source.json','json','sha256:source',20,1,1,'temporary',?,'ready','usr_local',?)",
      )
      .run(JSON.stringify(profile), timestamp);
    sqlite
      .prepare(
        "INSERT INTO target_schemas(id,organisation_id,name,version,schema_json,checksum,created_by,created_at) VALUES ('tgt_personal','org_local','Target',1,?,'sha256:target','usr_local',?)",
      )
      .run(JSON.stringify(targetSchema), timestamp);
    sqlite
      .prepare(
        "INSERT INTO contract_versions(id,adapter_id,status,contract_json,source_artifact_id,target_schema_id,created_by,created_at) VALUES ('ctv_personal','adp_personal','draft',?,'src_personal','tgt_personal','usr_local',?)",
      )
      .run(JSON.stringify(draft), timestamp);
    sqlite.exec('COMMIT');
    sqlite.close();
    const app = await buildApp();
    const exceptionRequest = await app.inject({
      method: 'POST',
      url: '/api/v1/contracts/ctv_personal/reconciliation-exceptions',
      payload: {
        reconciliationId: 'sku_unique_total',
        reason: 'The approved golden fixture intentionally covers one canonical identifier.',
      },
    });
    expect(exceptionRequest.statusCode).toBe(201);
    const exceptionId = exceptionRequest.json().id as string;
    const exceptionApproval = await app.inject({
      method: 'POST',
      url: `/api/v1/contracts/ctv_personal/reconciliation-exceptions/${exceptionId}/approve`,
      payload: { decision: 'approved', comment: 'Reviewed as a version-scoped exception.' },
    });
    expect(exceptionApproval.statusCode).toBe(200);
    expect(exceptionApproval.json()).toMatchObject({ status: 'approved' });
    const approval = await app.inject({
      method: 'POST',
      url: '/api/v1/contracts/ctv_personal/approve',
      payload: { decision: 'approved', comment: 'Owner reviewed the local contract.' },
    });
    expect(approval.statusCode).toBe(200);
    expect(approval.json()).toMatchObject({ selfApproval: true, actorRole: 'owner' });
    const publication = await app.inject({
      method: 'POST',
      url: '/api/v1/contracts/ctv_personal/publish',
      payload: { semanticVersion: '1.0.0', confirmedChange: 'major' },
    });
    expect(publication.statusCode).toBe(200);
    expect(publication.json()).toMatchObject({
      published: { semanticVersion: '1.0.0', status: 'published' },
      draft: {
        contract: { quality: { reconciliation_exceptions: [] } },
      },
      selfApproved: true,
    });
    await app.close();
  });
});
