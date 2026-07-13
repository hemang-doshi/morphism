import { randomUUID } from 'node:crypto';
import { unlinkSync } from 'node:fs';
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
           AND p.status='active'
           AND COALESCE(im.status,'active')='active'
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
          blockingFailureCount: latestLocal?.status === 'failed' ? 1 : 0,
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
        "SELECT status,completed_at FROM integration_verification_runs WHERE integration_id=? AND contract_version_id=? AND contract_checksum=? AND kind='local' ORDER BY created_at DESC,id DESC LIMIT 1",
      )
      .get(integrationId, current?.id ?? '', current?.checksum ?? '') as
      | { status: string; completed_at: string | null }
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
      blockingFailureCount: latestLocal?.status === 'failed' ? 1 : 0,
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

function isInside(root: string, path: string): boolean {
  const child = relative(root, path);
  return child.length > 0 && !child.startsWith('..') && !isAbsolute(child);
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
  try {
    const adapter = database.sqlite.prepare('SELECT id FROM adapters WHERE id=?').get(
      integrationId,
    );
    if (!adapter) return { deleted: false, reason: 'not_found' };
    const published = database.sqlite
      .prepare(
        "SELECT COUNT(*) count FROM contract_versions WHERE adapter_id=? AND status IN ('published','superseded')",
      )
      .get(integrationId) as { count: number };
    if (Number(published.count) > 0)
      return { deleted: false, reason: 'published_versions' };
    const executions = database.sqlite
      .prepare(
        'SELECT COUNT(*) count FROM executions e JOIN contract_versions cv ON cv.id=e.contract_version_id WHERE cv.adapter_id=?',
      )
      .get(integrationId) as { count: number };
    if (Number(executions.count) > 0) return { deleted: false, reason: 'executions' };
    const activeAI = database.sqlite
      .prepare(
        "SELECT COUNT(*) count FROM ai_analysis_tasks WHERE adapter_id=? AND status IN ('queued','preparing_context','analyzing','retrying')",
      )
      .get(integrationId) as { count: number };
    if (Number(activeAI.count) > 0) return { deleted: false, reason: 'busy' };

    const sources = database.sqlite
      .prepare('SELECT id,encrypted_path FROM source_artifacts WHERE adapter_id=?')
      .all(integrationId) as Array<{ id: string; encrypted_path: string | null }>;
    const sourceIds = new Set(sources.map((source) => source.id));
    for (const source of sources) {
      if (!source.encrypted_path) continue;
      const path = resolve(source.encrypted_path);
      if (!isInside(retainedRoot, path)) return { deleted: false, reason: 'cleanup_failed' };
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
      if (job.status === 'queued' || job.status === 'running')
        return { deleted: false, reason: 'busy' };
      relatedJobIds.push(job.id);
      for (const candidate of [payload.tempPath, payload.inputPath]) {
        if (typeof candidate !== 'string') continue;
        const path = resolve(candidate);
        if (!isInside(tempRoot, path)) return { deleted: false, reason: 'cleanup_failed' };
        cleanupPaths.add(path);
      }
    }

    database.sqlite.exec('BEGIN IMMEDIATE');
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
    database.sqlite.prepare('DELETE FROM adapters WHERE id=?').run(integrationId);
    for (const path of cleanupPaths) {
      try {
        unlinkSync(path);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
          database.sqlite.exec('ROLLBACK');
          return { deleted: false, reason: 'cleanup_failed' };
        }
      }
    }
    database.sqlite.exec('COMMIT');
  } catch (error) {
    try {
      database.sqlite.exec('ROLLBACK');
    } catch {
      // No transaction had started.
    }
    throw error;
  } finally {
    database.sqlite.close();
  }
  return { deleted: true };
}
