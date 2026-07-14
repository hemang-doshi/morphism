import { randomUUID } from 'node:crypto';
import { lstatSync, readdirSync, renameSync, unlinkSync } from 'node:fs';
import type { Dirent } from 'node:fs';
import { isAbsolute, relative, resolve } from 'node:path';

import { contractChecksum } from '@morphism/governance';

import { morphismHome, openDatabase } from './index.js';
import {
  appendAudit,
  appendAuditWith,
  createAdapter,
  createProject,
  getProject,
} from './repositories.js';

const identifier = (prefix: string) => `${prefix}_${randomUUID().replaceAll('-', '')}`;
const timestamp = () => new Date().toISOString();

export type IntegrationRecord = {
  id: string;
  projectId: string;
  collectionName: string;
  name: string;
  purpose: string;
  status: 'active' | 'archived';
  setupCompleted: boolean;
  activeDraftVersionId: string;
  latestPublishedVersionId: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type CreationDraftStep = 'intent' | 'confirm' | 'source' | 'destination' | 'context' | 'build';
export type IntegrationCreationDraftRecord = {
  id: string;
  integrationId: string;
  goal: string;
  sourceDescriptor: Record<string, unknown> | null;
  destinationDescriptor: Record<string, unknown> | null;
  sourceArtifactId: string | null;
  targetSchemaId: string | null;
  contextRules: Array<Record<string, unknown>>;
  currentStep: CreationDraftStep;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
};

export type IntegrationOperationalFacts = {
  buildInProgress: boolean;
  blockingFailureCount: number;
  lastVerifiedAt: string | null;
};

export type IntegrationVerificationRunRecord = {
  id: string;
  integrationId: string;
  contractVersionId: string;
  contractChecksum: string;
  kind: 'local' | 'live';
  environment: 'development' | 'staging' | 'production' | null;
  status: 'queued' | 'running' | 'passed' | 'failed' | 'cancelled';
  summary: Record<string, unknown>;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
};

export type IntegrationRuleStructured =
  | {
      kind: 'validation';
      target: string;
      validation: Record<string, unknown>;
      severity: 'error' | 'warning';
    }
  | {
      kind: 'transform';
      target: string;
      sources: string[];
      transform: Record<string, unknown>;
      reversible: boolean | 'full' | 'partial' | 'none';
    };

export type IntegrationRuleRecord = {
  id: string;
  integrationId: string;
  naturalLanguage: string;
  structured: IntegrationRuleStructured | null;
  status: 'draft' | 'active' | 'needs_confirmation' | 'archived';
  origin: 'user' | 'decision';
  sourceDecisionId: string | null;
  revision: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
};

export type IntegrationRuleSnapshotRecord = {
  id: string;
  contractVersionId: string;
  ruleId: string | null;
  ruleRevision: number;
  normalized: Record<string, unknown>;
  createdAt: string;
};

export type IntegrationAIProvenanceRecord = {
  provider: string;
  model: string;
  promptTemplate: string;
  contextFingerprint: string;
  responseFingerprint: string;
};

export type IntegrationBuildClarification = {
  id: string;
  question: string;
  targets: string[];
  sources: string[];
};

export type ApplyIntegrationBuildResult =
  | {
      kind: 'applied' | 'already_applied';
      draftChecksum: string;
      proposalCount: number;
      clarificationCount: number;
    }
  | { kind: 'not_found' }
  | { kind: 'conflict'; currentDraftChecksum: string };

export class IntegrationRuleTargetConflictError extends Error {
  readonly name = 'IntegrationRuleTargetConflictError';
  readonly code = 'INTEGRATION_RULE_TARGET_CONFLICT';
  readonly statusCode = 409;
  readonly expose = true;

  constructor(
    public readonly target: string,
    public readonly mappingId: string,
  ) {
    super(`Destination "${target}" already has an approved mapping (${mappingId}).`);
  }
}

export type IntegrationPresentationSnapshot = {
  record: IntegrationRecord;
  draft: Record<string, unknown>;
  activeSemanticVersion: string | null;
  published: {
    id: string;
    semanticVersion: string | null;
    contract: Record<string, unknown>;
  } | null;
  source: { filename: string; format: string; status: string } | null;
  target: { name: string; schema_json: string } | null;
  facts: IntegrationOperationalFacts;
  openClarificationCount: number;
  lastExportedAt: string | null;
};

function mapIntegration(row: Record<string, unknown>): IntegrationRecord {
  return {
    id: String(row.id),
    projectId: String(row.project_id),
    collectionName: String(row.collection_name),
    name: String(row.name),
    purpose: String(row.description),
    status: (row.integration_status ?? 'active') as IntegrationRecord['status'],
    setupCompleted: Boolean(row.setup_completed),
    activeDraftVersionId: String(row.active_draft_version_id),
    latestPublishedVersionId:
      row.latest_published_version_id === null ? null : String(row.latest_published_version_id),
    archivedAt: row.archived_at === null ? null : String(row.archived_at),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapCreationDraft(row: Record<string, unknown>): IntegrationCreationDraftRecord {
  return {
    id: String(row.id),
    integrationId: String(row.integration_id),
    goal: String(row.goal),
    sourceDescriptor:
      row.source_descriptor_json === null
        ? null
        : (JSON.parse(String(row.source_descriptor_json)) as Record<string, unknown>),
    destinationDescriptor:
      row.destination_descriptor_json === null
        ? null
        : (JSON.parse(String(row.destination_descriptor_json)) as Record<string, unknown>),
    sourceArtifactId:
      row.source_artifact_id === null ? null : String(row.source_artifact_id),
    targetSchemaId: row.target_schema_id === null ? null : String(row.target_schema_id),
    contextRules: JSON.parse(String(row.context_rules_json)) as Array<Record<string, unknown>>,
    currentStep: String(row.current_step) as CreationDraftStep,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    completedAt: row.completed_at === null ? null : String(row.completed_at),
  };
}

function mapVerificationRun(row: Record<string, unknown>): IntegrationVerificationRunRecord {
  return {
    id: String(row.id),
    integrationId: String(row.integration_id),
    contractVersionId: String(row.contract_version_id),
    contractChecksum: String(row.contract_checksum),
    kind: String(row.kind) as IntegrationVerificationRunRecord['kind'],
    environment:
      row.environment === null
        ? null
        : (String(row.environment) as NonNullable<
            IntegrationVerificationRunRecord['environment']
          >),
    status: String(row.status) as IntegrationVerificationRunRecord['status'],
    summary: JSON.parse(String(row.summary_json)) as Record<string, unknown>,
    createdBy: String(row.created_by),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    completedAt: row.completed_at === null ? null : String(row.completed_at),
  };
}

function blockingVerificationFailureCount(run: Record<string, unknown> | undefined): number {
  if (!run || run.status !== 'failed') return 0;
  let summary: Record<string, unknown> = {};
  try {
    const value = run.summary ?? run.summary_json;
    summary =
      typeof value === 'string'
        ? (JSON.parse(value) as Record<string, unknown>)
        : value && typeof value === 'object' && !Array.isArray(value)
          ? (value as Record<string, unknown>)
          : {};
  } catch {
    return 1;
  }
  if (Array.isArray(summary.checks)) {
    const count = summary.checks.filter(
      (check) =>
        check &&
        typeof check === 'object' &&
        !Array.isArray(check) &&
        (check as Record<string, unknown>).status === 'failed' &&
        (check as Record<string, unknown>).blocking === true,
    ).length;
    if (count > 0) return count;
  }
  const reported = Number(summary.blockingFailures ?? summary.failed);
  return Number.isFinite(reported) && reported > 0 ? Math.trunc(reported) : 1;
}

function mapIntegrationRule(row: Record<string, unknown>): IntegrationRuleRecord {
  return {
    id: String(row.id),
    integrationId: String(row.integration_id),
    naturalLanguage: String(row.natural_language),
    structured:
      row.structured_json === null
        ? null
        : (JSON.parse(String(row.structured_json)) as IntegrationRuleStructured),
    status: String(row.status) as IntegrationRuleRecord['status'],
    origin: String(row.origin) as IntegrationRuleRecord['origin'],
    sourceDecisionId:
      row.source_decision_id === null ? null : String(row.source_decision_id),
    revision: Number(row.revision),
    createdBy: String(row.created_by),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapIntegrationRuleSnapshot(
  row: Record<string, unknown>,
): IntegrationRuleSnapshotRecord {
  return {
    id: String(row.id),
    contractVersionId: String(row.contract_version_id),
    ruleId: row.rule_id === null ? null : String(row.rule_id),
    ruleRevision: Number(row.rule_revision),
    normalized: JSON.parse(String(row.normalized_json)) as Record<string, unknown>,
    createdAt: String(row.created_at),
  };
}

function normalizedRule(rule: IntegrationRuleRecord): Record<string, unknown> {
  return {
    naturalLanguage: rule.naturalLanguage,
    structured: rule.structured,
    status: rule.status,
    origin: rule.origin,
    sourceDecisionId: rule.sourceDecisionId,
    revision: rule.revision,
  };
}

function materializeRuleRevision(
  sqlite: ReturnType<typeof openDatabase>['sqlite'],
  integrationId: string,
  rule: IntegrationRuleRecord,
): string {
  const active = sqlite
    .prepare(
      `SELECT cv.id,cv.status,cv.contract_json
       FROM adapters adapter
       JOIN contract_versions cv ON cv.id=adapter.active_draft_version_id
       WHERE adapter.id=?`,
    )
    .get(integrationId) as
    | { id: string; status: string; contract_json: string }
    | undefined;
  if (!active) throw new Error('Integration not found.');
  if (!['draft', 'in_review'].includes(active.status))
    throw new Error('Integration rules can modify only the active draft.');

  const contract = JSON.parse(active.contract_json) as Record<string, unknown>;
  const ruleArtifactId = `rule_${rule.id}`;
  const validations = Array.isArray(contract.validations) ? contract.validations : [];
  const mappings = Array.isArray(contract.mappings) ? contract.mappings : [];
  contract.validations = validations.filter(
    (item) =>
      !item || typeof item !== 'object' || String((item as Record<string, unknown>).id) !== ruleArtifactId,
  );
  contract.mappings = mappings.filter(
    (item) =>
      !item || typeof item !== 'object' || String((item as Record<string, unknown>).id) !== ruleArtifactId,
  );

  if (rule.status === 'active' && rule.structured?.kind === 'transform') {
    const conflictingMapping = (contract.mappings as Array<Record<string, unknown>>).find(
      (mapping) =>
        String(mapping.target) === rule.structured!.target &&
        (mapping.status === 'approved' || mapping.locked === true),
    );
    if (conflictingMapping)
      throw new IntegrationRuleTargetConflictError(
        rule.structured.target,
        String(conflictingMapping.id),
      );
  }

  if (rule.status === 'active' && rule.structured?.kind === 'validation') {
    (contract.validations as unknown[]).push({
      id: ruleArtifactId,
      target: rule.structured.target,
      rule: rule.structured.validation,
      severity: rule.structured.severity,
      message: rule.naturalLanguage,
    });
  }
  if (rule.status === 'active' && rule.structured?.kind === 'transform') {
    (contract.mappings as unknown[]).push({
      id: ruleArtifactId,
      target: rule.structured.target,
      sources: rule.structured.sources,
      transform: rule.structured.transform,
      status: 'approved',
      locked: true,
      reversible: rule.structured.reversible,
    });
  }

  sqlite
    .prepare('UPDATE contract_versions SET contract_json=? WHERE id=?')
    .run(JSON.stringify(contract), active.id);
  sqlite.prepare('UPDATE adapters SET updated_at=? WHERE id=?').run(rule.updatedAt, integrationId);
  sqlite
    .prepare(
      'INSERT INTO integration_rule_snapshots(id,contract_version_id,rule_id,rule_revision,normalized_json,created_at) VALUES (?,?,?,?,?,?)',
    )
    .run(
      identifier('irs'),
      active.id,
      rule.id,
      rule.revision,
      JSON.stringify(normalizedRule(rule)),
      rule.updatedAt,
    );
  return active.id;
}

export function getIntegrationRule(
  integrationId: string,
  ruleId: string,
): IntegrationRuleRecord | undefined {
  const { sqlite } = openDatabase();
  try {
    const row = sqlite
      .prepare('SELECT * FROM integration_rules WHERE integration_id=? AND id=?')
      .get(integrationId, ruleId) as Record<string, unknown> | undefined;
    return row ? mapIntegrationRule(row) : undefined;
  } finally {
    sqlite.close();
  }
}

export function listIntegrationRules(
  integrationId: string,
  options: { includeArchived?: boolean } = {},
): IntegrationRuleRecord[] {
  const { sqlite } = openDatabase();
  try {
    return (
      sqlite
        .prepare(
          `SELECT * FROM integration_rules WHERE integration_id=? ${
            options.includeArchived ? '' : "AND status<>'archived'"
          } ORDER BY created_at,id`,
        )
        .all(integrationId) as Record<string, unknown>[]
    ).map(mapIntegrationRule);
  } finally {
    sqlite.close();
  }
}

export function listIntegrationRuleSnapshots(
  contractVersionId: string,
): IntegrationRuleSnapshotRecord[] {
  const { sqlite } = openDatabase();
  try {
    return (
      sqlite
        .prepare(
          'SELECT * FROM integration_rule_snapshots WHERE contract_version_id=? ORDER BY created_at,id',
        )
        .all(contractVersionId) as Record<string, unknown>[]
    ).map(mapIntegrationRuleSnapshot);
  } finally {
    sqlite.close();
  }
}

export function createIntegrationRule(input: {
  integrationId: string;
  naturalLanguage: string;
  structured: IntegrationRuleStructured | null;
  status: IntegrationRuleRecord['status'];
  origin?: IntegrationRuleRecord['origin'];
  sourceDecisionId?: string;
  actorId?: string;
}): IntegrationRuleRecord | undefined {
  const { sqlite } = openDatabase();
  const ruleId = identifier('irl');
  const createdAt = timestamp();
  try {
    if (!sqlite.prepare('SELECT id FROM adapters WHERE id=?').get(input.integrationId))
      return undefined;
    sqlite.exec('BEGIN IMMEDIATE');
    sqlite
      .prepare(
        'INSERT INTO integration_rules(id,integration_id,natural_language,structured_json,status,origin,source_decision_id,revision,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
      )
      .run(
        ruleId,
        input.integrationId,
        input.naturalLanguage,
        input.structured === null ? null : JSON.stringify(input.structured),
        input.status,
        input.origin ?? 'user',
        input.sourceDecisionId ?? null,
        1,
        input.actorId ?? 'usr_local',
        createdAt,
        createdAt,
      );
    const rule = mapIntegrationRule(
      sqlite.prepare('SELECT * FROM integration_rules WHERE id=?').get(ruleId) as Record<
        string,
        unknown
      >,
    );
    const contractVersionId = materializeRuleRevision(sqlite, input.integrationId, rule);
    appendAuditWith(
      sqlite,
      'integration.rule_created',
      'integration_rule',
      ruleId,
      {
        integrationId: input.integrationId,
        contractVersionId,
        revision: 1,
        status: input.status,
      },
      input.actorId ?? 'usr_local',
    );
    sqlite.exec('COMMIT');
    return rule;
  } catch (error) {
    try {
      sqlite.exec('ROLLBACK');
    } catch {
      // No transaction was active.
    }
    throw error;
  } finally {
    sqlite.close();
  }
}

export type UpdateIntegrationRuleResult =
  | { kind: 'not_found' }
  | { kind: 'conflict'; current: IntegrationRuleRecord }
  | { kind: 'updated'; value: IntegrationRuleRecord };

export function updateIntegrationRule(input: {
  integrationId: string;
  ruleId: string;
  expectedRevision: number;
  naturalLanguage: string;
  structured: IntegrationRuleStructured | null;
  status: IntegrationRuleRecord['status'];
  actorId?: string;
}): UpdateIntegrationRuleResult {
  const current = getIntegrationRule(input.integrationId, input.ruleId);
  if (!current) return { kind: 'not_found' };
  if (current.revision !== input.expectedRevision) return { kind: 'conflict', current };
  const { sqlite } = openDatabase();
  const updatedAt = timestamp();
  try {
    sqlite.exec('BEGIN IMMEDIATE');
    const update = sqlite
      .prepare(
        'UPDATE integration_rules SET natural_language=?,structured_json=?,status=?,revision=revision+1,updated_at=? WHERE integration_id=? AND id=? AND revision=?',
      )
      .run(
        input.naturalLanguage,
        input.structured === null ? null : JSON.stringify(input.structured),
        input.status,
        updatedAt,
        input.integrationId,
        input.ruleId,
        input.expectedRevision,
      );
    if (!update.changes) {
      sqlite.exec('ROLLBACK');
      const latest = getIntegrationRule(input.integrationId, input.ruleId);
      return latest ? { kind: 'conflict', current: latest } : { kind: 'not_found' };
    }
    const value = mapIntegrationRule(
      sqlite.prepare('SELECT * FROM integration_rules WHERE id=?').get(input.ruleId) as Record<
        string,
        unknown
      >,
    );
    const contractVersionId = materializeRuleRevision(sqlite, input.integrationId, value);
    appendAuditWith(
      sqlite,
      'integration.rule_updated',
      'integration_rule',
      input.ruleId,
      {
        integrationId: input.integrationId,
        contractVersionId,
        revision: value.revision,
        status: value.status,
      },
      input.actorId ?? 'usr_local',
    );
    sqlite.exec('COMMIT');
    return { kind: 'updated', value };
  } catch (error) {
    try {
      sqlite.exec('ROLLBACK');
    } catch {
      // No transaction was active.
    }
    throw error;
  } finally {
    sqlite.close();
  }
}

export type DeleteIntegrationRuleResult =
  | { kind: 'not_found' }
  | { kind: 'immutable'; current: IntegrationRuleRecord }
  | { kind: 'deleted' };

export function deleteIntegrationRule(
  integrationId: string,
  ruleId: string,
  actorId = 'usr_local',
): DeleteIntegrationRuleResult {
  const { sqlite } = openDatabase();
  try {
    sqlite.exec('BEGIN IMMEDIATE');
    const row = sqlite
      .prepare('SELECT * FROM integration_rules WHERE integration_id=? AND id=?')
      .get(integrationId, ruleId) as Record<string, unknown> | undefined;
    if (!row) {
      sqlite.exec('ROLLBACK');
      return { kind: 'not_found' };
    }
    const current = mapIntegrationRule(row);
    if (!['draft', 'needs_confirmation'].includes(current.status)) {
      sqlite.exec('ROLLBACK');
      return { kind: 'immutable', current };
    }
    const deleted = sqlite
      .prepare(
        "DELETE FROM integration_rules WHERE integration_id=? AND id=? AND status IN ('draft','needs_confirmation')",
      )
      .run(integrationId, ruleId);
    if (!deleted.changes) {
      const latest = sqlite
        .prepare('SELECT * FROM integration_rules WHERE integration_id=? AND id=?')
        .get(integrationId, ruleId) as Record<string, unknown> | undefined;
      sqlite.exec('ROLLBACK');
      return latest
        ? { kind: 'immutable', current: mapIntegrationRule(latest) }
        : { kind: 'not_found' };
    }
    appendAuditWith(
      sqlite,
      'integration.rule_deleted',
      'integration_rule',
      ruleId,
      { integrationId, revision: current.revision },
      actorId,
    );
    sqlite.exec('COMMIT');
    return { kind: 'deleted' };
  } catch (error) {
    try {
      sqlite.exec('ROLLBACK');
    } catch {
      // No transaction was active.
    }
    throw error;
  } finally {
    sqlite.close();
  }
}

function activeContractIdentity(
  sqlite: ReturnType<typeof openDatabase>['sqlite'],
  integrationId: string,
): { id: string; checksum: string } | undefined {
  const row = sqlite
    .prepare(
      'SELECT cv.id,cv.contract_json FROM adapters a JOIN contract_versions cv ON cv.id=a.active_draft_version_id WHERE a.id=?',
    )
    .get(integrationId) as { id: string; contract_json: string } | undefined;
  if (!row) return undefined;
  return {
    id: row.id,
    checksum: contractChecksum(JSON.parse(row.contract_json) as unknown),
  };
}

function mergeAIProvenance(
  contract: Record<string, unknown>,
  provenance: IntegrationAIProvenanceRecord,
): void {
  const existing =
    contract.provenance && typeof contract.provenance === 'object'
      ? (contract.provenance as Record<string, unknown>)
      : { generated_by: 'morphism', application_version: '0.1.0' };
  const ai =
    existing.ai && typeof existing.ai === 'object'
      ? (existing.ai as Record<string, unknown>)
      : {};
  const calls = Array.isArray(ai.calls) ? ai.calls : [];
  const call = {
    provider: provenance.provider,
    model: provenance.model,
    prompt_template: provenance.promptTemplate,
    context_fingerprint: provenance.contextFingerprint,
    response_fingerprint: provenance.responseFingerprint,
  };
  const nextCalls = calls.some(
    (item) =>
      item &&
      typeof item === 'object' &&
      (item as Record<string, unknown>).response_fingerprint === provenance.responseFingerprint,
  )
    ? calls
    : [...calls, call];
  contract.provenance = {
    ...existing,
    ai: { suggestions_used: true, calls: nextCalls },
  };
}

export function appendIntegrationAIProvenance(
  integrationId: string,
  provenance: IntegrationAIProvenanceRecord,
  actorId = 'usr_local',
): boolean {
  const fingerprint = /^sha256:[a-f0-9]{64}$/;
  if (
    !fingerprint.test(provenance.contextFingerprint) ||
    !fingerprint.test(provenance.responseFingerprint)
  )
    throw new Error('Integration AI provenance fingerprints are invalid.');
  const { sqlite } = openDatabase();
  const updatedAt = timestamp();
  try {
    sqlite.exec('BEGIN IMMEDIATE');
    const row = sqlite
      .prepare(
        `SELECT a.active_draft_version_id,cv.status,cv.contract_json
         FROM adapters a JOIN contract_versions cv ON cv.id=a.active_draft_version_id
         WHERE a.id=?`,
      )
      .get(integrationId) as
      | { active_draft_version_id: string; status: string; contract_json: string }
      | undefined;
    if (!row) return false;
    if (!['draft', 'in_review'].includes(row.status))
      throw new Error('AI provenance can be added only to the active draft.');
    const contract = JSON.parse(row.contract_json) as Record<string, unknown>;
    mergeAIProvenance(contract, provenance);
    sqlite
      .prepare('UPDATE contract_versions SET contract_json=? WHERE id=?')
      .run(JSON.stringify(contract), row.active_draft_version_id);
    sqlite.prepare('UPDATE adapters SET updated_at=? WHERE id=?').run(updatedAt, integrationId);
    appendAuditWith(
      sqlite,
      'integration.ai_provenance_recorded',
      'contract_version',
      row.active_draft_version_id,
      {
        integrationId,
        provider: provenance.provider,
        model: provenance.model,
        promptTemplate: provenance.promptTemplate,
        contextFingerprint: provenance.contextFingerprint,
        responseFingerprint: provenance.responseFingerprint,
      },
      actorId,
    );
    sqlite.exec('COMMIT');
    return true;
  } catch (error) {
    try {
      sqlite.exec('ROLLBACK');
    } catch {
      // No transaction was active.
    }
    throw error;
  } finally {
    sqlite.close();
  }
}

export function applyIntegrationBuildResult(input: {
  integrationId: string;
  taskId: string;
  expectedDraftChecksum: string;
  proposals: Array<Record<string, unknown>>;
  clarifications: IntegrationBuildClarification[];
  provenance: IntegrationAIProvenanceRecord;
  actorId?: string;
}): ApplyIntegrationBuildResult {
  assertUniqueIntegrationBuildArtifacts(input.proposals, input.clarifications);
  const fingerprint = /^sha256:[a-f0-9]{64}$/;
  if (
    !fingerprint.test(input.expectedDraftChecksum) ||
    !fingerprint.test(input.provenance.contextFingerprint) ||
    !fingerprint.test(input.provenance.responseFingerprint)
  )
    throw new Error('Integration build fingerprints are invalid.');
  const { sqlite } = openDatabase();
  const updatedAt = timestamp();
  const actorId = input.actorId ?? 'usr_local';
  try {
    sqlite.exec('BEGIN IMMEDIATE');
    const row = sqlite
      .prepare(
        `SELECT a.active_draft_version_id,cv.status,cv.contract_json
         FROM adapters a JOIN contract_versions cv ON cv.id=a.active_draft_version_id
         WHERE a.id=?`,
      )
      .get(input.integrationId) as
      | { active_draft_version_id: string; status: string; contract_json: string }
      | undefined;
    if (!row) {
      sqlite.exec('ROLLBACK');
      return { kind: 'not_found' };
    }
    if (!['draft', 'in_review'].includes(row.status))
      throw new Error('A build can be applied only to the active draft.');
    const alreadyApplied = sqlite
      .prepare(
        "SELECT id FROM audit_events WHERE action='integration.build_applied' AND subject_type='ai_analysis_task' AND subject_id=? LIMIT 1",
      )
      .get(input.taskId);
    if (alreadyApplied) {
      const contract = JSON.parse(row.contract_json) as Record<string, unknown>;
      sqlite.exec('ROLLBACK');
      return {
        kind: 'already_applied',
        draftChecksum: contractChecksum(contract),
        proposalCount: input.proposals.length,
        clarificationCount: input.clarifications.length,
      };
    }
    const contract = JSON.parse(row.contract_json) as Record<string, unknown>;
    const currentDraftChecksum = contractChecksum(contract);
    if (currentDraftChecksum !== input.expectedDraftChecksum) {
      sqlite.exec('ROLLBACK');
      return { kind: 'conflict', currentDraftChecksum };
    }
    const currentMappings = Array.isArray(contract.mappings)
      ? (contract.mappings as Array<Record<string, unknown>>)
      : [];
    const protectedTargets = new Set(
      currentMappings
        .filter((mapping) => mapping.status === 'approved' || mapping.locked === true)
        .map((mapping) => String(mapping.target)),
    );
    const proposals = input.proposals.filter(
      (proposal) => !protectedTargets.has(String(proposal.target)),
    );
    const proposalTargets = new Set(proposals.map((proposal) => String(proposal.target)));
    contract.mappings = [
      ...currentMappings.filter(
        (mapping) =>
          protectedTargets.has(String(mapping.target)) ||
          !proposalTargets.has(String(mapping.target)),
      ),
      ...proposals,
    ];
    mergeAIProvenance(contract, input.provenance);
    sqlite
      .prepare('UPDATE contract_versions SET contract_json=? WHERE id=?')
      .run(JSON.stringify(contract), row.active_draft_version_id);
    for (const clarification of input.clarifications) {
      const clarificationId = identifier('clr');
      sqlite
        .prepare(
          "INSERT INTO clarification_items(id,contract_version_id,mapping_rule_id,question,reason,context_json,response_schema_json,sensitivity,status,created_by,created_at) VALUES (?,?,?,?,?,?,?,'internal','open',?,?)",
        )
        .run(
          clarificationId,
          row.active_draft_version_id,
          clarification.id,
          clarification.question,
          'Morphism needs an explicit answer before it can safely complete this mapping.',
          JSON.stringify({ targets: clarification.targets, sources: clarification.sources }),
          JSON.stringify({ type: 'string' }),
          actorId,
          updatedAt,
        );
      appendAuditWith(
        sqlite,
        'clarification.created',
        'clarification',
        clarificationId,
        {
          contractId: row.active_draft_version_id,
          mappingRuleId: clarification.id,
          sensitivity: 'internal',
        },
        actorId,
      );
    }
    sqlite
      .prepare(
        "UPDATE integration_creation_drafts SET current_step='build',updated_at=?,completed_at=COALESCE(completed_at,?) WHERE integration_id=?",
      )
      .run(updatedAt, updatedAt, input.integrationId);
    sqlite.prepare('UPDATE adapters SET updated_at=? WHERE id=?').run(updatedAt, input.integrationId);
    const draftChecksum = contractChecksum(contract);
    appendAuditWith(
      sqlite,
      'integration.build_applied',
      'ai_analysis_task',
      input.taskId,
      {
        integrationId: input.integrationId,
        contractVersionId: row.active_draft_version_id,
        draftChecksum,
        proposalCount: proposals.length,
        clarificationCount: input.clarifications.length,
        contextFingerprint: input.provenance.contextFingerprint,
        responseFingerprint: input.provenance.responseFingerprint,
      },
      actorId,
    );
    for (const proposal of proposals) {
      if (proposal.status !== 'approved' || proposal.locked !== true) continue;
      appendAuditWith(
        sqlite,
        'mapping.routine_system_applied',
        'contract_version',
        row.active_draft_version_id,
        {
          integrationId: input.integrationId,
          mappingId: String(proposal.id),
          target: String(proposal.target),
        },
        actorId,
      );
    }
    sqlite.exec('COMMIT');
    return {
      kind: 'applied',
      draftChecksum,
      proposalCount: proposals.length,
      clarificationCount: input.clarifications.length,
    };
  } catch (error) {
    try {
      sqlite.exec('ROLLBACK');
    } catch {
      // No transaction was active.
    }
    throw error;
  } finally {
    sqlite.close();
  }
}

function assertUniqueIntegrationBuildArtifacts(
  proposals: Array<Record<string, unknown>>,
  clarifications: IntegrationBuildClarification[],
): void {
  const proposalIds = uniqueBuildValues(proposals, 'id', 'proposal ID');
  uniqueBuildValues(proposals, 'target', 'proposal target');
  const clarificationIds = uniqueBuildValues(clarifications, 'id', 'clarification ID');
  for (const id of clarificationIds) {
    if (proposalIds.has(id)) throw new Error(`Duplicate build artifact ID "${id}".`);
  }
}

function uniqueBuildValues<T extends Record<string, unknown>>(
  records: T[],
  key: keyof T,
  label: string,
): Set<string> {
  const values = new Set<string>();
  for (const record of records) {
    const value = record[key];
    if (typeof value !== 'string' || !value.trim())
      throw new Error(`Integration build ${label} must be a non-empty string.`);
    if (values.has(value)) throw new Error(`Duplicate build ${label} "${value}".`);
    values.add(value);
  }
  return values;
}

function defaultIntegrationProjectId(): string {
  const { sqlite } = openDatabase();
  try {
    const existing = sqlite
      .prepare("SELECT value FROM system_state WHERE key='default_integration_project_id'")
      .get() as { value: string } | undefined;
    if (existing && sqlite.prepare('SELECT id FROM projects WHERE id=?').get(existing.value))
      return existing.value;
  } finally {
    sqlite.close();
  }

  const project = createProject({
    name: 'Integrations',
    description: 'Internal collection for the default Integration workspace.',
  });
  const database = openDatabase();
  try {
    database.sqlite
      .prepare(
        "INSERT INTO system_state(key,value,updated_at) VALUES ('default_integration_project_id',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at",
      )
      .run(project.id, timestamp());
  } finally {
    database.sqlite.close();
  }
  return project.id;
}

export function createIntegration(input: {
  name: string;
  purpose?: string;
  goal?: string;
  projectId?: string;
  actorId?: string;
}): IntegrationRecord {
  const projectId = input.projectId ?? defaultIntegrationProjectId();
  if (!getProject(projectId)) throw new Error('Collection project not found.');
  const adapter = createAdapter(projectId, {
    name: input.name,
    description: input.purpose ?? '',
  }, input.actorId ?? 'usr_local');
  if (!adapter) throw new Error('Integration could not be created.');
  const createdAt = timestamp();
  const database = openDatabase();
  try {
    database.sqlite.exec('BEGIN IMMEDIATE');
    database.sqlite
      .prepare(
        "INSERT INTO integration_metadata(integration_id,status,setup_completed,created_at,updated_at) VALUES (?,'active',0,?,?)",
      )
      .run(adapter.id, createdAt, createdAt);
    database.sqlite
      .prepare(
        "INSERT INTO integration_creation_drafts(id,integration_id,goal,context_rules_json,current_step,created_at,updated_at) VALUES (?,?,?,'[]','intent',?,?)",
      )
      .run(identifier('icd'), adapter.id, input.goal ?? '', createdAt, createdAt);
    database.sqlite.exec('COMMIT');
  } catch (error) {
    database.sqlite.exec('ROLLBACK');
    throw error;
  } finally {
    database.sqlite.close();
  }
  appendAudit(
    'integration.created',
    'adapter',
    adapter.id,
    { projectId, name: input.name },
    input.actorId ?? 'usr_local',
  );
  return getIntegrationRecord(adapter.id)!;
}

export function listIntegrationRecords(includeArchived = false): IntegrationRecord[] {
  const { sqlite } = openDatabase();
  try {
    return (
      sqlite
        .prepare(
          `SELECT a.*,p.name collection_name,
            CASE WHEN p.status='archived' THEN 'archived' ELSE COALESCE(im.status,'active') END integration_status,
            COALESCE(im.setup_completed,CASE WHEN cv.target_schema_id IS NOT NULL AND EXISTS(SELECT 1 FROM source_artifacts s WHERE s.adapter_id=a.id AND s.status='ready') THEN 1 ELSE 0 END) setup_completed,
            COALESCE(im.archived_at,p.archived_at) archived_at
           FROM adapters a
           JOIN projects p ON p.id=a.project_id
           LEFT JOIN contract_versions cv ON cv.id=a.active_draft_version_id
           LEFT JOIN integration_metadata im ON im.integration_id=a.id
           WHERE p.organisation_id='org_local' ${includeArchived ? '' : "AND p.status='active' AND COALESCE(im.status,'active')='active'"}
           ORDER BY a.updated_at DESC,a.id DESC`,
        )
        .all() as Record<string, unknown>[]
    ).map(mapIntegration);
  } finally {
    sqlite.close();
  }
}

export function listIntegrationPresentationSnapshots(): IntegrationPresentationSnapshot[] {
  const { sqlite } = openDatabase();
  try {
    const rows = sqlite
      .prepare(
        `SELECT a.*,p.name collection_name,
          CASE WHEN p.status='archived' THEN 'archived' ELSE COALESCE(im.status,'active') END integration_status,
          COALESCE(im.setup_completed,0) setup_completed,
          COALESCE(im.archived_at,p.archived_at) archived_at,
          active.contract_json active_contract_json,
          active.semantic_version active_semantic_version,
          published.id published_id,
          published.contract_json published_contract_json,
          published.semantic_version published_semantic_version,
          source.id source_id,
          source.filename source_filename,
          source.format source_format,
          source.status source_status,
          target.id target_id,
          target.name target_name,
          target.schema_json target_schema_json,
          EXISTS(
            SELECT 1 FROM ai_analysis_tasks task
            WHERE task.adapter_id=a.id
              AND task.status IN ('queued','preparing_context','analyzing','retrying')
          ) build_in_progress,
          (
            SELECT COUNT(*) FROM clarification_items clarification
            WHERE clarification.contract_version_id=a.active_draft_version_id
              AND clarification.status='open'
          ) open_clarification_count,
          (
            SELECT audit.created_at FROM audit_events audit
            WHERE audit.action='contract.exported' AND audit.subject_id=published.id
            ORDER BY audit.rowid DESC LIMIT 1
          ) last_exported_at
         FROM adapters a
         JOIN projects p ON p.id=a.project_id
         LEFT JOIN integration_metadata im ON im.integration_id=a.id
         JOIN contract_versions active ON active.id=a.active_draft_version_id
         LEFT JOIN contract_versions published ON published.id=COALESCE(
           a.latest_published_version_id,
           (
             SELECT fallback.id FROM contract_versions fallback
             WHERE fallback.adapter_id=a.id AND fallback.status='published'
             ORDER BY fallback.published_at DESC,fallback.created_at DESC LIMIT 1
           )
         )
         LEFT JOIN source_artifacts source ON source.id=(
           SELECT candidate.id FROM source_artifacts candidate
           WHERE candidate.adapter_id=a.id
           ORDER BY CASE WHEN candidate.status='ready' THEN 0 ELSE 1 END,candidate.created_at DESC
           LIMIT 1
         )
         LEFT JOIN target_schemas target ON target.id=active.target_schema_id
         WHERE p.organisation_id='org_local'
         ORDER BY a.updated_at DESC,a.id DESC`,
      )
      .all() as Record<string, unknown>[];
    const activeIdentities = new Map(
      rows.map((row) => {
        const draft = JSON.parse(String(row.active_contract_json)) as Record<string, unknown>;
        return [
          String(row.id),
          { contractVersionId: String(row.active_draft_version_id), checksum: contractChecksum(draft) },
        ] as const;
      }),
    );
    const verificationRows = sqlite
      .prepare(
        `SELECT run.* FROM integration_verification_runs run
         JOIN adapters a ON a.id=run.integration_id
         WHERE run.contract_version_id=a.active_draft_version_id
         ORDER BY run.created_at DESC,run.id DESC`,
      )
      .all() as Record<string, unknown>[];
    const currentRuns = new Map<string, Record<string, unknown>[]>();
    for (const run of verificationRows) {
      const integrationId = String(run.integration_id);
      const active = activeIdentities.get(integrationId);
      if (!active || String(run.contract_checksum) !== active.checksum) continue;
      const existing = currentRuns.get(integrationId) ?? [];
      existing.push(run);
      currentRuns.set(integrationId, existing);
    }
    return rows.map((row) => {
      const integrationId = String(row.id);
      const runs = currentRuns.get(integrationId) ?? [];
      const latestLocal = runs.find((run) => run.kind === 'local');
      const lastPassed = runs.find((run) => run.status === 'passed');
      return {
        record: mapIntegration(row),
        draft: JSON.parse(String(row.active_contract_json)) as Record<string, unknown>,
        activeSemanticVersion:
          row.active_semantic_version === null ? null : String(row.active_semantic_version),
        published:
          row.published_id === null
            ? null
            : {
                id: String(row.published_id),
                semanticVersion:
                  row.published_semantic_version === null
                    ? null
                    : String(row.published_semantic_version),
                contract: JSON.parse(String(row.published_contract_json)) as Record<
                  string,
                  unknown
                >,
              },
        source:
          row.source_id === null
            ? null
            : {
                filename: String(row.source_filename),
                format: String(row.source_format),
                status: String(row.source_status),
              },
        target:
          row.target_id === null
            ? null
            : {
                name: String(row.target_name),
                schema_json: String(row.target_schema_json),
              },
        facts: {
          buildInProgress: Boolean(row.build_in_progress),
          blockingFailureCount: blockingVerificationFailureCount(latestLocal),
          lastVerifiedAt:
            lastPassed?.completed_at === null || lastPassed?.completed_at === undefined
              ? null
              : String(lastPassed.completed_at),
        },
        openClarificationCount: Number(row.open_clarification_count),
        lastExportedAt:
          row.last_exported_at === null ? null : String(row.last_exported_at),
      };
    });
  } finally {
    sqlite.close();
  }
}

export function getIntegrationRecord(integrationId: string): IntegrationRecord | undefined {
  const { sqlite } = openDatabase();
  try {
    const row = sqlite
      .prepare(
        `SELECT a.*,p.name collection_name,
          CASE WHEN p.status='archived' THEN 'archived' ELSE COALESCE(im.status,'active') END integration_status,
          COALESCE(im.setup_completed,CASE WHEN cv.target_schema_id IS NOT NULL AND EXISTS(SELECT 1 FROM source_artifacts s WHERE s.adapter_id=a.id AND s.status='ready') THEN 1 ELSE 0 END) setup_completed,
          COALESCE(im.archived_at,p.archived_at) archived_at
         FROM adapters a JOIN projects p ON p.id=a.project_id
         LEFT JOIN contract_versions cv ON cv.id=a.active_draft_version_id
         LEFT JOIN integration_metadata im ON im.integration_id=a.id WHERE a.id=?`,
      )
      .get(integrationId) as Record<string, unknown> | undefined;
    return row ? mapIntegration(row) : undefined;
  } finally {
    sqlite.close();
  }
}

export function getIntegrationOperationalFacts(
  integrationId: string,
): IntegrationOperationalFacts {
  const { sqlite } = openDatabase();
  try {
    const current = activeContractIdentity(sqlite, integrationId);
    const active = sqlite
      .prepare(
        "SELECT COUNT(*) count FROM ai_analysis_tasks WHERE adapter_id=? AND status IN ('queued','preparing_context','analyzing','retrying')",
      )
      .get(integrationId) as { count: number };
    const latestLocal = sqlite
      .prepare(
        "SELECT status,summary_json,completed_at FROM integration_verification_runs WHERE integration_id=? AND contract_version_id=? AND contract_checksum=? AND kind='local' ORDER BY created_at DESC,id DESC LIMIT 1",
      )
      .get(integrationId, current?.id ?? '', current?.checksum ?? '') as
      | { status: string; summary_json: string; completed_at: string | null }
      | undefined;
    const lastPassed = sqlite
      .prepare(
        "SELECT completed_at FROM integration_verification_runs WHERE integration_id=? AND contract_version_id=? AND contract_checksum=? AND status='passed' ORDER BY completed_at DESC,id DESC LIMIT 1",
      )
      .get(integrationId, current?.id ?? '', current?.checksum ?? '') as
      | { completed_at: string | null }
      | undefined;
    return {
      buildInProgress: Number(active.count) > 0,
      blockingFailureCount: blockingVerificationFailureCount(latestLocal),
      lastVerifiedAt: lastPassed?.completed_at ?? null,
    };
  } finally {
    sqlite.close();
  }
}

export function createIntegrationVerificationRun(input: {
  integrationId: string;
  kind: IntegrationVerificationRunRecord['kind'];
  environment?: NonNullable<IntegrationVerificationRunRecord['environment']>;
  status?: IntegrationVerificationRunRecord['status'];
  summary?: Record<string, unknown>;
  actorId?: string;
}): IntegrationVerificationRunRecord | undefined {
  const { sqlite } = openDatabase();
  const runId = identifier('ivr');
  const createdAt = timestamp();
  const status = input.status ?? 'queued';
  let created: IntegrationVerificationRunRecord | undefined;
  try {
    const current = activeContractIdentity(sqlite, input.integrationId);
    if (!current) return undefined;
    sqlite
      .prepare(
        'INSERT INTO integration_verification_runs(id,integration_id,contract_version_id,contract_checksum,kind,environment,status,summary_json,created_by,created_at,updated_at,completed_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
      )
      .run(
        runId,
        input.integrationId,
        current.id,
        current.checksum,
        input.kind,
        input.environment ?? null,
        status,
        JSON.stringify(input.summary ?? {}),
        input.actorId ?? 'usr_local',
        createdAt,
        createdAt,
        ['passed', 'failed', 'cancelled'].includes(status) ? createdAt : null,
      );
    created = mapVerificationRun(
      sqlite.prepare('SELECT * FROM integration_verification_runs WHERE id=?').get(runId) as Record<
        string,
        unknown
      >,
    );
  } finally {
    sqlite.close();
  }
  appendAudit(
    `integration.verification_${status}`,
    'integration_verification_run',
    runId,
    { integrationId: input.integrationId, kind: input.kind, contractChecksum: created.contractChecksum },
    input.actorId ?? 'usr_local',
  );
  return created;
}

export function updateIntegrationVerificationRun(
  runId: string,
  input: {
    status: IntegrationVerificationRunRecord['status'];
    summary?: Record<string, unknown>;
  },
  actorId = 'usr_local',
): IntegrationVerificationRunRecord | undefined {
  const { sqlite } = openDatabase();
  const updatedAt = timestamp();
  let updated: IntegrationVerificationRunRecord | undefined;
  try {
    const existing = sqlite
      .prepare('SELECT * FROM integration_verification_runs WHERE id=?')
      .get(runId) as Record<string, unknown> | undefined;
    if (!existing) return undefined;
    sqlite
      .prepare(
        'UPDATE integration_verification_runs SET status=?,summary_json=?,updated_at=?,completed_at=? WHERE id=?',
      )
      .run(
        input.status,
        JSON.stringify(
          input.summary ??
            (JSON.parse(String(existing.summary_json)) as Record<string, unknown>),
        ),
        updatedAt,
        ['passed', 'failed', 'cancelled'].includes(input.status) ? updatedAt : null,
        runId,
      );
    updated = mapVerificationRun(
      sqlite.prepare('SELECT * FROM integration_verification_runs WHERE id=?').get(runId) as Record<
        string,
        unknown
      >,
    );
  } finally {
    sqlite.close();
  }
  appendAudit(
    `integration.verification_${input.status}`,
    'integration_verification_run',
    runId,
    { integrationId: updated.integrationId, contractChecksum: updated.contractChecksum },
    actorId,
  );
  return updated;
}

export function listIntegrationVerificationRuns(
  integrationId: string,
  options: { currentChecksumOnly?: boolean } = {},
): IntegrationVerificationRunRecord[] {
  const { sqlite } = openDatabase();
  try {
    const current = options.currentChecksumOnly
      ? activeContractIdentity(sqlite, integrationId)
      : undefined;
    if (options.currentChecksumOnly && !current) return [];
    return (
      sqlite
        .prepare(
          `SELECT * FROM integration_verification_runs WHERE integration_id=? ${
            options.currentChecksumOnly ? 'AND contract_version_id=? AND contract_checksum=?' : ''
          } ORDER BY created_at DESC,id DESC`,
        )
        .all(
          integrationId,
          ...(current ? [current.id, current.checksum] : []),
        ) as Record<string, unknown>[]
    ).map(mapVerificationRun);
  } finally {
    sqlite.close();
  }
}

export function updateIntegration(
  integrationId: string,
  input: { name?: string; purpose?: string; action?: 'archive' | 'restore'; setupCompleted?: boolean },
  actorId = 'usr_local',
): IntegrationRecord | undefined {
  const existing = getIntegrationRecord(integrationId);
  if (!existing) return undefined;
  const updatedAt = timestamp();
  const status = input.action === 'archive' ? 'archived' : input.action === 'restore' ? 'active' : existing.status;
  const database = openDatabase();
  try {
    database.sqlite.exec('BEGIN IMMEDIATE');
    database.sqlite
      .prepare('UPDATE adapters SET name=?,description=?,updated_at=? WHERE id=?')
      .run(input.name ?? existing.name, input.purpose ?? existing.purpose, updatedAt, integrationId);
    database.sqlite
      .prepare(
        `INSERT INTO integration_metadata(integration_id,status,setup_completed,archived_by,archived_at,created_at,updated_at)
         VALUES (?,?,?,?,?,?,?)
         ON CONFLICT(integration_id) DO UPDATE SET status=excluded.status,setup_completed=excluded.setup_completed,archived_by=excluded.archived_by,archived_at=excluded.archived_at,updated_at=excluded.updated_at`,
      )
      .run(
        integrationId,
        status,
        (input.setupCompleted ?? existing.setupCompleted) ? 1 : 0,
        status === 'archived' ? actorId : null,
        status === 'archived' ? updatedAt : null,
        existing.createdAt,
        updatedAt,
      );
    database.sqlite.exec('COMMIT');
  } catch (error) {
    database.sqlite.exec('ROLLBACK');
    throw error;
  } finally {
    database.sqlite.close();
  }
  appendAudit(
    `integration.${input.action ?? 'updated'}`,
    'adapter',
    integrationId,
    {
      renamed: input.name !== undefined,
      purposeChanged: input.purpose !== undefined,
      setupCompleted: input.setupCompleted,
    },
    actorId,
  );
  return getIntegrationRecord(integrationId);
}

export function getIntegrationCreationDraft(
  integrationId: string,
): IntegrationCreationDraftRecord | undefined {
  const { sqlite } = openDatabase();
  try {
    const row = sqlite
      .prepare('SELECT * FROM integration_creation_drafts WHERE integration_id=?')
      .get(integrationId) as Record<string, unknown> | undefined;
    return row ? mapCreationDraft(row) : undefined;
  } finally {
    sqlite.close();
  }
}

export function saveIntegrationCreationDraft(
  integrationId: string,
  input: {
    goal?: string;
    sourceDescriptor?: Record<string, unknown> | null;
    destinationDescriptor?: Record<string, unknown> | null;
    sourceArtifactId?: string | null;
    targetSchemaId?: string | null;
    contextRules?: Array<Record<string, unknown>>;
    currentStep?: CreationDraftStep;
    completed?: boolean;
  },
  actorId = 'usr_local',
): IntegrationCreationDraftRecord | undefined {
  const existing = getIntegrationCreationDraft(integrationId);
  if (!existing) return undefined;
  const updatedAt = timestamp();
  const database = openDatabase();
  try {
    database.sqlite
      .prepare(
        `UPDATE integration_creation_drafts SET goal=?,source_descriptor_json=?,destination_descriptor_json=?,source_artifact_id=?,target_schema_id=?,context_rules_json=?,current_step=?,updated_at=?,completed_at=? WHERE integration_id=?`,
      )
      .run(
        input.goal ?? existing.goal,
        JSON.stringify(input.sourceDescriptor === undefined ? existing.sourceDescriptor : input.sourceDescriptor),
        JSON.stringify(
          input.destinationDescriptor === undefined
            ? existing.destinationDescriptor
            : input.destinationDescriptor,
        ),
        input.sourceArtifactId === undefined ? existing.sourceArtifactId : input.sourceArtifactId,
        input.targetSchemaId === undefined ? existing.targetSchemaId : input.targetSchemaId,
        JSON.stringify(input.contextRules ?? existing.contextRules),
        input.currentStep ?? existing.currentStep,
        updatedAt,
        input.completed ? updatedAt : existing.completedAt,
        integrationId,
      );
  } finally {
    database.sqlite.close();
  }
  appendAudit(
    'integration.creation_draft_saved',
    'adapter',
    integrationId,
    {
      step: input.currentStep ?? existing.currentStep,
      completed: input.completed ?? false,
    },
    actorId,
  );
  return getIntegrationCreationDraft(integrationId);
}

export function deleteIntegrationCreationDraft(
  integrationId: string,
  actorId = 'usr_local',
): boolean {
  const { sqlite } = openDatabase();
  let deleted = false;
  try {
    const result = sqlite
      .prepare('DELETE FROM integration_creation_drafts WHERE integration_id=?')
      .run(integrationId);
    deleted = Boolean(result.changes);
  } finally {
    sqlite.close();
  }
  if (deleted)
    appendAudit(
      'integration.creation_draft_deleted',
      'adapter',
      integrationId,
      {},
      actorId,
    );
  return deleted;
}

export type DeleteDraftIntegrationResult =
  | { deleted: true }
  | {
      deleted: false;
      reason: 'not_found' | 'published_versions' | 'executions' | 'busy' | 'cleanup_failed';
    };

type DeleteDraftIntegrationBlockReason = Exclude<
  Extract<DeleteDraftIntegrationResult, { deleted: false }>['reason'],
  'cleanup_failed'
>;

type StagedCleanupPath = { original: string; staged: string };

const deletionTombstonePattern = /\.morphism-delete-[0-9a-f]{32}$/;

function isInside(root: string, path: string): boolean {
  const child = relative(root, path);
  return child.length > 0 && !child.startsWith('..') && !isAbsolute(child);
}

function deletionBlockReason(
  sqlite: ReturnType<typeof openDatabase>['sqlite'],
  integrationId: string,
): DeleteDraftIntegrationBlockReason | undefined {
  const adapter = sqlite.prepare('SELECT id FROM adapters WHERE id=?').get(integrationId);
  if (!adapter) return 'not_found';
  const published = sqlite
    .prepare(
      "SELECT COUNT(*) count FROM contract_versions WHERE adapter_id=? AND status IN ('published','superseded')",
    )
    .get(integrationId) as { count: number };
  if (Number(published.count) > 0) return 'published_versions';
  const executions = sqlite
    .prepare(
      'SELECT COUNT(*) count FROM executions e JOIN contract_versions cv ON cv.id=e.contract_version_id WHERE cv.adapter_id=?',
    )
    .get(integrationId) as { count: number };
  if (Number(executions.count) > 0) return 'executions';
  const activeAI = sqlite
    .prepare(
      "SELECT COUNT(*) count FROM ai_analysis_tasks WHERE adapter_id=? AND status IN ('queued','preparing_context','analyzing','retrying')",
    )
    .get(integrationId) as { count: number };
  if (Number(activeAI.count) > 0) return 'busy';
  return undefined;
}

function restoreStagedCleanupPaths(stagedPaths: StagedCleanupPath[]): void {
  while (stagedPaths.length > 0) {
    const path = stagedPaths.at(-1)!;
    renameSync(path.staged, path.original);
    stagedPaths.pop();
  }
}

function listDeletionTombstones(root: string): string[] {
  const directories = [root];
  const tombstones: string[] = [];
  while (directories.length > 0) {
    const directory = directories.pop()!;
    let entries: Dirent<string>[];
    try {
      entries = readdirSync(directory, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const path = resolve(directory, entry.name);
      if (entry.isDirectory()) {
        directories.push(path);
        continue;
      }
      if (entry.isFile() && deletionTombstonePattern.test(entry.name)) tombstones.push(path);
    }
  }
  return tombstones;
}

function integrationDeletionReferences(
  sqlite: ReturnType<typeof openDatabase>['sqlite'],
): Set<string> {
  const referenced = new Set<string>();
  const sources = sqlite
    .prepare('SELECT encrypted_path FROM source_artifacts WHERE encrypted_path IS NOT NULL')
    .all() as Array<{ encrypted_path: string }>;
  for (const source of sources) referenced.add(resolve(source.encrypted_path));
  const jobs = sqlite.prepare('SELECT payload FROM jobs').all() as Array<{ payload: string }>;
  for (const job of jobs) {
    try {
      const payload = JSON.parse(job.payload) as { inputPath?: unknown; tempPath?: unknown };
      if (typeof payload.inputPath === 'string') referenced.add(resolve(payload.inputPath));
      if (typeof payload.tempPath === 'string') referenced.add(resolve(payload.tempPath));
    } catch {
      // Malformed job payloads remain owned by the worker's normal failure handling.
    }
  }
  return referenced;
}

export type IntegrationDeletionCleanupResult = {
  removed: number;
  restored: number;
  pending: number;
};

/**
 * Reconciles durable hard-delete tombstones after an interrupted or deferred cleanup.
 * A still-referenced file is restored because its database transaction rolled back;
 * an unreferenced file belongs to a committed deletion and is removed.
 */
export function cleanupIntegrationDeletionQuarantine(): IntegrationDeletionCleanupResult {
  const retainedRoot = resolve(morphismHome(), 'retained');
  const tempRoot = resolve(morphismHome(), 'temp');
  const { sqlite } = openDatabase();
  let referenced: Set<string>;
  try {
    referenced = integrationDeletionReferences(sqlite);
  } finally {
    sqlite.close();
  }
  const result: IntegrationDeletionCleanupResult = { removed: 0, restored: 0, pending: 0 };
  for (const tombstone of [
    ...listDeletionTombstones(retainedRoot),
    ...listDeletionTombstones(tempRoot),
  ]) {
    const original = tombstone.replace(deletionTombstonePattern, '');
    try {
      if (referenced.has(original)) {
        try {
          lstatSync(original);
          result.pending += 1;
          continue;
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
        }
        renameSync(tombstone, original);
        result.restored += 1;
      } else {
        unlinkSync(tombstone);
        result.removed += 1;
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') result.pending += 1;
    }
  }
  return result;
}

function finalizeStagedCleanupPaths(stagedPaths: StagedCleanupPath[]): void {
  for (const path of stagedPaths) {
    try {
      unlinkSync(path.staged);
    } catch (error) {
      // A durable tombstone is deliberately left for startup reconciliation.
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') continue;
    }
  }
}

export function deleteDraftIntegration(
  integrationId: string,
  actorId = 'usr_local',
): DeleteDraftIntegrationResult {
  const database = openDatabase();
  const retainedRoot = resolve(morphismHome(), 'retained');
  const tempRoot = resolve(morphismHome(), 'temp');
  const cleanupPaths = new Set<string>();
  const relatedJobIds: string[] = [];
  const stagedPaths: StagedCleanupPath[] = [];
  let transactionActive = false;
  let committed = false;
  const rollback = () => {
    if (!transactionActive) return;
    database.sqlite.exec('ROLLBACK');
    transactionActive = false;
  };
  try {
    database.sqlite.exec('BEGIN IMMEDIATE');
    transactionActive = true;
    const blocked = deletionBlockReason(database.sqlite, integrationId);
    if (blocked) {
      rollback();
      return { deleted: false, reason: blocked };
    }

    const sources = database.sqlite
      .prepare('SELECT id,encrypted_path FROM source_artifacts WHERE adapter_id=?')
      .all(integrationId) as Array<{ id: string; encrypted_path: string | null }>;
    const sourceIds = new Set(sources.map((source) => source.id));
    for (const source of sources) {
      if (!source.encrypted_path) continue;
      const path = resolve(source.encrypted_path);
      if (!isInside(retainedRoot, path)) {
        rollback();
        return { deleted: false, reason: 'cleanup_failed' };
      }
      cleanupPaths.add(path);
    }

    const jobs = database.sqlite.prepare('SELECT id,status,payload FROM jobs').all() as Array<{
      id: string;
      status: string;
      payload: string;
    }>;
    for (const job of jobs) {
      let payload: { sourceId?: unknown; tempPath?: unknown; inputPath?: unknown };
      try {
        payload = JSON.parse(job.payload) as typeof payload;
      } catch {
        continue;
      }
      if (typeof payload.sourceId !== 'string' || !sourceIds.has(payload.sourceId)) continue;
      if (job.status === 'queued' || job.status === 'running') {
        rollback();
        return { deleted: false, reason: 'busy' };
      }
      relatedJobIds.push(job.id);
      for (const candidate of [payload.tempPath, payload.inputPath]) {
        if (typeof candidate !== 'string') continue;
        const path = resolve(candidate);
        if (!isInside(tempRoot, path)) {
          rollback();
          return { deleted: false, reason: 'cleanup_failed' };
        }
        cleanupPaths.add(path);
      }
    }

    try {
      for (const path of cleanupPaths) {
        try {
          if (!lstatSync(path).isFile()) throw new Error('Cleanup path is not a regular file.');
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code === 'ENOENT') continue;
          throw error;
        }
        const staged = `${path}.morphism-delete-${randomUUID().replaceAll('-', '')}`;
        renameSync(path, staged);
        stagedPaths.push({ original: path, staged });
      }
    } catch {
      rollback();
      restoreStagedCleanupPaths(stagedPaths);
      return { deleted: false, reason: 'cleanup_failed' };
    }

    for (const jobId of relatedJobIds)
      database.sqlite.prepare('DELETE FROM jobs WHERE id=?').run(jobId);
    appendAuditWith(
      database.sqlite,
      'integration.deleted',
      'adapter',
      integrationId,
      { cleanupCount: cleanupPaths.size },
      actorId,
    );
    const deleted = database.sqlite
      .prepare(
        `DELETE FROM adapters
         WHERE id=?
           AND NOT EXISTS(SELECT 1 FROM contract_versions WHERE adapter_id=? AND status IN ('published','superseded'))
           AND NOT EXISTS(SELECT 1 FROM executions e JOIN contract_versions cv ON cv.id=e.contract_version_id WHERE cv.adapter_id=?)
           AND NOT EXISTS(SELECT 1 FROM ai_analysis_tasks WHERE adapter_id=? AND status IN ('queued','preparing_context','analyzing','retrying'))`,
      )
      .run(integrationId, integrationId, integrationId, integrationId);
    if (!deleted.changes) {
      const reason = deletionBlockReason(database.sqlite, integrationId) ?? 'busy';
      rollback();
      restoreStagedCleanupPaths(stagedPaths);
      return { deleted: false, reason };
    }
    database.sqlite.exec('COMMIT');
    transactionActive = false;
    committed = true;
  } catch (error) {
    const failures: unknown[] = [error];
    try {
      rollback();
    } catch (rollbackError) {
      failures.push(rollbackError);
      transactionActive = false;
    }
    if (!committed) {
      try {
        restoreStagedCleanupPaths(stagedPaths);
      } catch (restoreError) {
        failures.push(restoreError);
      }
    }
    if (failures.length > 1)
      throw new AggregateError(failures, 'Integration deletion rollback was incomplete.');
    throw error;
  } finally {
    database.sqlite.close();
  }
  finalizeStagedCleanupPaths(stagedPaths);
  return { deleted: true };
}
