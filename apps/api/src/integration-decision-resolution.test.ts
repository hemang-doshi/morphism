import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import {
  attachSourceToDraft,
  attachTargetSchema,
  appendAudit,
  createIntegration,
  createIntegrationVerificationRun,
  createSourceArtifact,
  getAdapter,
  migrateDatabase,
  openDatabase,
  saveMappingDraft,
} from '@morphism/database';
import { contractChecksum } from '@morphism/governance';

import { buildApp } from './app.js';

const homes: string[] = [];

afterEach(() => {
  delete process.env.MORPHISM_HOME;
  for (const home of homes.splice(0)) rmSync(home, { recursive: true, force: true });
});

function contractReadyIntegration(home: string) {
  const integration = createIntegration({ name: 'Manual mapping decisions' });
  const source = createSourceArtifact({
    adapterId: integration.id,
    filename: 'supplier.json',
    format: 'json',
    checksum: 'sha256:supplier',
    sizeBytes: 20,
    retain: false,
    tempPath: join(home, 'supplier.json'),
    mimeType: 'application/json',
  });
  attachTargetSchema(integration.id, {
    name: 'Product target',
    schema: {
      type: 'object',
      properties: { sku: { type: 'string' }, title: { type: 'string' } },
      required: ['sku'],
    },
  });
  const database = openDatabase();
  database.sqlite
    .prepare("UPDATE source_artifacts SET status='ready',profile_json=? WHERE id=?")
    .run(
      JSON.stringify({
        fingerprint: 'sha256:profile',
        fields: [
          { name: 'item_code', inferredType: 'string' },
          { name: 'name', inferredType: 'string' },
        ],
        previewRows: [],
      }),
      source.id,
    );
  database.sqlite.close();
  attachSourceToDraft(integration.id, source.id);
  return integration;
}

function saveCurrentMappingDraft(
  integrationId: string,
  input: { mappings: unknown[]; ignoredSources: Array<{ name: string; reason?: string }> },
) {
  const workspace = getAdapter(integrationId)!;
  return saveMappingDraft(integrationId, input, 'usr_local', {
    activeDraftVersionId: workspace.adapter.activeDraftVersionId,
    expectedDraftChecksum: contractChecksum(workspace.draft),
  });
}

describe('Integration decision resolution', () => {
  it('materializes a required target from a validated source and closed transform', async () => {
    const home = mkdtempSync(join(tmpdir(), 'morphism-required-target-decision-'));
    homes.push(home);
    process.env.MORPHISM_HOME = home;
    migrateDatabase();
    const integration = contractReadyIntegration(home);
    saveCurrentMappingDraft(integration.id, {
      mappings: [
        {
          id: 'retired_sku',
          target: 'sku',
          sources: ['item_code'],
          transform: { op: 'identity', input: { op: 'field', name: 'item_code' } },
          status: 'deprecated',
          reversible: 'full',
        },
      ],
      ignoredSources: [],
    });
    const app = await buildApp();

    const initial = await app.inject({
      method: 'GET',
      url: `/api/v1/integrations/${integration.id}/decisions`,
    });
    expect(initial.statusCode).toBe(200);
    expect(initial.json()).toMatchObject({
      items: [
        expect.objectContaining({
          id: 'target:sku',
          options: [
            expect.objectContaining({ id: 'map_source' }),
            expect.objectContaining({ id: 'defer' }),
          ],
          sourceRefs: [
            { path: 'item_code', label: 'item_code' },
            { path: 'name', label: 'name' },
          ],
        }),
      ],
      draftChecksum: expect.stringMatching(/^sha256:/),
    });

    const stale = await app.inject({
      method: 'PATCH',
      url: `/api/v1/integrations/${integration.id}/decisions/target:sku`,
      payload: {
        optionId: 'map_source',
        promoteToRule: false,
        expectedDraftChecksum: 'sha256:stale',
        answer: { kind: 'field_mapping', source: 'item_code', operation: 'identity' },
      },
    });
    expect(stale.statusCode).toBe(409);

    const unknownSource = await app.inject({
      method: 'PATCH',
      url: `/api/v1/integrations/${integration.id}/decisions/target:sku`,
      payload: {
        optionId: 'map_source',
        promoteToRule: false,
        expectedDraftChecksum: initial.json().draftChecksum,
        answer: { kind: 'field_mapping', source: 'invented_source', operation: 'identity' },
      },
    });
    expect(unknownSource.statusCode).toBe(400);
    expect(unknownSource.json().error.message).toMatch(/unknown source field/i);

    const resolved = await app.inject({
      method: 'PATCH',
      url: `/api/v1/integrations/${integration.id}/decisions/target:sku`,
      payload: {
        optionId: 'map_source',
        promoteToRule: false,
        expectedDraftChecksum: initial.json().draftChecksum,
        answer: { kind: 'field_mapping', source: 'item_code', operation: 'identity' },
      },
    });
    expect(resolved.statusCode).toBe(200);
    expect(resolved.json()).toMatchObject({ applied: true, decision: null });
    expect((getAdapter(integration.id)?.draft as { mappings: unknown[] }).mappings).toEqual([
      expect.objectContaining({
        target: 'sku',
        sources: ['item_code'],
        transform: { op: 'identity', input: { op: 'field', name: 'item_code' } },
        status: 'approved',
        locked: true,
        reversible: 'full',
        lossy: false,
      }),
    ]);

    await app.close();
  });

  it('requires an invalid mapping to be corrected against the source and destination schemas', async () => {
    const home = mkdtempSync(join(tmpdir(), 'morphism-invalid-mapping-decision-'));
    homes.push(home);
    process.env.MORPHISM_HOME = home;
    migrateDatabase();
    const integration = contractReadyIntegration(home);
    saveCurrentMappingDraft(integration.id, {
      mappings: [
        {
          id: 'map_title',
          target: 'title',
          sources: ['invented_source'],
          transform: { op: 'field', name: 'invented_source' },
          status: 'invalid',
          reversible: 'none',
        },
      ],
      ignoredSources: [],
    });
    const app = await buildApp();

    const initial = await app.inject({
      method: 'GET',
      url: `/api/v1/integrations/${integration.id}/decisions`,
    });
    const invalid = initial
      .json()
      .items.find((item: { id: string }) => item.id === 'mapping:map_title');
    expect(invalid).toMatchObject({
      category: 'validation_conflict',
      recommendation: null,
      options: [
        expect.objectContaining({ id: 'correct' }),
        expect.objectContaining({ id: 'defer' }),
      ],
    });
    expect(invalid.options).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ id: 'accept' })]),
    );

    const blindApproval = await app.inject({
      method: 'PATCH',
      url: `/api/v1/integrations/${integration.id}/decisions/mapping:map_title`,
      payload: {
        optionId: 'accept',
        promoteToRule: false,
        expectedDraftChecksum: initial.json().draftChecksum,
      },
    });
    expect(blindApproval.statusCode).toBe(400);

    const unknownCorrection = await app.inject({
      method: 'PATCH',
      url: `/api/v1/integrations/${integration.id}/decisions/mapping:map_title`,
      payload: {
        optionId: 'correct',
        promoteToRule: false,
        expectedDraftChecksum: initial.json().draftChecksum,
        answer: { kind: 'field_mapping', source: 'invented_source', operation: 'identity' },
      },
    });
    expect(unknownCorrection.statusCode).toBe(400);
    expect(unknownCorrection.json().error.message).toMatch(/unknown source field/i);

    const corrected = await app.inject({
      method: 'PATCH',
      url: `/api/v1/integrations/${integration.id}/decisions/mapping:map_title`,
      payload: {
        optionId: 'correct',
        promoteToRule: false,
        expectedDraftChecksum: initial.json().draftChecksum,
        answer: { kind: 'field_mapping', source: 'name', operation: 'uppercase' },
      },
    });
    expect(corrected.statusCode).toBe(200);
    expect(corrected.json()).toMatchObject({ applied: true, decision: null });
    expect((getAdapter(integration.id)?.draft as { mappings: unknown[] }).mappings).toEqual([
      expect.objectContaining({
        id: 'map_title',
        target: 'title',
        sources: ['name'],
        transform: { op: 'uppercase', input: { op: 'field', name: 'name' } },
        status: 'approved',
        locked: true,
        reversible: 'none',
        lossy: true,
      }),
    ]);

    await app.close();
  });

  it('reports every blocking check and related audit milestones without exposing metadata', async () => {
    const home = mkdtempSync(join(tmpdir(), 'morphism-integration-activity-'));
    homes.push(home);
    process.env.MORPHISM_HOME = home;
    migrateDatabase();
    const integration = contractReadyIntegration(home);
    createIntegrationVerificationRun({
      integrationId: integration.id,
      kind: 'local',
      status: 'failed',
      summary: {
        total: 4,
        passed: 1,
        failed: 3,
        warnings: 0,
        checks: [
          { id: 'required-sku', status: 'failed', blocking: true },
          { id: 'schema-title', status: 'failed', blocking: true },
          { id: 'fixture-one', status: 'failed', blocking: true },
          { id: 'deterministic', status: 'passed', blocking: true },
        ],
      },
    });
    appendAudit(
      'contract.exported',
      'contract_version',
      integration.activeDraftVersionId,
      { absolutePath: join(home, 'exports', 'package.zip') },
      'usr_local',
    );
    appendAudit(
      'integration.rule_deleted',
      'integration_rule',
      'irl_deleted',
      { integrationId: integration.id, rawRule: 'private rule text' },
      'usr_local',
    );
    appendAudit(
      'execution.completed',
      'execution',
      'exe_completed',
      {
        contractVersionId: integration.activeDraftVersionId,
        outputPath: join(home, 'runtime', 'output.ndjson'),
      },
      'usr_local',
    );
    const app = await buildApp();

    const readiness = await app.inject({
      method: 'GET',
      url: `/api/v1/integrations/${integration.id}/readiness`,
    });
    expect(readiness.statusCode).toBe(200);
    expect(readiness.json()).toMatchObject({ blockingFailureCount: 3 });
    const library = await app.inject({ method: 'GET', url: '/api/v1/integrations' });
    expect(library.json()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: integration.id, blockingFailureCount: 3 }),
      ]),
    );

    const activity = await app.inject({
      method: 'GET',
      url: `/api/v1/integrations/${integration.id}/activity`,
    });
    expect(activity.statusCode).toBe(200);
    expect(activity.json()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: 'audit', title: 'Package exported' }),
        expect.objectContaining({ kind: 'audit', title: 'Rule removed' }),
        expect.objectContaining({ kind: 'audit', title: 'Execution completed' }),
      ]),
    );
    expect(activity.body).not.toContain(home);
    expect(activity.body).not.toContain('private rule text');
    expect(activity.body).not.toContain('absolutePath');
    expect(activity.body).not.toContain('outputPath');

    await app.close();
  });
});
