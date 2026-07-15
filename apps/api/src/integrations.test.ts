import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import {
  attachTargetSchema,
  createAICall,
  createClarification,
  createIntegration,
  createProject,
  createSourceArtifact,
  finishAICall,
  getAdapter,
  getIntegrationRecord,
  migrateDatabase,
  queryRun,
  saveAIProviderConfig,
  saveMappingDraft,
} from '@morphism/database';
import { contractChecksum } from '@morphism/governance';

import { buildApp } from './app.js';
import { providerConfigurationRevision } from './provider-revision.js';

const homes: string[] = [];

async function saveCurrentMappingDraft(
  integrationId: string,
  input: { mappings: unknown[]; ignoredSources: Array<{ name: string; reason?: string }> },
) {
  const workspace = (await getAdapter(integrationId))!;
  return await saveMappingDraft(integrationId, input, 'usr_local', {
    activeDraftVersionId: workspace.adapter.activeDraftVersionId,
    expectedDraftChecksum: contractChecksum(workspace.draft),
  });
}

afterEach(async () => {
  delete process.env.MORPHISM_HOME;
  delete process.env.MORPHISM_OPENAI_API_KEY;
  for (const home of homes.splice(0)) rmSync(home, { recursive: true, force: true });
});

describe('Integration facade', () => {
  it('provides verified onboarding, recoverable creation, readiness, decisions, activity, and honest capabilities', async () => {
    const home = mkdtempSync(join(tmpdir(), 'morphism-api-integrations-'));
    homes.push(home);
    process.env.MORPHISM_HOME = home;
    process.env.MORPHISM_OPENAI_API_KEY = 'test-only-provider-key';
    migrateDatabase();

    const provider = await saveAIProviderConfig({
      provider: 'openai',
      model: 'gpt-5-mini',
      config: { privacyAcknowledged: true },
    });
    const callId = await createAICall({
      providerConfigId: provider.id,
      task: 'connection_test',
      promptTemplateVersion: 'connection-v1',
      contextFingerprint: 'sha256:no-project-data',
      tokenEstimate: 1,
      status: 'approved',
      metadata: {
        rawValuesIncluded: false,
        providerConfigRevision: providerConfigurationRevision(
          provider,
          'test-only-provider-key',
        ),
      },
    });
    await finishAICall(callId, {
      status: 'received',
      responseFingerprint: 'sha256:verified',
      metadata: {
        rawValuesIncluded: false,
        providerConfigRevision: providerConfigurationRevision(
          provider,
          'test-only-provider-key',
        ),
      },
    });

    const app = await buildApp();
    const before = await app.inject({ method: 'GET', url: '/api/v1/onboarding/status' });
    expect(before.statusCode).toBe(200);
    expect(before.json()).toEqual({
      providerConfigured: true,
      providerCount: 1,
      integrationCount: 0,
      hasRecoverableCreationDraft: false,
      nextRoute: '/integrations/new',
    });
    expect(before.body).not.toContain('test-only-provider-key');

    const created = await app.inject({
      method: 'POST',
      url: '/api/v1/integrations',
      payload: {
        name: 'Supplier catalogue',
        purpose: 'Normalize supplier products',
        goal: 'Map supplier products into our API contract',
      },
    });
    expect(created.statusCode).toBe(201);
    const integrationId = created.json().id as string;
    expect(integrationId).toMatch(/^adp_/);

    const list = await app.inject({ method: 'GET', url: '/api/v1/integrations' });
    expect(list.statusCode).toBe(200);
    expect(list.json()).toMatchObject([
      {
        id: integrationId,
        name: 'Supplier catalogue',
        purpose: 'Normalize supplier products',
        status: 'drafting',
        nextAction: 'continue_setup',
      },
    ]);
    expect(list.body).not.toContain('projectId');
    expect(list.body).not.toContain('adapter');
    expect(list.body).not.toContain('encryptedSecret');

    const collection = await createProject({ name: 'Legacy Collection' });
    const collectionIntegration = await createIntegration({
      name: 'Collection-scoped Integration',
      projectId: collection.id,
    });
    const scopedList = await app.inject({
      method: 'GET',
      url: `/api/v1/integrations?collection=${encodeURIComponent(collection.id)}`,
    });
    expect(scopedList.statusCode).toBe(200);
    expect(scopedList.json()).toEqual([
      expect.objectContaining({
        id: collectionIntegration.id,
        name: 'Collection-scoped Integration',
      }),
    ]);
    expect(scopedList.body).not.toContain('projectId');

    const archiveCandidate = await app.inject({
      method: 'POST',
      url: '/api/v1/integrations',
      payload: { name: 'Archived Integration' },
    });
    const archivedId = archiveCandidate.json().id as string;
    expect(
      (
        await app.inject({
          method: 'PATCH',
          url: `/api/v1/integrations/${archivedId}`,
          payload: { action: 'archive' },
        })
      ).statusCode,
    ).toBe(200);
    const archivedList = await app.inject({ method: 'GET', url: '/api/v1/integrations' });
    expect(archivedList.json()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: archivedId, status: 'archived', nextAction: 'open' }),
      ]),
    );

    const draft = await app.inject({
      method: 'GET',
      url: `/api/v1/integrations/${integrationId}/creation-draft`,
    });
    expect(draft.statusCode).toBe(200);
    expect(draft.json()).toMatchObject({
      createdIntegrationId: integrationId,
      goal: 'Map supplier products into our API contract',
      currentStep: 'intent',
    });

    const saved = await app.inject({
      method: 'PATCH',
      url: `/api/v1/integrations/${integrationId}/creation-draft`,
      payload: {
        currentStep: 'confirm',
        sourceDescriptor: { label: 'Supplier CSV', kind: 'file', format: 'csv' },
        destinationDescriptor: { label: 'Product contract', kind: 'json_schema' },
      },
    });
    expect(saved.statusCode).toBe(200);
    expect(saved.json()).toMatchObject({
      currentStep: 'confirm',
      sourceDescriptor: { label: 'Supplier CSV', kind: 'file', format: 'csv' },
    });

    const invalidDescriptor = await app.inject({
      method: 'PATCH',
      url: `/api/v1/integrations/${integrationId}/creation-draft`,
      payload: {
        sourceDescriptor: { label: 'Supplier CSV', kind: 'invented_contract_kind' },
      },
    });
    expect(invalidDescriptor.statusCode).toBe(400);

    const other = await createIntegration({ name: 'Unrelated Integration' });
    const unrelatedSource = await createSourceArtifact({
      adapterId: other.id,
      filename: 'unrelated.json',
      format: 'json',
      checksum: 'sha256:unrelated-source',
      sizeBytes: 2,
      retain: false,
      tempPath: join(home, 'unrelated.json'),
      mimeType: 'application/json',
    });
    const unrelatedTarget = await attachTargetSchema(other.id, {
      name: 'Unrelated destination',
      schema: { type: 'object', properties: { id: { type: 'string' } } },
    });
    expect(unrelatedTarget).toBeDefined();
    expect(
      (
        await app.inject({
          method: 'PATCH',
          url: `/api/v1/integrations/${integrationId}/creation-draft`,
          payload: { sourceArtifactId: unrelatedSource.id },
        })
      ).statusCode,
    ).toBe(409);
    expect(
      (
        await app.inject({
          method: 'PATCH',
          url: `/api/v1/integrations/${integrationId}/creation-draft`,
          payload: { targetSchemaId: String(unrelatedTarget?.id) },
        })
      ).statusCode,
    ).toBe(409);

    const readiness = await app.inject({
      method: 'GET',
      url: `/api/v1/integrations/${integrationId}/readiness`,
    });
    expect(readiness.statusCode).toBe(200);
    expect(readiness.json()).toMatchObject({
      status: 'drafting',
      nextAction: 'continue_setup',
      setupComplete: false,
    });
    expect(
      (
        await app.inject({
          method: 'GET',
          url: `/api/v1/integrations/${integrationId}/decisions`,
        })
      ).json(),
    ).toMatchObject({ items: [], draftChecksum: expect.stringMatching(/^sha256:/) });
    expect(
      (
        await app.inject({
          method: 'GET',
          url: `/api/v1/integrations/${integrationId}/capabilities`,
        })
      ).json(),
    ).toMatchObject({
      githubPullRequest: false,
      liveVerification: false,
      packageDownload: true,
    });
    const activity = await app.inject({
      method: 'GET',
      url: `/api/v1/integrations/${integrationId}/activity`,
    });
    expect(activity.statusCode).toBe(200);
    expect(activity.json()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ integrationId, kind: 'audit', title: 'Integration created' }),
      ]),
    );
    expect(activity.body).not.toContain(home);

    const detail = await app.inject({
      method: 'GET',
      url: `/api/v1/integrations/${integrationId}`,
    });
    expect(detail.statusCode).toBe(200);
    expect(detail.json()).toMatchObject({
      id: integrationId,
      readiness: { status: 'drafting' },
      capabilities: { githubPullRequest: false, liveVerification: false },
    });

    await saveCurrentMappingDraft(integrationId, {
      mappings: [
        {
          id: 'map_sku',
          target: 'sku',
          sources: ['item_code'],
          transform: { op: 'identity', input: { op: 'field', name: 'item_code' } },
          status: 'suggested',
          reversible: 'full',
        },
      ],
      ignoredSources: [],
    });
    const decisionState = await app.inject({
      method: 'GET',
      url: `/api/v1/integrations/${integrationId}/decisions`,
    });
    expect(decisionState.json()).toMatchObject({
      items: [expect.objectContaining({ id: 'mapping:map_sku', status: 'open' })],
      draftChecksum: expect.stringMatching(/^sha256:/),
    });
    const attemptedResolution = {
      optionId: 'accept',
      promoteToRule: false,
      expectedDraftChecksum: 'sha256:stale',
    };
    const conflict = await app.inject({
      method: 'PATCH',
      url: `/api/v1/integrations/${integrationId}/decisions/mapping:map_sku`,
      payload: attemptedResolution,
    });
    expect(conflict.statusCode).toBe(409);
    expect(conflict.json()).toMatchObject({
      code: 'DRAFT_CHECKSUM_CONFLICT',
      current: {
        decision: { id: 'mapping:map_sku' },
        draftChecksum: decisionState.json().draftChecksum,
      },
      attemptedResolution,
    });
    const unvalidatedResolution = await app.inject({
      method: 'PATCH',
      url: `/api/v1/integrations/${integrationId}/decisions/mapping:map_sku`,
      payload: {
        ...attemptedResolution,
        expectedDraftChecksum: decisionState.json().draftChecksum,
      },
    });
    expect(unvalidatedResolution.statusCode).toBe(400);
    expect(unvalidatedResolution.json()).toMatchObject({
      error: { message: expect.stringMatching(/source.*destination|destination.*source/i) },
    });

    const integrationRecord = (await getIntegrationRecord(integrationId))!;
    const clarification = await createClarification({
      contractId: integrationRecord.activeDraftVersionId,
      question: 'Is item_code the canonical SKU?',
      reason: 'The identifier semantics must be confirmed.',
      responseSchema: { type: 'boolean' },
      context: { field: 'item_code' },
      sensitivity: 'internal',
      actorId: 'usr_local',
    });
    const clarificationState = await app.inject({
      method: 'GET',
      url: `/api/v1/integrations/${integrationId}/decisions`,
    });
    expect(clarificationState.json()).toMatchObject({
      items: expect.arrayContaining([
        expect.objectContaining({
          id: `clarification:${clarification.id}`,
          answerSchema: { type: 'boolean' },
        }),
      ]),
    });
    const answered = await app.inject({
      method: 'PATCH',
      url: `/api/v1/integrations/${integrationId}/decisions/clarification:${clarification.id}`,
      payload: {
        optionId: 'answer',
        promoteToRule: false,
        expectedDraftChecksum: clarificationState.json().draftChecksum,
        answer: true,
      },
    });
    expect(answered.statusCode).toBe(200);
    expect(answered.json()).toMatchObject({ applied: true, decision: null });
    expect(answered.json().draftChecksum).not.toBe(clarificationState.json().draftChecksum);

    const disposable = await app.inject({
      method: 'POST',
      url: '/api/v1/integrations',
      payload: { name: 'Disposable draft' },
    });
    const disposableId = disposable.json().id as string;
    expect(
      (
        await app.inject({
          method: 'DELETE',
          url: `/api/v1/integrations/${disposableId}`,
          payload: { confirmation: 'not confirmed' },
        })
      ).statusCode,
    ).toBe(400);
    expect(
      (
        await app.inject({
          method: 'DELETE',
          url: `/api/v1/integrations/${disposableId}`,
          payload: { confirmation: 'DELETE' },
        })
      ).statusCode,
    ).toBe(204);

    await saveAIProviderConfig({
      id: provider.id,
      provider: 'openai',
      model: 'gpt-5',
      config: { privacyAcknowledged: true },
    });
    const afterProviderChange = await app.inject({
      method: 'GET',
      url: '/api/v1/onboarding/status',
    });
    expect(afterProviderChange.json()).toMatchObject({
      providerConfigured: false,
      nextRoute: '/onboarding/provider',
    });
    const blockedCreation = await app.inject({
      method: 'POST',
      url: '/api/v1/integrations',
      payload: { name: 'Must not bypass onboarding' },
    });
    expect(blockedCreation.statusCode).toBe(409);
    expect(blockedCreation.json()).toMatchObject({
      error: { message: expect.stringMatching(/verify.*provider/i) },
    });
    await app.close();
  });

  it('rejects bodyless and client-authored setup-completion patches', async () => {
    const home = mkdtempSync(join(tmpdir(), 'morphism-api-integrations-patch-'));
    homes.push(home);
    process.env.MORPHISM_HOME = home;
    migrateDatabase();
    const integration = await createIntegration({ name: 'Unconfigured Integration' });
    const app = await buildApp();

    const bodyless = await app.inject({
      method: 'PATCH',
      url: `/api/v1/integrations/${integration.id}`,
    });
    expect(bodyless.statusCode).toBe(400);

    const forged = await app.inject({
      method: 'PATCH',
      url: `/api/v1/integrations/${integration.id}`,
      payload: { setupCompleted: true },
    });
    expect(forged.statusCode).toBe(400);
    expect(
      (
        await app.inject({
          method: 'GET',
          url: `/api/v1/integrations/${integration.id}/readiness`,
        })
      ).json(),
    ).toMatchObject({ setupComplete: false, status: 'drafting' });
    await app.close();
  });

  it('creates blocking decisions for required destination fields without mappings', async () => {
    const home = mkdtempSync(join(tmpdir(), 'morphism-api-integrations-required-'));
    homes.push(home);
    process.env.MORPHISM_HOME = home;
    migrateDatabase();
    const integration = await createIntegration({ name: 'Missing required target' });
    const source = await createSourceArtifact({
      adapterId: integration.id,
      filename: 'source.json',
      format: 'json',
      checksum: 'sha256:source',
      sizeBytes: 2,
      retain: false,
      tempPath: join(home, 'temp', 'source.json'),
      mimeType: 'application/json',
    });
    await attachTargetSchema(integration.id, {
      name: 'Required target',
      schema: {
        type: 'object',
        properties: {
          profile: {
            type: 'object',
            properties: { email: { type: 'string' }, optional_note: { type: 'string' } },
            required: ['email'],
          },
        },
        required: ['profile'],
      },
    });
    await queryRun("UPDATE morphism.source_artifacts SET status='ready' WHERE id=?", [source.id]);
    const app = await buildApp();

    const decisions = await app.inject({
      method: 'GET',
      url: `/api/v1/integrations/${integration.id}/decisions`,
    });
    expect(decisions.statusCode).toBe(200);
    expect(decisions.json().items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'target:profile.email',
          category: 'required_field',
          severity: 'blocking',
          status: 'open',
        }),
      ]),
    );
    expect(decisions.json().items).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ id: 'target:profile' })]),
    );
    expect(
      (
        await app.inject({
          method: 'GET',
          url: `/api/v1/integrations/${integration.id}/readiness`,
        })
      ).json(),
    ).toMatchObject({
      setupComplete: true,
      status: 'needs_review',
      nextAction: 'review_decisions',
      openDecisionCount: 1,
    });
    await app.close();
  });

  it('presents a 500-row Integration library within a bounded query budget', async () => {
    const home = mkdtempSync(join(tmpdir(), 'morphism-api-integrations-list-'));
    homes.push(home);
    process.env.MORPHISM_HOME = home;
    migrateDatabase();
    const project = await createProject({ name: 'Large collection' });

    const adapterRows: string[] = [];
    const contractRows: string[] = [];
    const metadataRows: string[] = [];
    for (let index = 0; index < 500; index += 1) {
      const integrationId = `adp_perf_${String(index).padStart(3, '0')}`;
      const contractId = `ctv_perf_${String(index).padStart(3, '0')}`;
      const createdAt = `2026-07-14T00:${String(index % 60).padStart(2, '0')}:00.000Z`;
      const contractJson = JSON.stringify({
        spec: 'morphism.contract.v1',
        metadata: { name: `Integration ${index}`, version: '0.1.0', status: 'draft' },
      }).replaceAll("'", "''");

      adapterRows.push(`('${integrationId}', '${project.id}', 'Integration ${index}', 'Performance fixture', NULL, '${createdAt}', '${createdAt}')`);
      contractRows.push(`('${contractId}', '${integrationId}', 'draft', '${contractJson}', 'usr_local', '${createdAt}')`);
      metadataRows.push(`('${integrationId}', 'active', 0, '${createdAt}', '${createdAt}')`);
    }

    await queryRun(`INSERT INTO morphism.adapters (id, project_id, name, description, active_draft_version_id, created_at, updated_at) VALUES ${adapterRows.join(', ')}`);
    await queryRun(`INSERT INTO morphism.contract_versions (id, adapter_id, status, contract_json, created_by, created_at) VALUES ${contractRows.join(', ')}`);
    await queryRun(`
      UPDATE morphism.adapters
      SET active_draft_version_id = 'ctv_perf_' || substring(id from 10)
      WHERE id LIKE 'adp_perf_%'
    `);
    await queryRun(`INSERT INTO morphism.integration_metadata (integration_id, status, setup_completed, created_at, updated_at) VALUES ${metadataRows.join(', ')}`);

    const app = await buildApp();

    const startedAt = performance.now();
    const response = await app.inject({ method: 'GET', url: '/api/v1/integrations' });
    const elapsed = performance.now() - startedAt;

    expect(response.statusCode).toBe(200);
    expect(response.json()).toHaveLength(500);
    expect(elapsed).toBeLessThan(500);
    await app.close();
  });
});
