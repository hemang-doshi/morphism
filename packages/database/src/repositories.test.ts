import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  renameSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { contractSchema } from '@morphism/contract';
import { contractChecksum } from '@morphism/governance';
import {
  attachTargetSchema,
  actorForSession,
  cleanupIntegrationDeletionQuarantine,
  createAuthSession,
  createAdapter,
  createClarification,
  createIntegration,
  createIntegrationVerificationRun,
  createProject,
  createSourceArtifact,
  createSupportBundle,
  deleteProject,
  deleteDraftIntegration,
  exportProjectBundle,
  getAdapter,
  getIntegrationCreationDraft,
  getIntegrationRecord,
  getIntegrationOperationalFacts,
  getContractVersion,
  getProject,
  importProjectBundle,
  listAuditEvents,
  listClarifications,
  listContractApprovals,
  listContractVersions,
  listMappingMemory,
  listIntegrationRecords,
  listIntegrationVerificationRuns,
  listProjects,
  migrateDatabase,
  openDatabase,
  publishContractVersion,
  recordContractApproval,
  requestContractApproval,
  saveClarificationAnswers,
  saveMappingDraft,
  saveIntegrationCreationDraft,
  saveWorkspaceMember,
  updateProject,
  updateIntegration,
  updateIntegrationVerificationRun,
  updateSourceField,
} from './index.js';

vi.mock('node:fs', async (importOriginal) => {
  const actual = (await importOriginal()) as { unlinkSync: typeof unlinkSync };
  return { ...actual, unlinkSync: vi.fn(actual.unlinkSync) };
});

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

function saveCurrentMappingDraft(
  adapterId: string,
  input: { mappings: unknown[]; ignoredSources: Array<{ name: string; reason?: string }> },
) {
  const workspace = getAdapter(adapterId)!;
  return saveMappingDraft(adapterId, input, 'usr_local', {
    activeDraftVersionId: workspace.adapter.activeDraftVersionId,
    expectedDraftChecksum: contractChecksum(workspace.draft),
  });
}

function currentDecisionStateChecksum(contractId: string): string {
  const draft = getContractVersion(contractId)!.contract;
  const clarifications = listClarifications(contractId).map((item) => ({
    id: item.id,
    status: item.status,
    answeredAt: item.answeredAt,
    answer: item.answer,
  }));
  return contractChecksum({ draft, clarifications });
}

describe('project and adapter repositories', () => {
  it('persists Integrations and recoverable creation drafts over the legacy adapter model', () => {
    const mapper = saveWorkspaceMember({
      email: 'mapper@morphism.local',
      displayName: 'Integration mapper',
      passwordHash: 'test-only-password-hash',
      role: 'mapper',
      rawDataAccess: true,
      actorId: 'usr_local',
    });
    const first = createIntegration({
      name: 'Supplier catalogue',
      purpose: 'Normalize supplier products',
      goal: 'Map a supplier catalogue into our product contract',
      actorId: mapper.id,
    });
    const second = createIntegration({
      name: 'Inventory feed',
      purpose: 'Normalize inventory updates',
      goal: 'Keep inventory quantities current',
    });

    expect(first.id).toMatch(/^adp_/);
    expect(second.projectId).toBe(first.projectId);
    expect(listIntegrationRecords()).toMatchObject([
      expect.objectContaining({ id: second.id, status: 'active', setupCompleted: false }),
      expect.objectContaining({ id: first.id, status: 'active', setupCompleted: false }),
    ]);
    expect(getIntegrationCreationDraft(first.id)).toMatchObject({
      integrationId: first.id,
      goal: 'Map a supplier catalogue into our product contract',
      currentStep: 'intent',
      contextRules: [],
    });
    expect(getContractVersion(first.activeDraftVersionId)?.createdBy).toBe(mapper.id);
    expect(
      listAuditEvents({ action: 'adapter.created', subjectId: first.id }).events[0]?.actorId,
    ).toBe(mapper.id);

    expect(
      saveIntegrationCreationDraft(
        first.id,
        {
          goal: 'Normalize products and prices',
          sourceDescriptor: { label: 'Supplier CSV', kind: 'file', format: 'csv' },
          destinationDescriptor: { label: 'Product API', kind: 'json_schema' },
          contextRules: [{ id: 'rule_1', text: 'Prices are expressed in INR' }],
          currentStep: 'source',
        },
        mapper.id,
      ),
    ).toMatchObject({
      integrationId: first.id,
      goal: 'Normalize products and prices',
      currentStep: 'source',
      sourceDescriptor: { label: 'Supplier CSV', kind: 'file', format: 'csv' },
    });
    expect(updateIntegration(first.id, { action: 'archive' }, mapper.id)?.status).toBe('archived');
    expect(listIntegrationRecords()).toHaveLength(1);
    expect(listIntegrationRecords(true)).toHaveLength(2);
    expect(
      listAuditEvents({ subjectId: first.id })
        .events.filter((event) => event.action.startsWith('integration.'))
        .map((event) => event.actorId),
    ).toEqual([mapper.id, mapper.id, mapper.id]);
  });

  it('hard-deletes only draft-only Integrations after cleaning runtime-owned inputs', () => {
    const removable = createIntegration({ name: 'Disposable draft' });
    const retainedPath = join(home, 'retained', `${removable.id}.enc`);
    writeFileSync(retainedPath, 'encrypted-test-bytes');
    const database = openDatabase();
    database.sqlite
      .prepare(
        "INSERT INTO source_artifacts(id,adapter_id,filename,format,checksum,size_bytes,retention_mode,status,encrypted_path,created_by,created_at) VALUES ('src_disposable',?,'input.json','json','sha256:test',10,'encrypted','ready',?,'usr_local',CURRENT_TIMESTAMP)",
      )
      .run(removable.id, retainedPath);
    database.sqlite.close();

    expect(deleteDraftIntegration(removable.id, 'usr_local')).toEqual({ deleted: true });
    expect(existsSync(retainedPath)).toBe(false);
    expect(listIntegrationRecords(true)).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ id: removable.id })]),
    );

    const published = createIntegration({ name: 'Published Integration' });
    const publishedDatabase = openDatabase();
    publishedDatabase.sqlite
      .prepare("UPDATE contract_versions SET status='published' WHERE id=?")
      .run(published.activeDraftVersionId);
    publishedDatabase.sqlite.close();
    expect(deleteDraftIntegration(published.id, 'usr_local')).toEqual({
      deleted: false,
      reason: 'published_versions',
    });

    const unsafePath = createIntegration({ name: 'Unsafe retained path' });
    const unsafeDatabase = openDatabase();
    unsafeDatabase.sqlite
      .prepare(
        "INSERT INTO source_artifacts(id,adapter_id,filename,format,checksum,size_bytes,retention_mode,status,encrypted_path,created_by,created_at) VALUES ('src_unsafe',?,'input.json','json','sha256:test',10,'encrypted','ready','/outside/runtime-owned/path','usr_local',CURRENT_TIMESTAMP)",
      )
      .run(unsafePath.id);
    unsafeDatabase.sqlite.close();
    expect(deleteDraftIntegration(unsafePath.id, 'usr_local')).toEqual({
      deleted: false,
      reason: 'cleanup_failed',
    });
  });

  it('returns a committed deletion when final cleanup is deferred and removes its tombstone later', () => {
    const integration = createIntegration({ name: 'Deferred cleanup' });
    const retainedPath = join(home, 'retained', `${integration.id}.enc`);
    writeFileSync(retainedPath, 'encrypted-test-bytes');
    const database = openDatabase();
    database.sqlite
      .prepare(
        "INSERT INTO source_artifacts(id,adapter_id,filename,format,checksum,size_bytes,retention_mode,status,encrypted_path,created_by,created_at) VALUES ('src_deferred',?,'input.json','json','sha256:test',10,'encrypted','ready',?,'usr_local',CURRENT_TIMESTAMP)",
      )
      .run(integration.id, retainedPath);
    database.sqlite.close();
    const finalCleanupFailure = Object.assign(new Error('Injected final cleanup failure.'), {
      code: 'EBUSY',
    });
    vi.mocked(unlinkSync).mockImplementationOnce(() => {
      throw finalCleanupFailure;
    });

    expect(deleteDraftIntegration(integration.id, 'usr_local')).toEqual({ deleted: true });
    expect(getIntegrationRecord(integration.id)).toBeUndefined();
    expect(existsSync(retainedPath)).toBe(false);
    const tombstones = readdirSync(join(home, 'retained')).filter((entry) =>
      entry.includes('.morphism-delete-'),
    );
    expect(tombstones).toHaveLength(1);
    expect(existsSync(join(home, 'retained', tombstones[0]!))).toBe(true);

    expect(cleanupIntegrationDeletionQuarantine()).toEqual({
      removed: 1,
      restored: 0,
      pending: 0,
    });
    expect(existsSync(join(home, 'retained', tombstones[0]!))).toBe(false);
  });

  it('restores a durable tombstone when the database transaction did not commit', () => {
    const integration = createIntegration({ name: 'Interrupted deletion' });
    const retainedPath = join(home, 'retained', `${integration.id}.enc`);
    const tombstone = `${retainedPath}.morphism-delete-${'0'.repeat(32)}`;
    writeFileSync(retainedPath, 'encrypted-test-bytes');
    const database = openDatabase();
    database.sqlite
      .prepare(
        "INSERT INTO source_artifacts(id,adapter_id,filename,format,checksum,size_bytes,retention_mode,status,encrypted_path,created_by,created_at) VALUES ('src_interrupted',?,'input.json','json','sha256:test',10,'encrypted','ready',?,'usr_local',CURRENT_TIMESTAMP)",
      )
      .run(integration.id, retainedPath);
    database.sqlite.close();
    renameSync(retainedPath, tombstone);

    expect(cleanupIntegrationDeletionQuarantine()).toEqual({
      removed: 0,
      restored: 1,
      pending: 0,
    });
    expect(existsSync(retainedPath)).toBe(true);
    expect(existsSync(tombstone)).toBe(false);
    expect(getIntegrationRecord(integration.id)).toBeDefined();
  });

  it('rolls back database deletion when its audit record cannot be written', () => {
    const integration = createIntegration({ name: 'Atomic deletion' });
    const retainedPath = join(home, 'retained', `${integration.id}.enc`);
    writeFileSync(retainedPath, 'encrypted-test-bytes');
    const database = openDatabase();
    database.sqlite
      .prepare(
        "INSERT INTO source_artifacts(id,adapter_id,filename,format,checksum,size_bytes,retention_mode,status,encrypted_path,created_by,created_at) VALUES ('src_atomic',?,'input.json','json','sha256:test',10,'encrypted','ready',?,'usr_local',CURRENT_TIMESTAMP)",
      )
      .run(integration.id, retainedPath);
    database.sqlite.exec(`
      CREATE TRIGGER reject_integration_delete_audit
      BEFORE INSERT ON audit_events
      WHEN NEW.action='integration.deleted'
      BEGIN
        SELECT RAISE(ABORT, 'audit unavailable');
      END;
    `);
    database.sqlite.close();

    expect(() => deleteDraftIntegration(integration.id, 'usr_local')).toThrow(/audit unavailable/);
    expect(getIntegrationRecord(integration.id)).toBeDefined();
    expect(existsSync(retainedPath)).toBe(true);
  });

  it('restores already staged files when a later cleanup path is invalid', () => {
    const integration = createIntegration({ name: 'Partially invalid cleanup' });
    const retainedPath = join(home, 'retained', `${integration.id}.enc`);
    const invalidPath = join(home, 'retained', `${integration.id}-directory`);
    writeFileSync(retainedPath, 'encrypted-test-bytes');
    mkdirSync(invalidPath);
    const database = openDatabase();
    const insert = database.sqlite.prepare(
      "INSERT INTO source_artifacts(id,adapter_id,filename,format,checksum,size_bytes,retention_mode,status,encrypted_path,created_by,created_at) VALUES (?,?,?,'json','sha256:test',10,'encrypted','ready',?,'usr_local',CURRENT_TIMESTAMP)",
    );
    insert.run('src_partial_valid', integration.id, 'valid.json', retainedPath);
    insert.run('src_partial_invalid', integration.id, 'invalid.json', invalidPath);
    database.sqlite.close();

    expect(deleteDraftIntegration(integration.id, 'usr_local')).toEqual({
      deleted: false,
      reason: 'cleanup_failed',
    });
    expect(getIntegrationRecord(integration.id)).toBeDefined();
    expect(existsSync(retainedPath)).toBe(true);
    expect(existsSync(invalidPath)).toBe(true);
  });

  it('rechecks deletion eligibility immediately before removing the Integration', () => {
    const integration = createIntegration({ name: 'Deletion eligibility race' });
    const retainedPath = join(home, 'retained', `${integration.id}.enc`);
    writeFileSync(retainedPath, 'encrypted-test-bytes');
    const database = openDatabase();
    database.sqlite
      .prepare(
        "INSERT INTO source_artifacts(id,adapter_id,filename,format,checksum,size_bytes,retention_mode,status,encrypted_path,created_by,created_at) VALUES ('src_race',?,'input.json','json','sha256:test',10,'encrypted','ready',?,'usr_local',CURRENT_TIMESTAMP)",
      )
      .run(integration.id, retainedPath);
    database.sqlite.exec(`
      CREATE TRIGGER publish_during_integration_delete
      BEFORE INSERT ON audit_events
      WHEN NEW.action='integration.deleted'
      BEGIN
        UPDATE contract_versions SET status='published' WHERE adapter_id=NEW.subject_id;
      END;
    `);
    database.sqlite.close();

    expect(deleteDraftIntegration(integration.id, 'usr_local')).toEqual({
      deleted: false,
      reason: 'published_versions',
    });
    expect(getIntegrationRecord(integration.id)).toBeDefined();
    expect(existsSync(retainedPath)).toBe(true);
  });

  it('scopes verification status to the current draft checksum and records its actor', () => {
    const verifier = saveWorkspaceMember({
      email: 'verifier@morphism.local',
      displayName: 'Verifier',
      passwordHash: 'test-only-password-hash',
      role: 'mapper',
      rawDataAccess: true,
      actorId: 'usr_local',
    });
    const integration = createIntegration({ name: 'Verified draft' });
    const first = createIntegrationVerificationRun({
      integrationId: integration.id,
      kind: 'local',
      status: 'running',
      summary: { total: 1 },
      actorId: verifier.id,
    })!;
    const passed = updateIntegrationVerificationRun(
      first.id,
      { status: 'passed', summary: { total: 1, passed: 1 } },
      verifier.id,
    )!;
    expect(passed.completedAt).not.toBeNull();
    expect(getIntegrationOperationalFacts(integration.id)).toMatchObject({
      blockingFailureCount: 0,
      lastVerifiedAt: passed.completedAt,
    });

    saveCurrentMappingDraft(integration.id, {
      mappings: [
        {
          id: 'map_sku',
          target: 'sku',
          sources: ['sku'],
          transform: { op: 'identity', input: { op: 'field', name: 'sku' } },
          status: 'suggested',
          reversible: 'full',
        },
      ],
      ignoredSources: [],
    });
    expect(getIntegrationOperationalFacts(integration.id)).toMatchObject({
      blockingFailureCount: 0,
      lastVerifiedAt: null,
    });
    expect(listIntegrationVerificationRuns(integration.id, { currentChecksumOnly: true })).toEqual(
      [],
    );

    const current = createIntegrationVerificationRun({
      integrationId: integration.id,
      kind: 'local',
      status: 'failed',
      summary: {
        total: 3,
        failed: 3,
        checks: [
          { id: 'required-id', status: 'failed', blocking: true },
          { id: 'required-email', status: 'failed', blocking: true },
          { id: 'optional-note', status: 'failed', blocking: false },
        ],
      },
      actorId: verifier.id,
    })!;
    expect(getIntegrationOperationalFacts(integration.id).blockingFailureCount).toBe(2);
    expect(listIntegrationVerificationRuns(integration.id, { currentChecksumOnly: true })).toEqual([
      current,
    ]);
    expect(
      listAuditEvents({ action: 'integration.verification_failed', subjectId: current.id })
        .events[0]?.actorId,
    ).toBe(verifier.id);
  });

  it('discovers legacy adapters and derives completed contract acquisition', () => {
    const project = createProject({ name: 'Legacy collection' });
    const adapter = createAdapter(project.id, { name: 'Legacy adapter' })!;
    const source = createSourceArtifact({
      adapterId: adapter.id,
      filename: 'legacy.json',
      format: 'json',
      checksum: 'sha256:legacy',
      sizeBytes: 2,
      retain: false,
      tempPath: join(home, 'temp', 'upload_legacy'),
      mimeType: 'application/json',
    });
    attachTargetSchema(adapter.id, {
      name: 'Legacy destination',
      schema: { type: 'object', properties: { id: { type: 'string' } } },
    });
    const database = openDatabase();
    database.sqlite.prepare("UPDATE source_artifacts SET status='ready' WHERE id=?").run(source.id);
    database.sqlite.close();

    expect(getIntegrationRecord(adapter.id)).toMatchObject({
      id: adapter.id,
      collectionName: 'Legacy collection',
      setupCompleted: true,
    });
  });

  it('never presents Integrations in archived Collections as active', () => {
    const project = createProject({ name: 'Retired collection' });
    const adapter = createAdapter(project.id, { name: 'Retired adapter' })!;

    updateProject(project.id, { action: 'archive' });

    expect(listIntegrationRecords()).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ id: adapter.id })]),
    );
    expect(listIntegrationRecords(true)).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: adapter.id, status: 'archived' })]),
    );
    expect(getIntegrationRecord(adapter.id)).toMatchObject({
      id: adapter.id,
      status: 'archived',
    });
  });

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
    saveCurrentMappingDraft(adapter!.id, { mappings: [mapping], ignoredSources: [] });
    saveCurrentMappingDraft(adapter!.id, { mappings: [mapping], ignoredSources: [] });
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
        { expectedDecisionStateChecksum: currentDecisionStateChecksum(contractId) },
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
      expectedDraftChecksum: contractChecksum(record.contract),
    })!;
    const checksum = published.published.checksum;
    expect(published.published).toMatchObject({ status: 'published', semanticVersion: '1.0.0' });
    expect(published.draft.id).not.toBe(contractId);
    saveCurrentMappingDraft(adapter.id, {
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
            commonValues: [{ value: '001', count: 1 }],
            maskedSamples: ['001'],
          },
        ],
        previewRows: [{ index: 0, values: { sku: '001' } }],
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
      commonValues: [{ value: '<REDACTED>', count: 1 }],
      maskedSamples: ['<REDACTED>'],
    });
    expect(
      (updated?.profile as { previewRows: Array<{ values: Record<string, unknown> }> })
        .previewRows[0]?.values.sku,
    ).toBe('<REDACTED>');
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

  it('sanitizes profile values from portable project exports unless explicitly requested', () => {
    const project = createProject({ name: 'Private supplier' });
    const adapter = createAdapter(project.id, { name: 'Private catalogue' })!;
    const source = createSourceArtifact({
      adapterId: adapter.id,
      filename: 'private.json',
      format: 'json',
      checksum: 'sha256:private',
      sizeBytes: 10,
      retain: false,
      tempPath: '/tmp/private.json',
      mimeType: 'application/json',
    });
    attachTargetSchema(adapter.id, {
      name: 'Private destination',
      schema: {
        type: 'object',
        properties: {
          email: {
            type: 'string',
            examples: ['destination-person@example.com'],
            default: 'destination-person@example.com',
          },
        },
      },
    });
    const database = openDatabase();
    database.sqlite
      .prepare("UPDATE source_artifacts SET status='ready',profile_json=? WHERE id=?")
      .run(
        JSON.stringify({
          fields: [
            {
              name: 'email',
              commonValues: [{ value: 'person@example.com', count: 1 }],
              maskedSamples: ['<EMAIL>'],
              minimum: '1',
              maximum: '9',
              median: '5',
            },
          ],
          previewRows: [{ index: 0, values: { email: '<EMAIL>' } }],
        }),
        source.id,
      );
    database.sqlite.prepare('UPDATE contract_versions SET contract_json=? WHERE id=?').run(
      JSON.stringify({
        spec: 'morphism.contract.v1',
        metadata: { name: 'Private catalogue', version: '0.1.0', status: 'draft' },
        tests: {
          fixtures: [
            {
              input: '/Users/private/morphism/input.json',
              expected: '/Users/private/morphism/expected.json',
            },
          ],
        },
        quality: {
          fixtures: [
            {
              id: 'private-golden',
              name: 'Private golden row',
              input: [{ email: 'fixture-person@example.com' }],
              expected: [{ contact: { email: 'fixture-person@example.com' } }],
              accepted: true,
            },
          ],
        },
        drift: {
          findings: [
            {
              kind: 'enum_added',
              field: 'country',
              before: ['US'],
              after: ['PRIVATE-COUNTRY'],
            },
          ],
        },
      }),
      adapter.activeDraftVersionId,
    );
    database.sqlite.close();

    const safe = exportProjectBundle(project.id)!;
    expect(JSON.stringify(safe)).not.toContain('person@example.com');
    expect(JSON.stringify(safe)).not.toContain('fixture-person@example.com');
    expect(JSON.stringify(safe)).not.toContain('PRIVATE-COUNTRY');
    expect(JSON.stringify(safe)).not.toContain('destination-person@example.com');
    expect(JSON.stringify(safe)).not.toContain('/Users/private');
    const safeProfile = JSON.parse(
      String((safe.sources as Array<Record<string, unknown>>)[0]?.profile_json),
    ) as { fields: Array<Record<string, unknown>>; previewRows: unknown[] };
    expect(safeProfile.previewRows).toEqual([]);
    expect(safeProfile.fields[0]).not.toHaveProperty('commonValues');
    expect(safeProfile.fields[0]).not.toHaveProperty('maskedSamples');
    expect(safeProfile.fields[0]).not.toHaveProperty('minimum');

    const explicit = exportProjectBundle(project.id, { includeProfileValues: true })!;
    expect(JSON.stringify(explicit)).toContain('person@example.com');
    expect(JSON.stringify(explicit)).toContain('fixture-person@example.com');
    expect(JSON.stringify(explicit)).toContain('PRIVATE-COUNTRY');
    expect(JSON.stringify(explicit)).toContain('destination-person@example.com');
    expect(JSON.stringify(explicit)).not.toContain('/Users/private');
  });

  it('keeps sanitized portable contracts valid and synchronizes redacted fingerprints', () => {
    const project = createProject({ name: 'Portable supplier' });
    const adapter = createAdapter(project.id, { name: 'Portable catalogue' })!;
    const source = createSourceArtifact({
      adapterId: adapter.id,
      filename: 'private.json',
      format: 'json',
      checksum: 'sha256:raw-source',
      sizeBytes: 10,
      retain: false,
      tempPath: join(home, 'temp', 'private.json'),
      mimeType: 'application/json',
    });
    const target = attachTargetSchema(adapter.id, {
      name: 'Portable destination',
      schema: {
        type: 'object',
        properties: { email: { type: 'string', examples: ['person@example.com'] } },
        required: ['email'],
      },
    })!;
    const contract = {
      spec: 'morphism.contract.v1',
      metadata: { name: 'Portable catalogue', version: '0.1.0', status: 'draft' },
      source: {
        format: 'json',
        fingerprint: 'sha256:private-source-profile',
        fields: {
          email: { type: 'string', observed_values: ['person@example.com'] },
        },
      },
      target: {
        fingerprint: String(target.checksum),
        required_fields: ['email'],
      },
      mappings: [],
      validations: [],
      reconciliation: [],
      tests: {
        fixtures: [{ input: '/private/input.json', expected: '/private/expected.json' }],
        requirements: { deterministic_rerun: true, mapping_completeness: true },
      },
      quality: {
        failure_policy: 'quarantine',
        fixtures: [
          {
            id: 'private',
            name: 'Private fixture',
            input: [{ email: 'person@example.com' }],
            expected: [{ email: 'person@example.com' }],
            origin: 'golden',
            accepted: true,
          },
        ],
        reconciliation_exceptions: [],
      },
      approvals: { policy: 'self', records: [] },
      compatibility: {},
      provenance: { generated_by: 'morphism', application_version: '0.1.0' },
    };
    const database = openDatabase();
    database.sqlite
      .prepare("UPDATE source_artifacts SET status='ready',profile_json=? WHERE id=?")
      .run(
        JSON.stringify({
          fingerprint: contract.source.fingerprint,
          fields: [
            {
              name: 'email',
              observed_values: ['person@example.com'],
              commonValues: [{ value: 'person@example.com', count: 1 }],
            },
          ],
          previewRows: [{ email: 'person@example.com' }],
        }),
        source.id,
      );
    database.sqlite
      .prepare(
        'UPDATE contract_versions SET contract_json=?,source_artifact_id=?,target_schema_id=? WHERE id=?',
      )
      .run(JSON.stringify(contract), source.id, String(target.id), adapter.activeDraftVersionId);
    database.sqlite.close();

    const bundle = exportProjectBundle(project.id)!;
    const portableContractRow = (bundle.contracts as Array<Record<string, unknown>>)[0]!;
    const portableContract = JSON.parse(String(portableContractRow.contract_json)) as Record<
      string,
      unknown
    >;
    const portableSourceRow = (bundle.sources as Array<Record<string, unknown>>)[0]!;
    const portableSourceProfile = JSON.parse(String(portableSourceRow.profile_json)) as Record<
      string,
      unknown
    >;
    const portableTarget = (bundle.targets as Array<Record<string, unknown>>)[0]!;

    expect(contractSchema.safeParse(portableContract).success).toBe(true);
    expect((portableContract.tests as { fixtures: unknown[] }).fixtures).toEqual([]);
    expect((portableContract.quality as { fixtures: unknown[] }).fixtures).toEqual([]);
    expect((portableContract.source as { fingerprint: string }).fingerprint).toBe(
      portableSourceProfile.fingerprint,
    );
    expect((portableContract.target as { fingerprint: string }).fingerprint).toBe(
      portableTarget.checksum,
    );
    expect(JSON.stringify(bundle)).not.toContain('person@example.com');
    expect(JSON.stringify(bundle)).not.toContain('/private');
  });
});
