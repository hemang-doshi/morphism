import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  attachTargetSchema,
  actorForSession,
  createAuthSession,
  createAdapter,
  createClarification,
  createProject,
  createSourceArtifact,
  createSupportBundle,
  deleteProject,
  exportProjectBundle,
  getAdapter,
  getContractVersion,
  getProject,
  importProjectBundle,
  listAuditEvents,
  listClarifications,
  listContractApprovals,
  listContractVersions,
  listMappingMemory,
  listProjects,
  migrateDatabase,
  openDatabase,
  publishContractVersion,
  recordContractApproval,
  requestContractApproval,
  saveClarificationAnswers,
  saveMappingDraft,
  saveWorkspaceMember,
  updateProject,
  updateSourceField,
} from './index.js';

let home = '';
beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), 'morphism-repo-'));
  process.env.MORPHISM_HOME = home;
  migrateDatabase();
});
afterEach(() => {
  delete process.env.MORPHISM_HOME;
  rmSync(home, { recursive: true, force: true });
});

describe('project and adapter repositories', () => {
  it('creates, renames, archives, restores, and explicitly deletes project data with audit evidence', () => {
    const project = createProject({ name: 'Supplier', partnerName: 'Acme' });
    expect(listProjects()).toHaveLength(1);
    expect(updateProject(project.id, { name: 'Acme catalogue' })?.name).toBe('Acme catalogue');
    expect(updateProject(project.id, { action: 'archive' })?.status).toBe('archived');
    expect(listProjects()).toHaveLength(0);
    expect(updateProject(project.id, { action: 'restore' })?.status).toBe('active');
    const adapter = createAdapter(project.id, { name: 'Products' });
    expect(adapter?.activeDraftVersionId).toMatch(/^ctv_/);
    expect(getProject(project.id)?.adapters).toHaveLength(1);
    const target = attachTargetSchema(adapter!.id, {
      name: 'Target',
      schema: { type: 'object', properties: { sku: { type: 'string' } } },
    });
    expect(target?.version).toBe(1);
    expect(getAdapter(adapter!.id)?.target).toBeTruthy();
    const mapping = {
      id: 'map_sku',
      target: 'sku',
      sources: ['item_code'],
      aliases: ['vendor_sku'],
      transform: { op: 'identity', input: { op: 'field', name: 'item_code' } },
      status: 'approved',
      locked: true,
      reversible: 'full',
    };
    saveMappingDraft(adapter!.id, { mappings: [mapping], ignoredSources: [] });
    saveMappingDraft(adapter!.id, { mappings: [mapping], ignoredSources: [] });
    expect(listMappingMemory(adapter!.id)).toMatchObject([
      { targetPath: 'sku', sourceNames: ['item_code'], aliases: ['vendor_sku'], approvals: 1 },
    ]);
    const bundle = exportProjectBundle(project.id)!;
    expect(bundle).toMatchObject({
      format: 'morphism.project.bundle.v1',
      privacy: {
        rawFilesIncluded: false,
        providerKeysIncluded: false,
        aiHistoryIncluded: false,
      },
    });
    expect(JSON.stringify(bundle)).not.toContain('encrypted_path');
    const imported = importProjectBundle(bundle);
    expect(imported).toMatchObject({ name: 'Acme catalogue (imported)', adapterCount: 1 });
    expect(getProject(imported.id)?.adapters[0]).toMatchObject({ name: 'Products' });
    expect(listAuditEvents().events.map((event) => event.action)).toEqual(
      expect.arrayContaining(['project.exported', 'project.imported']),
    );
    expect(deleteProject(project.id)).toBe(true);
    const { sqlite } = openDatabase();
    expect(
      sqlite
        .prepare(
          'SELECT action FROM audit_events WHERE subject_id=? ORDER BY created_at DESC LIMIT 1',
        )
        .get(project.id),
    ).toEqual({ action: 'project.deleted' });
    sqlite.close();
  });
  it('keeps publication immutable and preserves approval, clarification, identity, and audit evidence', () => {
    const project = createProject({ name: 'Governed supplier' });
    const adapter = createAdapter(project.id, { name: 'Catalogue' })!;
    const contractId = adapter.activeDraftVersionId;
    const record = getContractVersion(contractId)!;
    expect(requestContractApproval(contractId, 'usr_local')).toBe(true);
    const approval = recordContractApproval({
      contractId,
      actorId: 'usr_local',
      actorRole: 'owner',
      decision: 'approved',
      comment: 'Reviewed locally',
      contractChecksum: 'sha256:draft',
      selfApproval: true,
    });
    expect(listContractApprovals(contractId)).toEqual([approval]);
    const clarification = createClarification({
      contractId,
      mappingRuleId: 'sku',
      question: 'Which identifier is canonical?',
      reason: 'Two identifiers are present.',
      context: { fields: ['sku', 'item_code'] },
      responseSchema: { type: 'string', enum: ['sku', 'item_code'] },
      sensitivity: 'internal',
      actorId: 'usr_local',
    });
    expect(
      saveClarificationAnswers(
        contractId,
        [
          {
            id: clarification.id,
            answer: 'sku',
            authorLabel: 'Supplier owner',
            answeredAt: '2026-07-10T00:00:00.000Z',
          },
        ],
        'usr_local',
      )[0],
    ).toMatchObject({ status: 'answered', answer: 'sku', answeredByLabel: 'Supplier owner' });
    expect(listClarifications(contractId)).toHaveLength(1);
    const published = publishContractVersion({
      contractId,
      semanticVersion: '1.0.0',
      contract: {
        ...record.contract,
        metadata: { name: 'Catalogue', version: '1.0.0', status: 'published' },
      },
      actorId: 'usr_local',
    })!;
    const checksum = published.published.checksum;
    expect(published.published).toMatchObject({ status: 'published', semanticVersion: '1.0.0' });
    expect(published.draft.id).not.toBe(contractId);
    saveMappingDraft(adapter.id, {
      mappings: [
        {
          id: 'new',
          target: 'sku',
          sources: ['sku'],
          transform: { op: 'identity', input: { op: 'field', name: 'sku' } },
          status: 'approved',
          reversible: 'full',
        },
      ],
      ignoredSources: [],
    });
    expect(getContractVersion(contractId)?.checksum).toBe(checksum);
    expect(listContractVersions(adapter.id).map((item) => item.status)).toEqual([
      'draft',
      'published',
    ]);

    const reviewer = saveWorkspaceMember({
      email: 'reviewer@example.test',
      displayName: 'Reviewer',
      passwordHash: 'hash',
      role: 'reviewer',
      rawDataAccess: false,
      actorId: 'usr_local',
    });
    createAuthSession(reviewer.id, 'token-hash', '2099-01-01T00:00:00.000Z');
    expect(actorForSession('token-hash')).toMatchObject({ role: 'reviewer', rawDataAccess: false });
    expect(listAuditEvents().chainValid).toBe(true);
    expect(listAuditEvents().events.map((event) => event.action)).toEqual(
      expect.arrayContaining([
        'approval.approved',
        'clarification.imported',
        'contract.published',
        'permission.changed',
      ]),
    );
  });
  it('persists reviewed source-field classification, description, and privacy overrides', () => {
    const project = createProject({ name: 'Supplier' });
    const adapter = createAdapter(project.id, { name: 'Products' })!;
    const source = createSourceArtifact({
      adapterId: adapter.id,
      filename: 'source.csv',
      format: 'csv',
      checksum: 'sha256:test',
      sizeBytes: 10,
      retain: false,
      tempPath: '/tmp/source.csv',
      mimeType: 'text/csv',
    });
    const { sqlite } = openDatabase();
    sqlite.prepare('UPDATE source_artifacts SET profile_json=? WHERE id=?').run(
      JSON.stringify({
        fields: [
          {
            name: 'sku',
            inferredType: 'integer',
            sensitiveKinds: [],
            description: '',
            neverShareable: false,
          },
        ],
      }),
      source.id,
    );
    sqlite.close();
    const updated = updateSourceField(source.id, 'sku', {
      inferredType: 'string',
      description: 'Partner SKU',
      sensitiveKinds: ['identifier'],
      neverShareable: true,
    });
    const field = (updated?.profile as { fields: Array<Record<string, unknown>> }).fields[0];
    expect(field).toMatchObject({
      inferredType: 'string',
      description: 'Partner SKU',
      sensitiveKinds: ['identifier'],
      neverShareable: true,
    });
  });
  it('exports redacted support diagnostics without secrets, raw values, or local paths', () => {
    const previous = process.env.MORPHISM_OPENAI_API_KEY;
    const previousMistral = process.env.MORPHISM_MISTRAL_API_KEY;
    try {
      process.env.MORPHISM_OPENAI_API_KEY = 'sk-support-secret';
      process.env.MORPHISM_MISTRAL_API_KEY = 'mistral-support-secret';
      const bundle = createSupportBundle();
      const serialized = JSON.stringify(bundle);
      expect(bundle).toMatchObject({
        format: 'morphism.support.bundle.v1',
        security: {
          telemetry: 'disabled',
          providerEnvironmentKeysConfigured: [
            'MORPHISM_OPENAI_API_KEY',
            'MORPHISM_MISTRAL_API_KEY',
          ],
        },
        redaction: {
          rawRowsIncluded: false,
          filePathsIncluded: false,
          secretsIncluded: false,
        },
      });
      expect(serialized).not.toContain('sk-support-secret');
      expect(serialized).not.toContain('mistral-support-secret');
      expect(serialized).not.toContain(home);
    } finally {
      if (previous === undefined) delete process.env.MORPHISM_OPENAI_API_KEY;
      else process.env.MORPHISM_OPENAI_API_KEY = previous;
      if (previousMistral === undefined) delete process.env.MORPHISM_MISTRAL_API_KEY;
      else process.env.MORPHISM_MISTRAL_API_KEY = previousMistral;
    }
  });
});
