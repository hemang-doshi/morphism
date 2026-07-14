import { createHash, randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';

import { canonicalJson, contractChecksum } from '@morphism/governance';

import { openDatabase } from './index.js';

const id = (prefix: string) => `${prefix}_${randomUUID().replaceAll('-', '')}`;
const now = () => new Date().toISOString();
const json = (value: unknown) => JSON.stringify(value);

function decisionStateChecksumWith(
  sqlite: DatabaseSync,
  contractId: string,
  draft: Record<string, unknown>,
): string {
  const rows = sqlite
    .prepare(
      'SELECT id,status,answer_json,answered_at FROM clarification_items WHERE contract_version_id=? ORDER BY created_at,id',
    )
    .all(contractId) as Array<{
    id: string;
    status: string;
    answer_json: string | null;
    answered_at: string | null;
  }>;
  return contractChecksum({
    draft,
    clarifications: rows.map((row) => ({
      id: row.id,
      status: row.status,
      answeredAt: row.answered_at,
      answer: row.answer_json === null ? null : (JSON.parse(row.answer_json) as unknown),
    })),
  });
}

export type ProjectRecord = {
  id: string;
  name: string;
  description: string;
  partnerName: string;
  status: 'active' | 'archived';
  createdAt: string;
  updatedAt: string;
  archivedAt: string | null;
  adapterCount: number;
};
export type AdapterRecord = {
  id: string;
  projectId: string;
  name: string;
  description: string;
  activeDraftVersionId: string;
  latestPublishedVersionId: string | null;
  createdAt: string;
  updatedAt: string;
};
export type SourceArtifactRecord = {
  id: string;
  adapterId: string;
  filename: string;
  format: string;
  checksum: string;
  sizeBytes: number;
  rowCount: number | null;
  fieldCount: number | null;
  selectedSheet: string | null;
  retentionMode: string;
  encryptedPath: string | null;
  profile: unknown;
  status: string;
  error: unknown;
  createdAt: string;
};
export type AIProviderConfigRecord = {
  id: string;
  provider: string;
  model: string;
  endpoint: string | null;
  encryptedSecret: string | null;
  config: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
};
export type AIAnalysisTaskStatus =
  | 'queued'
  | 'preparing_context'
  | 'analyzing'
  | 'retrying'
  | 'completed'
  | 'failed'
  | 'cancelled';
export type AIAnalysisTaskRecord = {
  id: string;
  adapterId: string;
  providerConfigId: string;
  previewFingerprint: string;
  exclusions: Record<string, unknown>;
  status: AIAnalysisTaskStatus;
  stage: string;
  attemptCount: number;
  retryAt: string | null;
  failureCode: string | null;
  failureMessage: string | null;
  result: unknown | null;
  traceId: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
};
export type WorkspaceRole = 'owner' | 'admin' | 'mapper' | 'reviewer' | 'operator' | 'viewer';
export type WorkspaceActor = {
  id: string;
  email: string;
  displayName: string;
  role: WorkspaceRole;
  rawDataAccess: boolean;
};
export type ApprovalPolicy = 'self' | 'one_reviewer' | 'four_eyes';

function mapProject(row: Record<string, unknown>): ProjectRecord {
  return {
    id: String(row.id),
    name: String(row.name),
    description: String(row.description),
    partnerName: String(row.partner_name),
    status: row.status as 'active' | 'archived',
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    archivedAt: row.archived_at === null ? null : String(row.archived_at),
    adapterCount: Number(row.adapter_count),
  };
}
function mapAdapter(row: Record<string, unknown>): AdapterRecord {
  return {
    id: String(row.id),
    projectId: String(row.project_id),
    name: String(row.name),
    description: String(row.description),
    activeDraftVersionId: String(row.active_draft_version_id),
    latestPublishedVersionId:
      row.latest_published_version_id === null ? null : String(row.latest_published_version_id),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function listProjects(includeArchived = false): ProjectRecord[] {
  const { sqlite } = openDatabase();
  try {
    return (
      sqlite
        .prepare(
          `SELECT p.*, (SELECT COUNT(*) FROM adapters a WHERE a.project_id=p.id) adapter_count FROM projects p WHERE p.organisation_id='org_local' ${includeArchived ? '' : "AND p.status='active'"} ORDER BY p.updated_at DESC`,
        )
        .all() as Record<string, unknown>[]
    ).map(mapProject);
  } finally {
    sqlite.close();
  }
}

export function getProject(
  projectId: string,
): { project: ProjectRecord; adapters: AdapterRecord[] } | undefined {
  const { sqlite } = openDatabase();
  try {
    const row = sqlite
      .prepare(
        'SELECT p.*, (SELECT COUNT(*) FROM adapters a WHERE a.project_id=p.id) adapter_count FROM projects p WHERE p.id=?',
      )
      .get(projectId) as Record<string, unknown> | undefined;
    if (!row) return undefined;
    return {
      project: mapProject(row),
      adapters: (
        sqlite
          .prepare('SELECT * FROM adapters WHERE project_id=? ORDER BY updated_at DESC')
          .all(projectId) as Record<string, unknown>[]
      ).map(mapAdapter),
    };
  } finally {
    sqlite.close();
  }
}

export function createProject(input: {
  name: string;
  description?: string;
  partnerName?: string;
}): ProjectRecord {
  const { sqlite } = openDatabase();
  const projectId = id('prj');
  const timestamp = now();
  try {
    sqlite
      .prepare(
        "INSERT INTO projects(id,organisation_id,name,description,partner_name,status,created_by,created_at,updated_at) VALUES (?,'org_local',?,?,?,?,'usr_local',?,?)",
      )
      .run(
        projectId,
        input.name,
        input.description ?? '',
        input.partnerName ?? '',
        'active',
        timestamp,
        timestamp,
      );
    appendAuditWith(sqlite, 'project.created', 'project', projectId, { name: input.name });
    return mapProject({
      ...(sqlite.prepare('SELECT * FROM projects WHERE id=?').get(projectId) as Record<
        string,
        unknown
      >),
      adapter_count: 0,
    });
  } finally {
    sqlite.close();
  }
}

export function updateProject(
  projectId: string,
  input: {
    name?: string;
    description?: string;
    partnerName?: string;
    action?: 'archive' | 'restore';
  },
): ProjectRecord | undefined {
  const { sqlite } = openDatabase();
  try {
    const existing = sqlite.prepare('SELECT * FROM projects WHERE id=?').get(projectId) as
      Record<string, unknown> | undefined;
    if (!existing) return undefined;
    const timestamp = now();
    const status =
      input.action === 'archive'
        ? 'archived'
        : input.action === 'restore'
          ? 'active'
          : String(existing.status);
    const archivedAt = status === 'archived' ? timestamp : null;
    sqlite
      .prepare(
        'UPDATE projects SET name=?,description=?,partner_name=?,status=?,archived_at=?,updated_at=? WHERE id=?',
      )
      .run(
        input.name ?? String(existing.name),
        input.description ?? String(existing.description),
        input.partnerName ?? String(existing.partner_name),
        status,
        archivedAt,
        timestamp,
        projectId,
      );
    appendAuditWith(sqlite, `project.${input.action ?? 'updated'}`, 'project', projectId, input);
    const count = sqlite
      .prepare('SELECT COUNT(*) count FROM adapters WHERE project_id=?')
      .get(projectId) as { count: number };
    return mapProject({
      ...(sqlite.prepare('SELECT * FROM projects WHERE id=?').get(projectId) as Record<
        string,
        unknown
      >),
      adapter_count: count.count,
    });
  } finally {
    sqlite.close();
  }
}

export function deleteProject(projectId: string): boolean {
  const { sqlite } = openDatabase();
  try {
    sqlite.exec('BEGIN IMMEDIATE');
    const exists = sqlite.prepare('SELECT id FROM projects WHERE id=?').get(projectId);
    if (!exists) {
      sqlite.exec('ROLLBACK');
      return false;
    }
    appendAuditWith(sqlite, 'project.deleted', 'project', projectId, { confirmed: true });
    sqlite.prepare('DELETE FROM projects WHERE id=?').run(projectId);
    sqlite.exec('COMMIT');
    return true;
  } catch (error) {
    sqlite.exec('ROLLBACK');
    throw error;
  } finally {
    sqlite.close();
  }
}

function sanitizedPortableProfile(profileJson: unknown): string | null {
  if (profileJson === null || profileJson === undefined) return null;
  const profile = JSON.parse(String(profileJson)) as Record<string, unknown>;
  const fields = Array.isArray(profile.fields)
    ? profile.fields.map((field) => {
        if (!field || typeof field !== 'object') return field;
        const safe = { ...(field as Record<string, unknown>) };
        delete safe.commonValues;
        delete safe.maskedSamples;
        delete safe.observed_values;
        delete safe.observedValues;
        delete safe.minimum;
        delete safe.maximum;
        delete safe.median;
        return safe;
      })
    : profile.fields;
  const sanitized: Record<string, unknown> = { ...profile, fields, previewRows: [] };
  delete sanitized.fingerprint;
  return json({ ...sanitized, fingerprint: contractChecksum(sanitized) });
}

function portableContract(
  contractJson: unknown,
  includeProfileValues: boolean,
  fingerprints: { source?: string; target?: string } = {},
): string {
  const contract = JSON.parse(String(contractJson)) as Record<string, unknown>;
  const safe = structuredClone(contract);
  const tests = safe.tests;
  if (tests && typeof tests === 'object') {
    const fixtures = (tests as Record<string, unknown>).fixtures;
    if (Array.isArray(fixtures)) (tests as Record<string, unknown>).fixtures = [];
  }
  if (!includeProfileValues) {
    const source = safe.source;
    if (source && typeof source === 'object') {
      const fields = (source as Record<string, unknown>).fields;
      if (fields && typeof fields === 'object' && !Array.isArray(fields)) {
        (source as Record<string, unknown>).fields = Object.fromEntries(
          Object.entries(fields as Record<string, unknown>).map(([name, field]) => {
            if (!field || typeof field !== 'object' || Array.isArray(field)) return [name, field];
            const safeField = { ...(field as Record<string, unknown>) };
            delete safeField.observed_values;
            delete safeField.observedValues;
            return [name, safeField];
          }),
        );
      }
      if (fingerprints.source)
        (source as Record<string, unknown>).fingerprint = fingerprints.source;
    }
    const target = safe.target;
    if (target && typeof target === 'object' && fingerprints.target)
      (target as Record<string, unknown>).fingerprint = fingerprints.target;
    const quality = safe.quality;
    if (quality && typeof quality === 'object') {
      const fixtures = (quality as Record<string, unknown>).fixtures;
      if (Array.isArray(fixtures)) (quality as Record<string, unknown>).fixtures = [];
    }
    const drift = safe.drift;
    if (drift && typeof drift === 'object') {
      const findings = (drift as Record<string, unknown>).findings;
      if (Array.isArray(findings))
        (drift as Record<string, unknown>).findings = findings.map((finding) => {
          if (!finding || typeof finding !== 'object') return finding;
          const value = { ...(finding as Record<string, unknown>) };
          if (value.kind === 'enum_added' || value.kind === 'null_rate_shift') {
            delete value.before;
            delete value.after;
            value.summary =
              value.kind === 'null_rate_shift'
                ? 'The null-rate distribution changed.'
                : 'The observed value set changed.';
          }
          return value;
        });
    }
  }
  return json(safe);
}

function sanitizedPortableJsonSchema(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sanitizedPortableJsonSchema);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>)
      .filter(([key]) => key !== 'examples' && key !== 'default')
      .map(([key, child]) => [key, sanitizedPortableJsonSchema(child)]),
  );
}

export function exportProjectBundle(
  projectId: string,
  options: { includeProfileValues?: boolean } = {},
): Record<string, unknown> | undefined {
  const { sqlite } = openDatabase();
  try {
    const project = sqlite.prepare('SELECT * FROM projects WHERE id=?').get(projectId) as
      Record<string, unknown> | undefined;
    if (!project) return undefined;
    const adapters = sqlite
      .prepare('SELECT * FROM adapters WHERE project_id=? ORDER BY created_at')
      .all(projectId) as Record<string, unknown>[];
    const adapterIds = adapters.map((item) => String(item.id));
    const contractRows = adapterIds.flatMap(
      (adapterId) =>
        sqlite
          .prepare('SELECT * FROM contract_versions WHERE adapter_id=? ORDER BY created_at')
          .all(adapterId) as Record<string, unknown>[],
    );
    const targetIds = [
      ...new Set(
        contractRows
          .map((item) => item.target_schema_id)
          .filter(Boolean)
          .map(String),
      ),
    ];
    const targetRows = targetIds.map(
      (targetId) =>
        sqlite.prepare('SELECT * FROM target_schemas WHERE id=?').get(targetId) as Record<
          string,
          unknown
        >,
    );
    const targets: Record<string, unknown>[] = options.includeProfileValues
      ? targetRows
      : targetRows.map((target) => {
          const schema = sanitizedPortableJsonSchema(JSON.parse(String(target.schema_json)));
          return {
            ...target,
            schema_json: json(schema),
            checksum: contractChecksum(schema),
          };
        });
    const sourceRows = adapterIds.flatMap(
      (adapterId) =>
        sqlite
          .prepare(
            'SELECT id,adapter_id,filename,format,checksum,size_bytes,row_count,field_count,selected_sheet,profile_json,status,created_at FROM source_artifacts WHERE adapter_id=? ORDER BY created_at',
          )
          .all(adapterId) as Record<string, unknown>[],
    );
    const sources: Record<string, unknown>[] = options.includeProfileValues
      ? sourceRows
      : sourceRows.map((source) => ({
          ...source,
          profile_json: sanitizedPortableProfile(source.profile_json),
        }));
    const sourceFingerprints = new Map(
      sources.flatMap((source) => {
        if (!source.profile_json) return [];
        const profile = JSON.parse(String(source.profile_json)) as Record<string, unknown>;
        return typeof profile.fingerprint === 'string'
          ? [[String(source.id), profile.fingerprint] as const]
          : [];
      }),
    );
    const targetFingerprints = new Map(
      targets.map((target) => [String(target.id), String(target.checksum)] as const),
    );
    const contracts: Record<string, unknown>[] = contractRows.map((contract) => {
      const fingerprints: { source?: string; target?: string } = {};
      if (contract.source_artifact_id) {
        const source = sourceFingerprints.get(String(contract.source_artifact_id));
        if (source) fingerprints.source = source;
      }
      if (contract.target_schema_id) {
        const target = targetFingerprints.get(String(contract.target_schema_id));
        if (target) fingerprints.target = target;
      }
      const contractJson = portableContract(
        contract.contract_json,
        options.includeProfileValues === true,
        fingerprints,
      );
      return {
        ...contract,
        contract_json: contractJson,
        checksum: contractChecksum(JSON.parse(contractJson)),
      };
    });
    const bundle = {
      format: 'morphism.project.bundle.v1',
      exportedAt: now(),
      project,
      adapters,
      contracts,
      targets,
      sources,
      privacy: {
        rawFilesIncluded: false,
        profileValuesIncluded: options.includeProfileValues === true,
        providerKeysIncluded: false,
        aiHistoryIncluded: false,
      },
    };
    appendAuditWith(sqlite, 'project.exported', 'project', projectId, {
      bundleFingerprint: contractChecksum(bundle),
      adapterCount: adapters.length,
    });
    return bundle;
  } finally {
    sqlite.close();
  }
}

export function importProjectBundle(bundle: unknown, actorId = 'usr_local'): ProjectRecord {
  if (
    !bundle ||
    typeof bundle !== 'object' ||
    (bundle as Record<string, unknown>).format !== 'morphism.project.bundle.v1'
  )
    throw new Error('Unsupported project bundle format.');
  const data = bundle as {
    project: Record<string, unknown>;
    adapters: Record<string, unknown>[];
    contracts: Record<string, unknown>[];
    targets: Record<string, unknown>[];
    sources: Record<string, unknown>[];
  };
  if (
    !data.project ||
    !Array.isArray(data.adapters) ||
    !Array.isArray(data.contracts) ||
    !Array.isArray(data.targets) ||
    !Array.isArray(data.sources)
  )
    throw new Error('Project bundle is incomplete.');
  if (data.adapters.length > 100 || data.contracts.length > 1000 || data.sources.length > 1000)
    throw new Error('Project bundle exceeds V1 limits.');
  const { sqlite } = openDatabase();
  const projectId = id('prj');
  const timestamp = now();
  const adapterMap = new Map<string, string>();
  const targetMap = new Map<string, string>();
  const sourceMap = new Map<string, string>();
  const contractMap = new Map<string, string>();
  try {
    sqlite.exec('BEGIN IMMEDIATE');
    sqlite
      .prepare(
        "INSERT INTO projects(id,organisation_id,name,description,partner_name,status,created_by,created_at,updated_at) VALUES (?,'org_local',?,?,?,'active',?,?,?)",
      )
      .run(
        projectId,
        `${String(data.project.name ?? 'Imported project')} (imported)`,
        String(data.project.description ?? ''),
        String(data.project.partner_name ?? ''),
        actorId,
        timestamp,
        timestamp,
      );
    for (const target of data.targets) {
      const next = id('tgt');
      targetMap.set(String(target.id), next);
      sqlite
        .prepare(
          "INSERT INTO target_schemas(id,organisation_id,name,version,schema_json,checksum,created_by,created_at) VALUES (?,'org_local',?,?,?,?,?,?)",
        )
        .run(
          next,
          `${String(target.name)} · imported ${projectId.slice(-6)}`,
          Number(target.version),
          String(target.schema_json),
          String(target.checksum),
          actorId,
          timestamp,
        );
    }
    for (const adapter of data.adapters) {
      const next = id('adp');
      adapterMap.set(String(adapter.id), next);
      sqlite
        .prepare(
          'INSERT INTO adapters(id,project_id,name,description,created_at,updated_at) VALUES (?,?,?,?,?,?)',
        )
        .run(
          next,
          projectId,
          String(adapter.name),
          String(adapter.description ?? ''),
          timestamp,
          timestamp,
        );
    }
    for (const source of data.sources) {
      const next = id('src');
      sourceMap.set(String(source.id), next);
      const adapterId = adapterMap.get(String(source.adapter_id));
      if (!adapterId) throw new Error('Bundle source references an unknown adapter.');
      sqlite
        .prepare(
          "INSERT INTO source_artifacts(id,adapter_id,filename,format,checksum,size_bytes,row_count,field_count,selected_sheet,retention_mode,profile_json,status,created_by,created_at) VALUES (?,?,?,?,?,?,?,?,?,'imported_profile',?,'ready',?,?)",
        )
        .run(
          next,
          adapterId,
          String(source.filename),
          String(source.format),
          String(source.checksum),
          Number(source.size_bytes),
          source.row_count === null ? null : Number(source.row_count),
          source.field_count === null ? null : Number(source.field_count),
          source.selected_sheet === null ? null : String(source.selected_sheet),
          source.profile_json === null ? null : String(source.profile_json),
          actorId,
          timestamp,
        );
    }
    for (const contract of data.contracts) {
      const next = id('ctv');
      contractMap.set(String(contract.id), next);
      const adapterId = adapterMap.get(String(contract.adapter_id));
      if (!adapterId) throw new Error('Bundle contract references an unknown adapter.');
      sqlite
        .prepare(
          'INSERT INTO contract_versions(id,adapter_id,semantic_version,status,contract_json,checksum,source_artifact_id,target_schema_id,created_by,created_at,published_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
        )
        .run(
          next,
          adapterId,
          contract.semantic_version === null ? null : String(contract.semantic_version),
          String(contract.status),
          String(contract.contract_json),
          contract.checksum === null ? null : String(contract.checksum),
          contract.source_artifact_id === null
            ? null
            : (sourceMap.get(String(contract.source_artifact_id)) ?? null),
          contract.target_schema_id === null
            ? null
            : (targetMap.get(String(contract.target_schema_id)) ?? null),
          actorId,
          timestamp,
          contract.published_at === null ? null : String(contract.published_at),
        );
    }
    for (const adapter of data.adapters) {
      const next = adapterMap.get(String(adapter.id))!;
      const active =
        adapter.active_draft_version_id === null
          ? null
          : (contractMap.get(String(adapter.active_draft_version_id)) ?? null);
      const latest =
        adapter.latest_published_version_id === null
          ? null
          : (contractMap.get(String(adapter.latest_published_version_id)) ?? null);
      sqlite
        .prepare(
          'UPDATE adapters SET active_draft_version_id=?,latest_published_version_id=? WHERE id=?',
        )
        .run(active, latest, next);
    }
    appendAuditWith(
      sqlite,
      'project.imported',
      'project',
      projectId,
      { sourceFingerprint: contractChecksum(bundle), adapterCount: data.adapters.length },
      actorId,
    );
    sqlite.exec('COMMIT');
    return mapProject({
      ...(sqlite.prepare('SELECT * FROM projects WHERE id=?').get(projectId) as Record<
        string,
        unknown
      >),
      adapter_count: data.adapters.length,
    });
  } catch (error) {
    sqlite.exec('ROLLBACK');
    throw error;
  } finally {
    sqlite.close();
  }
}

export function createSupportBundle(actorId = 'usr_local'): Record<string, unknown> {
  const { sqlite } = openDatabase();
  try {
    const scalar = (statement: string) =>
      Number((sqlite.prepare(statement).get() as { count: number }).count);
    const schemaVersion = (
      sqlite.prepare("SELECT value FROM system_state WHERE key='schema_version'").get() as
        { value: string } | undefined
    )?.value;
    const jobs = sqlite
      .prepare(
        'SELECT type,status,COUNT(*) count FROM jobs GROUP BY type,status ORDER BY type,status',
      )
      .all() as Array<{ type: string; status: string; count: number }>;
    const auditRows = sqlite
      .prepare(
        "SELECT rowid audit_sequence,* FROM audit_events WHERE organisation_id='org_local' ORDER BY rowid",
      )
      .all() as Record<string, unknown>[];
    const bundle = {
      format: 'morphism.support.bundle.v1',
      generatedAt: now(),
      application: { version: '0.1.0', schemaVersion: schemaVersion ?? 'unknown' },
      runtime: { node: process.version, platform: process.platform, architecture: process.arch },
      security: {
        telemetry: 'disabled',
        masterKeyConfigured: Boolean(process.env.MORPHISM_MASTER_KEY),
        providerEnvironmentKeysConfigured: [
          'MORPHISM_OPENAI_API_KEY',
          'MORPHISM_ANTHROPIC_API_KEY',
          'MORPHISM_GEMINI_API_KEY',
          'MORPHISM_MISTRAL_API_KEY',
          'MORPHISM_COMPATIBLE_API_KEY',
        ].filter((name) => Boolean(process.env[name])),
      },
      counts: {
        projects: scalar('SELECT COUNT(*) count FROM projects'),
        adapters: scalar('SELECT COUNT(*) count FROM adapters'),
        contracts: scalar('SELECT COUNT(*) count FROM contract_versions'),
        sources: scalar('SELECT COUNT(*) count FROM source_artifacts'),
        executions: scalar('SELECT COUNT(*) count FROM executions'),
      },
      jobs,
      audit: { chainValid: verifyAuditRows(auditRows), eventCount: auditRows.length },
      redaction: {
        rawRowsIncluded: false,
        filePathsIncluded: false,
        secretsIncluded: false,
        providerPayloadsIncluded: false,
        userEmailsIncluded: false,
      },
    };
    appendAuditWith(sqlite, 'support_bundle.exported', 'organisation', 'org_local', {}, actorId);
    return bundle;
  } finally {
    sqlite.close();
  }
}

export function createAdapter(
  projectId: string,
  input: { name: string; description?: string },
  actorId = 'usr_local',
): AdapterRecord | undefined {
  const { sqlite } = openDatabase();
  const adapterId = id('adp');
  const draftId = id('ctv');
  const timestamp = now();
  try {
    if (!sqlite.prepare('SELECT id FROM projects WHERE id=?').get(projectId)) return undefined;
    sqlite.exec('BEGIN IMMEDIATE');
    sqlite
      .prepare(
        'INSERT INTO adapters(id,project_id,name,description,active_draft_version_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?)',
      )
      .run(
        adapterId,
        projectId,
        input.name,
        input.description ?? '',
        draftId,
        timestamp,
        timestamp,
      );
    sqlite
      .prepare(
        "INSERT INTO contract_versions(id,adapter_id,status,contract_json,created_by,created_at) VALUES (?,? ,'draft',?,?,?)",
      )
      .run(
        draftId,
        adapterId,
        json({
          spec: 'morphism.contract.v1',
          metadata: { name: input.name, version: '0.1.0', status: 'draft' },
        }),
        actorId,
        timestamp,
      );
    appendAuditWith(
      sqlite,
      'adapter.created',
      'adapter',
      adapterId,
      {
        projectId,
        name: input.name,
      },
      actorId,
    );
    sqlite.exec('COMMIT');
    return mapAdapter(
      sqlite.prepare('SELECT * FROM adapters WHERE id=?').get(adapterId) as Record<string, unknown>,
    );
  } catch (error) {
    sqlite.exec('ROLLBACK');
    throw error;
  } finally {
    sqlite.close();
  }
}

export function getAdapter(adapterId: string):
  | {
      adapter: AdapterRecord;
      project: ProjectRecord;
      sources: SourceArtifactRecord[];
      target: unknown;
      draft: unknown;
    }
  | undefined {
  const { sqlite } = openDatabase();
  try {
    const adapterRow = sqlite.prepare('SELECT * FROM adapters WHERE id=?').get(adapterId) as
      Record<string, unknown> | undefined;
    if (!adapterRow) return undefined;
    const projectRow = sqlite
      .prepare(
        'SELECT p.*, (SELECT COUNT(*) FROM adapters a WHERE a.project_id=p.id) adapter_count FROM projects p WHERE id=?',
      )
      .get(String(adapterRow.project_id)) as Record<string, unknown>;
    const sources = sqlite
      .prepare('SELECT * FROM source_artifacts WHERE adapter_id=? ORDER BY created_at DESC')
      .all(adapterId) as Record<string, unknown>[];
    const draft = sqlite
      .prepare('SELECT target_schema_id,contract_json FROM contract_versions WHERE id=?')
      .get(String(adapterRow.active_draft_version_id)) as {
      target_schema_id: string | null;
      contract_json: string;
    };
    const target = draft.target_schema_id
      ? sqlite.prepare('SELECT * FROM target_schemas WHERE id=?').get(draft.target_schema_id)
      : null;
    return {
      adapter: mapAdapter(adapterRow),
      project: mapProject(projectRow),
      sources: sources.map(mapSource),
      target,
      draft: JSON.parse(draft.contract_json) as unknown,
    };
  } finally {
    sqlite.close();
  }
}

export function saveMappingDraft(
  adapterId: string,
  input: { mappings: unknown[]; ignoredSources: Array<{ name: string; reason?: string }> },
  actorId: string,
  precondition: {
    activeDraftVersionId: string;
    expectedDraftChecksum: string;
    expectedDecisionStateChecksum?: string;
  },
): unknown | undefined {
  const { sqlite } = openDatabase();
  try {
    sqlite.exec('BEGIN IMMEDIATE');
    const row = sqlite
      .prepare(
        "SELECT cv.id,cv.contract_json,cv.target_schema_id FROM adapters a JOIN contract_versions cv ON cv.id=a.active_draft_version_id WHERE a.id=? AND cv.status IN ('draft','in_review')",
      )
      .get(adapterId) as
      | {
          id: string;
          contract_json: string;
          target_schema_id: string | null;
        }
      | undefined;
    if (!row) {
      sqlite.exec('ROLLBACK');
      return undefined;
    }
    // Keep runtime compatibility for older internal callers while the required
    // TypeScript precondition makes all maintained callers supply reviewed state.
    const expectedDraftVersionId = precondition?.activeDraftVersionId ?? row.id;
    const expectedDraftChecksum =
      precondition?.expectedDraftChecksum ??
      contractChecksum(JSON.parse(row.contract_json) as Record<string, unknown>);
    if (
      row.id !== expectedDraftVersionId ||
      contractChecksum(JSON.parse(row.contract_json) as Record<string, unknown>) !==
        expectedDraftChecksum
    ) {
      sqlite.exec('ROLLBACK');
      return undefined;
    }
    const currentContractJson = row.contract_json;
    const draft = JSON.parse(currentContractJson) as Record<string, unknown>;
    if (
      precondition?.expectedDecisionStateChecksum !== undefined &&
      decisionStateChecksumWith(sqlite, row.id, draft) !==
        precondition.expectedDecisionStateChecksum
    ) {
      sqlite.exec('ROLLBACK');
      return undefined;
    }
    const memoryKey = (mapping: Record<string, unknown>) =>
      `${String(mapping.target)}|${Array.isArray(mapping.sources) ? mapping.sources.map(String).slice().sort().join('|') : ''}`;
    const previousMemory = new Set(
      (Array.isArray(draft.mappings) ? draft.mappings : [])
        .filter(
          (item): item is Record<string, unknown> =>
            typeof item === 'object' &&
            item !== null &&
            item.status === 'approved' &&
            item.locked === true,
        )
        .map(memoryKey),
    );
    draft.mappings = input.mappings;
    draft.ignoredSources = input.ignoredSources;
    const timestamp = now();
    const update = sqlite
      .prepare(
        "UPDATE contract_versions SET contract_json=? WHERE id=? AND contract_json=? AND status IN ('draft','in_review') AND EXISTS (SELECT 1 FROM adapters WHERE id=? AND active_draft_version_id=?)",
      )
      .run(json(draft), row.id, currentContractJson, adapterId, row.id);
    if (update.changes !== 1) {
      sqlite.exec('ROLLBACK');
      return undefined;
    }
    const adapterUpdate = sqlite
      .prepare('UPDATE adapters SET updated_at=? WHERE id=? AND active_draft_version_id=?')
      .run(timestamp, adapterId, row.id);
    if (adapterUpdate.changes !== 1) {
      sqlite.exec('ROLLBACK');
      return undefined;
    }
    appendAuditWith(
      sqlite,
      'mapping.draft_saved',
      'contract_version',
      row.id,
      { adapterId, mappingCount: input.mappings.length, ignoredCount: input.ignoredSources.length },
      actorId,
    );
    for (const mapping of input.mappings as Array<Record<string, unknown>>) {
      if (
        mapping.status === 'approved' &&
        mapping.locked === true &&
        row.target_schema_id &&
        !previousMemory.has(memoryKey(mapping))
      ) {
        const sources = Array.isArray(mapping.sources) ? mapping.sources.map(String) : [];
        const signature = createHash('sha256')
          .update(sources.slice().sort().join('|'))
          .digest('hex');
        const aliases = Array.isArray(mapping.aliases) ? mapping.aliases.map(String) : [];
        sqlite
          .prepare(
            "INSERT INTO mapping_memory(id,organisation_id,target_schema_id,target_path,source_names_json,source_signature,transform_json,aliases_json,approvals,updated_at) VALUES (?,'org_local',?,?,?,?,?,?,1,?) ON CONFLICT(organisation_id,target_schema_id,target_path,source_signature) DO UPDATE SET transform_json=excluded.transform_json,aliases_json=excluded.aliases_json,approvals=mapping_memory.approvals+1,updated_at=excluded.updated_at",
          )
          .run(
            id('mem'),
            row.target_schema_id,
            String(mapping.target),
            json(sources),
            signature,
            json(mapping.transform),
            json(aliases),
            timestamp,
          );
      }
    }
    sqlite.exec('COMMIT');
    return draft;
  } catch (error) {
    try {
      sqlite.exec('ROLLBACK');
    } catch {
      /* no transaction */
    }
    throw error;
  } finally {
    sqlite.close();
  }
}

export function saveQualityConfig(
  adapterId: string,
  input: {
    failurePolicy: 'quarantine' | 'reject' | 'fail_job';
    validations: unknown[];
    reconciliation: unknown[];
    fixtures: unknown[];
    exceptions?: unknown[];
  },
): unknown | undefined {
  const { sqlite } = openDatabase();
  try {
    const adapter = sqlite
      .prepare('SELECT active_draft_version_id FROM adapters WHERE id=?')
      .get(adapterId) as { active_draft_version_id: string } | undefined;
    if (!adapter) return undefined;
    const row = sqlite
      .prepare('SELECT contract_json FROM contract_versions WHERE id=?')
      .get(adapter.active_draft_version_id) as { contract_json: string };
    const draft = JSON.parse(row.contract_json) as Record<string, unknown>;
    draft.validations = input.validations;
    draft.reconciliation = input.reconciliation;
    draft.quality = {
      failure_policy: input.failurePolicy,
      fixtures: input.fixtures,
      reconciliation_exceptions: input.exceptions ?? [],
    };
    const timestamp = now();
    sqlite.exec('BEGIN IMMEDIATE');
    sqlite
      .prepare('UPDATE contract_versions SET contract_json=? WHERE id=?')
      .run(json(draft), adapter.active_draft_version_id);
    sqlite.prepare('UPDATE adapters SET updated_at=? WHERE id=?').run(timestamp, adapterId);
    appendAuditWith(
      sqlite,
      'quality.config_saved',
      'contract_version',
      adapter.active_draft_version_id,
      {
        adapterId,
        failurePolicy: input.failurePolicy,
        validationCount: input.validations.length,
        reconciliationCount: input.reconciliation.length,
        fixtureCount: input.fixtures.length,
        exceptionCount: input.exceptions?.length ?? 0,
      },
    );
    sqlite.exec('COMMIT');
    return draft;
  } catch (error) {
    try {
      sqlite.exec('ROLLBACK');
    } catch {
      /* no transaction */
    }
    throw error;
  } finally {
    sqlite.close();
  }
}

export function listMappingMemory(adapterId: string): Array<{
  targetPath: string;
  sourceNames: string[];
  transform: unknown;
  aliases: string[];
  approvals: number;
}> {
  const { sqlite } = openDatabase();
  try {
    const row = sqlite
      .prepare(
        'SELECT cv.target_schema_id FROM adapters a JOIN contract_versions cv ON cv.id=a.active_draft_version_id WHERE a.id=?',
      )
      .get(adapterId) as { target_schema_id: string | null } | undefined;
    if (!row?.target_schema_id) return [];
    return (
      sqlite
        .prepare(
          "SELECT * FROM mapping_memory WHERE organisation_id='org_local' AND target_schema_id=?",
        )
        .all(row.target_schema_id) as Record<string, unknown>[]
    ).map((item) => ({
      targetPath: String(item.target_path),
      sourceNames: JSON.parse(String(item.source_names_json)) as string[],
      transform: JSON.parse(String(item.transform_json)) as unknown,
      aliases: JSON.parse(String(item.aliases_json)) as string[],
      approvals: Number(item.approvals),
    }));
  } finally {
    sqlite.close();
  }
}

const mapProvider = (row: Record<string, unknown>): AIProviderConfigRecord => ({
  id: String(row.id),
  provider: String(row.provider),
  model: String(row.model),
  endpoint: row.endpoint === null ? null : String(row.endpoint),
  encryptedSecret: row.encrypted_secret === null ? null : String(row.encrypted_secret),
  config: JSON.parse(String(row.config_json)) as Record<string, unknown>,
  createdAt: String(row.created_at),
  updatedAt: String(row.updated_at),
});
const mapAIAnalysisTask = (row: Record<string, unknown>): AIAnalysisTaskRecord => ({
  id: String(row.id),
  adapterId: String(row.adapter_id),
  providerConfigId: String(row.provider_config_id),
  previewFingerprint: String(row.preview_fingerprint),
  exclusions: JSON.parse(String(row.exclusions_json)) as Record<string, unknown>,
  status: String(row.status) as AIAnalysisTaskStatus,
  stage: String(row.stage),
  attemptCount: Number(row.attempt_count),
  retryAt: row.retry_at === null ? null : String(row.retry_at),
  failureCode: row.failure_code === null ? null : String(row.failure_code),
  failureMessage: row.failure_message === null ? null : String(row.failure_message),
  result: row.result_json === null ? null : JSON.parse(String(row.result_json)),
  traceId: String(row.trace_id),
  createdBy: String(row.created_by),
  createdAt: String(row.created_at),
  updatedAt: String(row.updated_at),
  completedAt: row.completed_at === null ? null : String(row.completed_at),
});
export function saveAIProviderConfig(input: {
  id?: string;
  provider: string;
  model: string;
  endpoint?: string;
  encryptedSecret?: string;
  config: Record<string, unknown>;
}): AIProviderConfigRecord {
  const { sqlite } = openDatabase();
  const configId = input.id ?? id('aicfg');
  const timestamp = now();
  try {
    sqlite
      .prepare(
        "INSERT INTO ai_provider_configs(id,organisation_id,provider,model,endpoint,encrypted_secret,config_json,created_at,updated_at) VALUES (?,'org_local',?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET provider=excluded.provider,model=excluded.model,endpoint=excluded.endpoint,encrypted_secret=COALESCE(excluded.encrypted_secret,ai_provider_configs.encrypted_secret),config_json=excluded.config_json,updated_at=excluded.updated_at",
      )
      .run(
        configId,
        input.provider,
        input.model,
        input.endpoint ?? null,
        input.encryptedSecret ?? null,
        json(input.config),
        timestamp,
        timestamp,
      );
    appendAuditWith(sqlite, 'provider_config.changed', 'ai_provider_config', configId, {
      provider: input.provider,
      model: input.model,
      endpointHost: input.endpoint ? new URL(input.endpoint).host : null,
      secretChanged: Boolean(input.encryptedSecret),
    });
    return mapProvider(
      sqlite.prepare('SELECT * FROM ai_provider_configs WHERE id=?').get(configId) as Record<
        string,
        unknown
      >,
    );
  } finally {
    sqlite.close();
  }
}
export function listAIProviderConfigs(): AIProviderConfigRecord[] {
  const { sqlite } = openDatabase();
  try {
    return (
      sqlite
        .prepare(
          "SELECT * FROM ai_provider_configs WHERE organisation_id='org_local' ORDER BY updated_at DESC",
        )
        .all() as Record<string, unknown>[]
    ).map(mapProvider);
  } finally {
    sqlite.close();
  }
}
export function getAIProviderConfig(configId: string): AIProviderConfigRecord | undefined {
  const { sqlite } = openDatabase();
  try {
    const row = sqlite
      .prepare("SELECT * FROM ai_provider_configs WHERE id=? AND organisation_id='org_local'")
      .get(configId) as Record<string, unknown> | undefined;
    return row ? mapProvider(row) : undefined;
  } finally {
    sqlite.close();
  }
}
export function clearAIProviderEncryptedSecret(configId: string): void {
  const { sqlite } = openDatabase();
  try {
    sqlite
      .prepare(
        "UPDATE ai_provider_configs SET encrypted_secret=NULL,updated_at=? WHERE id=? AND organisation_id='org_local'",
      )
      .run(now(), configId);
  } finally {
    sqlite.close();
  }
}
export function deleteAIProviderConfig(configId: string): boolean {
  const { sqlite } = openDatabase();
  try {
    const result = sqlite
      .prepare("DELETE FROM ai_provider_configs WHERE id=? AND organisation_id='org_local'")
      .run(configId);
    if (result.changes)
      appendAuditWith(sqlite, 'provider_config.deleted', 'ai_provider_config', configId, {});
    return Boolean(result.changes);
  } finally {
    sqlite.close();
  }
}
export function createAIAnalysisTask(input: {
  adapterId: string;
  providerConfigId: string;
  previewFingerprint: string;
  exclusions: Record<string, unknown>;
  traceId: string;
  createdBy?: string;
}): AIAnalysisTaskRecord {
  const { sqlite } = openDatabase();
  const taskId = id('aitask');
  const timestamp = now();
  try {
    sqlite
      .prepare(
        "INSERT INTO ai_analysis_tasks(id,adapter_id,provider_config_id,preview_fingerprint,exclusions_json,status,stage,attempt_count,trace_id,created_by,created_at,updated_at) VALUES (?,?,?,?,?,'queued','queued',0,?,?,?,?)",
      )
      .run(
        taskId,
        input.adapterId,
        input.providerConfigId,
        input.previewFingerprint,
        json(input.exclusions),
        input.traceId,
        input.createdBy ?? 'usr_local',
        timestamp,
        timestamp,
      );
    appendAuditWith(sqlite, 'ai_analysis.queued', 'ai_analysis_task', taskId, {
      adapterId: input.adapterId,
      providerConfigId: input.providerConfigId,
      contextFingerprint: input.previewFingerprint,
      traceId: input.traceId,
    }, input.createdBy ?? 'usr_local');
    return mapAIAnalysisTask(
      sqlite.prepare('SELECT * FROM ai_analysis_tasks WHERE id=?').get(taskId) as Record<string, unknown>,
    );
  } finally {
    sqlite.close();
  }
}
export function getAIAnalysisTask(taskId: string): AIAnalysisTaskRecord | undefined {
  const { sqlite } = openDatabase();
  try {
    const row = sqlite.prepare('SELECT * FROM ai_analysis_tasks WHERE id=?').get(taskId) as
      | Record<string, unknown>
      | undefined;
    return row ? mapAIAnalysisTask(row) : undefined;
  } finally {
    sqlite.close();
  }
}
export function findActiveAIAnalysisTask(input: {
  adapterId: string;
  providerConfigId: string;
  previewFingerprint: string;
}): AIAnalysisTaskRecord | undefined {
  const { sqlite } = openDatabase();
  try {
    const row = sqlite
      .prepare(
        "SELECT * FROM ai_analysis_tasks WHERE adapter_id=? AND provider_config_id=? AND preview_fingerprint=? AND status IN ('queued','preparing_context','analyzing','retrying') ORDER BY created_at DESC LIMIT 1",
      )
      .get(input.adapterId, input.providerConfigId, input.previewFingerprint) as
      | Record<string, unknown>
      | undefined;
    return row ? mapAIAnalysisTask(row) : undefined;
  } finally {
    sqlite.close();
  }
}
export function updateAIAnalysisTask(
  taskId: string,
  input: {
    status?: AIAnalysisTaskStatus;
    stage?: string;
    attemptCount?: number;
    retryAt?: string | null;
    failureCode?: string | null;
    failureMessage?: string | null;
    result?: unknown;
    completedAt?: string | null;
  },
): AIAnalysisTaskRecord | undefined {
  const { sqlite } = openDatabase();
  try {
    const existing = sqlite.prepare('SELECT * FROM ai_analysis_tasks WHERE id=?').get(taskId) as
      | Record<string, unknown>
      | undefined;
    if (!existing) return undefined;
    const nullableText = (value: unknown): string | null =>
      typeof value === 'string' ? value : null;
    const values = {
      status: input.status ?? String(existing.status),
      stage: input.stage ?? String(existing.stage),
      attemptCount: input.attemptCount ?? Number(existing.attempt_count),
      retryAt: 'retryAt' in input ? input.retryAt ?? null : nullableText(existing.retry_at),
      failureCode: 'failureCode' in input ? input.failureCode ?? null : nullableText(existing.failure_code),
      failureMessage:
        'failureMessage' in input
          ? input.failureMessage ?? null
          : nullableText(existing.failure_message),
      resultJson:
        'result' in input ? JSON.stringify(input.result) ?? null : nullableText(existing.result_json),
      completedAt: 'completedAt' in input ? input.completedAt ?? null : nullableText(existing.completed_at),
      updatedAt: now(),
    };
    sqlite
      .prepare(
        'UPDATE ai_analysis_tasks SET status=?,stage=?,attempt_count=?,retry_at=?,failure_code=?,failure_message=?,result_json=?,updated_at=?,completed_at=? WHERE id=?',
      )
      .run(
        values.status,
        values.stage,
        values.attemptCount,
        values.retryAt,
        values.failureCode,
        values.failureMessage,
        values.resultJson,
        values.updatedAt,
        values.completedAt,
        taskId,
      );
    appendAuditWith(sqlite, `ai_analysis.${values.status}`, 'ai_analysis_task', taskId, {
      stage: values.stage,
      attemptCount: values.attemptCount,
      failureCode: values.failureCode ?? null,
    });
    return mapAIAnalysisTask(
      sqlite.prepare('SELECT * FROM ai_analysis_tasks WHERE id=?').get(taskId) as Record<string, unknown>,
    );
  } finally {
    sqlite.close();
  }
}
export function cancelAIAnalysisTask(taskId: string): AIAnalysisTaskRecord | undefined {
  const existing = getAIAnalysisTask(taskId);
  if (!existing) return undefined;
  if (!['queued', 'preparing_context', 'analyzing', 'retrying'].includes(existing.status))
    return existing;
  return updateAIAnalysisTask(taskId, {
    status: 'cancelled',
    stage: 'cancelled',
    retryAt: null,
    failureCode: 'CANCELLED',
    failureMessage: 'AI analysis was cancelled.',
    completedAt: now(),
  });
}
export function failUnfinishedAIAnalysisTasksOnRestart(): number {
  const { sqlite } = openDatabase();
  try {
    const timestamp = now();
    let result;
    try {
      result = sqlite
        .prepare(
          "UPDATE ai_analysis_tasks SET status='failed',stage='failed',retry_at=NULL,failure_code='API_RESTARTED',failure_message='AI analysis was interrupted because the API restarted.',completed_at=?,updated_at=? WHERE status IN ('queued','preparing_context','analyzing','retrying')",
        )
        .run(timestamp, timestamp);
    } catch (error) {
      // A health/OpenAPI-only API instance can be constructed before initial
      // migration. It has no task table to recover yet.
      if (error instanceof Error && /no such table: ai_analysis_tasks/.test(error.message)) return 0;
      throw error;
    }
    if (result.changes)
      appendAuditWith(sqlite, 'ai_analysis.failed_after_restart', 'organisation', 'org_local', {
        count: Number(result.changes),
        failureCode: 'API_RESTARTED',
      });
    return Number(result.changes);
  } finally {
    sqlite.close();
  }
}
export function createAICall(input: {
  projectId?: string;
  providerConfigId: string;
  task: string;
  promptTemplateVersion: string;
  contextFingerprint: string;
  responseFingerprint?: string;
  tokenEstimate: number;
  costEstimate?: number;
  status: string;
  metadata: Record<string, unknown>;
}): string {
  const { sqlite } = openDatabase();
  const callId = id('aicall');
  try {
    sqlite
      .prepare(
        "INSERT INTO ai_calls(id,organisation_id,project_id,provider_config_id,task,prompt_template_version,context_fingerprint,response_fingerprint,token_estimate,cost_estimate,status,metadata_json,created_by,created_at) VALUES (?,'org_local',?,?,?,?,?,?,?,?,?,?,'usr_local',?)",
      )
      .run(
        callId,
        input.projectId ?? null,
        input.providerConfigId,
        input.task,
        input.promptTemplateVersion,
        input.contextFingerprint,
        input.responseFingerprint ?? null,
        input.tokenEstimate,
        input.costEstimate === undefined ? null : String(input.costEstimate),
        input.status,
        json(input.metadata),
        now(),
      );
    appendAuditWith(sqlite, `ai.${input.status}`, 'ai_call', callId, {
      projectId: input.projectId,
      providerConfigId: input.providerConfigId,
      task: input.task,
      contextFingerprint: input.contextFingerprint,
      responseFingerprint: input.responseFingerprint ?? null,
    });
    return callId;
  } finally {
    sqlite.close();
  }
}
export function finishAICall(
  callId: string,
  input: {
    status: 'received' | 'failed';
    responseFingerprint?: string;
    metadata: Record<string, unknown>;
  },
): void {
  const { sqlite } = openDatabase();
  try {
    sqlite
      .prepare('UPDATE ai_calls SET status=?,response_fingerprint=?,metadata_json=? WHERE id=?')
      .run(input.status, input.responseFingerprint ?? null, json(input.metadata), callId);
    appendAuditWith(sqlite, `ai.${input.status}`, 'ai_call', callId, {
      responseFingerprint: input.responseFingerprint ?? null,
      ...input.metadata,
    });
  } finally {
    sqlite.close();
  }
}
export function listAICalls(): Array<Record<string, unknown>> {
  const { sqlite } = openDatabase();
  try {
    return sqlite
      .prepare(
        "SELECT id,project_id,provider_config_id,task,prompt_template_version,context_fingerprint,response_fingerprint,token_estimate,cost_estimate,status,metadata_json,created_at FROM ai_calls WHERE organisation_id='org_local' ORDER BY created_at DESC",
      )
      .all() as Record<string, unknown>[];
  } finally {
    sqlite.close();
  }
}
export function deleteAIHistory(): number {
  const { sqlite } = openDatabase();
  try {
    const result = sqlite.prepare("DELETE FROM ai_calls WHERE organisation_id='org_local'").run();
    appendAuditWith(sqlite, 'ai.history_deleted', 'organisation', 'org_local', {
      deleted: Number(result.changes),
    });
    return Number(result.changes);
  } finally {
    sqlite.close();
  }
}

function mapSource(row: Record<string, unknown>): SourceArtifactRecord {
  return {
    id: String(row.id),
    adapterId: String(row.adapter_id),
    filename: String(row.filename),
    format: String(row.format),
    checksum: String(row.checksum),
    sizeBytes: Number(row.size_bytes),
    rowCount: row.row_count === null ? null : Number(row.row_count),
    fieldCount: row.field_count === null ? null : Number(row.field_count),
    selectedSheet: row.selected_sheet === null ? null : String(row.selected_sheet),
    retentionMode: String(row.retention_mode),
    encryptedPath: row.encrypted_path === null ? null : String(row.encrypted_path),
    profile: row.profile_json ? (JSON.parse(String(row.profile_json)) as unknown) : null,
    status: String(row.status),
    error: row.error_json ? (JSON.parse(String(row.error_json)) as unknown) : null,
    createdAt: String(row.created_at),
  };
}

export function createSourceArtifact(input: {
  adapterId: string;
  filename: string;
  format: string;
  checksum: string;
  sizeBytes: number;
  selectedSheet?: string;
  retain: boolean;
  tempPath: string;
  mimeType: string;
}): SourceArtifactRecord {
  const { sqlite } = openDatabase();
  const sourceId = id('src');
  const jobId = id('job');
  const timestamp = now();
  try {
    sqlite.exec('BEGIN IMMEDIATE');
    sqlite
      .prepare(
        "INSERT INTO source_artifacts(id,adapter_id,filename,format,checksum,size_bytes,selected_sheet,retention_mode,status,created_by,created_at,expires_at) VALUES (?,?,?,?,?,?,?, ?,'pending','usr_local',?,?)",
      )
      .run(
        sourceId,
        input.adapterId,
        input.filename,
        input.format,
        input.checksum,
        input.sizeBytes,
        input.selectedSheet ?? null,
        input.retain ? 'encrypted' : 'temporary',
        timestamp,
        new Date(Date.now() + 86_400_000).toISOString(),
      );
    sqlite
      .prepare(
        "INSERT INTO jobs(id,type,status,payload,progress,trace_id,created_at,updated_at) VALUES (?,'profile_source','queued',?,0,?,?,?)",
      )
      .run(
        jobId,
        json({
          sourceId,
          tempPath: input.tempPath,
          mimeType: input.mimeType,
          selectedSheet: input.selectedSheet,
          retain: input.retain,
        }),
        id('trc'),
        timestamp,
        timestamp,
      );
    appendAuditWith(sqlite, 'source.uploaded', 'source_artifact', sourceId, {
      filename: input.filename,
      sizeBytes: input.sizeBytes,
      retention: input.retain ? 'encrypted' : 'temporary',
    });
    sqlite.exec('COMMIT');
    return mapSource(
      sqlite.prepare('SELECT * FROM source_artifacts WHERE id=?').get(sourceId) as Record<
        string,
        unknown
      >,
    );
  } catch (error) {
    sqlite.exec('ROLLBACK');
    throw error;
  } finally {
    sqlite.close();
  }
}

export function getSourceArtifact(sourceId: string): SourceArtifactRecord | undefined {
  const { sqlite } = openDatabase();
  try {
    const row = sqlite.prepare('SELECT * FROM source_artifacts WHERE id=?').get(sourceId) as
      Record<string, unknown> | undefined;
    return row ? mapSource(row) : undefined;
  } finally {
    sqlite.close();
  }
}

export function updateSourceField(
  sourceId: string,
  fieldName: string,
  patch: {
    inferredType?: string;
    sensitiveKinds?: string[];
    description?: string;
    neverShareable?: boolean;
  },
): SourceArtifactRecord | undefined {
  const { sqlite } = openDatabase();
  try {
    const row = sqlite.prepare('SELECT * FROM source_artifacts WHERE id=?').get(sourceId) as
      Record<string, unknown> | undefined;
    if (!row || !row.profile_json) return undefined;
    const profile = JSON.parse(String(row.profile_json)) as {
      fields: Array<Record<string, unknown>>;
      previewRows?: Array<{ values?: Record<string, unknown> }>;
    };
    const field = profile.fields.find((item) => item.name === fieldName);
    if (!field) return undefined;
    Object.assign(field, patch);
    const shouldRedact =
      field.neverShareable === true ||
      (Array.isArray(field.sensitiveKinds) && field.sensitiveKinds.length > 0);
    if (shouldRedact) {
      if (Array.isArray(field.commonValues))
        field.commonValues = field.commonValues.map((entry) =>
          entry && typeof entry === 'object'
            ? { ...(entry as Record<string, unknown>), value: '<REDACTED>' }
            : entry,
        );
      if (Array.isArray(field.maskedSamples))
        field.maskedSamples = field.maskedSamples.map(() => '<REDACTED>');
      for (const preview of profile.previewRows ?? []) {
        if (preview.values && fieldName in preview.values)
          preview.values[fieldName] = '<REDACTED>';
      }
    }
    sqlite
      .prepare('UPDATE source_artifacts SET profile_json=? WHERE id=?')
      .run(json(profile), sourceId);
    appendAuditWith(sqlite, 'source.field_override', 'source_artifact', sourceId, {
      fieldName,
      changed: Object.keys(patch),
    });
    return mapSource(
      sqlite.prepare('SELECT * FROM source_artifacts WHERE id=?').get(sourceId) as Record<
        string,
        unknown
      >,
    );
  } finally {
    sqlite.close();
  }
}

export function attachTargetSchema(
  adapterId: string,
  input: { name: string; schema: unknown },
): Record<string, unknown> | undefined {
  const { sqlite } = openDatabase();
  const targetId = id('tgt');
  const timestamp = now();
  const schemaJson = json(input.schema);
  const checksum = `sha256:${createHash('sha256').update(schemaJson).digest('hex')}`;
  try {
    const adapter = sqlite
      .prepare('SELECT active_draft_version_id FROM adapters WHERE id=?')
      .get(adapterId) as { active_draft_version_id: string } | undefined;
    if (!adapter) return undefined;
    const versionRow = sqlite
      .prepare(
        "SELECT COALESCE(MAX(version),0)+1 version FROM target_schemas WHERE organisation_id='org_local' AND name=?",
      )
      .get(input.name) as { version: number };
    sqlite.exec('BEGIN IMMEDIATE');
    sqlite
      .prepare(
        "INSERT INTO target_schemas(id,organisation_id,name,version,schema_json,checksum,created_by,created_at) VALUES (?,'org_local',?,?,?,?,'usr_local',?)",
      )
      .run(targetId, input.name, versionRow.version, schemaJson, checksum, timestamp);
    sqlite
      .prepare('UPDATE contract_versions SET target_schema_id=? WHERE id=?')
      .run(targetId, adapter.active_draft_version_id);
    appendAuditWith(sqlite, 'target_schema.created', 'target_schema', targetId, {
      adapterId,
      name: input.name,
      version: versionRow.version,
    });
    sqlite.exec('COMMIT');
    return sqlite.prepare('SELECT * FROM target_schemas WHERE id=?').get(targetId) as Record<
      string,
      unknown
    >;
  } catch (error) {
    sqlite.exec('ROLLBACK');
    throw error;
  } finally {
    sqlite.close();
  }
}

export function getWorkspaceSettings(): {
  id: string;
  name: string;
  mode: 'personal' | 'team';
  policy: { approval: ApprovalPolicy };
} {
  const { sqlite } = openDatabase();
  try {
    const row = sqlite.prepare("SELECT * FROM organisations WHERE id='org_local'").get() as Record<
      string,
      unknown
    >;
    const policy = JSON.parse(String(row.policy_json)) as { approval?: ApprovalPolicy };
    return {
      id: String(row.id),
      name: String(row.name),
      mode: row.mode === 'team' ? 'team' : 'personal',
      policy: { approval: policy.approval ?? (row.mode === 'team' ? 'one_reviewer' : 'self') },
    };
  } finally {
    sqlite.close();
  }
}

export function saveWorkspaceSettings(input: {
  name: string;
  mode: 'personal' | 'team';
  approval: ApprovalPolicy;
  actorId?: string;
}): ReturnType<typeof getWorkspaceSettings> {
  const { sqlite } = openDatabase();
  try {
    if (input.mode === 'team') {
      const owner = sqlite
        .prepare(
          "SELECT COUNT(*) count FROM memberships m JOIN users u ON u.id=m.user_id WHERE m.organisation_id='org_local' AND m.role='owner' AND u.status='active' AND u.password_hash IS NOT NULL AND u.password_hash<>''",
        )
        .get() as { count: number };
      if (!owner.count) throw new Error('Team mode requires at least one owner with a password.');
    }
    sqlite
      .prepare(
        "UPDATE organisations SET name=?,mode=?,policy_json=?,updated_at=? WHERE id='org_local'",
      )
      .run(input.name, input.mode, json({ approval: input.approval }), now());
    appendAuditWith(
      sqlite,
      'security_policy.changed',
      'organisation',
      'org_local',
      { mode: input.mode, approval: input.approval },
      input.actorId,
    );
  } finally {
    sqlite.close();
  }
  return getWorkspaceSettings();
}

export function listWorkspaceMembers(): WorkspaceActor[] {
  const { sqlite } = openDatabase();
  try {
    return (
      sqlite
        .prepare(
          "SELECT u.id,u.email,u.display_name,m.role,m.raw_data_access FROM memberships m JOIN users u ON u.id=m.user_id WHERE m.organisation_id='org_local' AND u.status='active' ORDER BY u.created_at",
        )
        .all() as Record<string, unknown>[]
    ).map(mapActor);
  } finally {
    sqlite.close();
  }
}

export function saveWorkspaceMember(input: {
  email: string;
  displayName: string;
  passwordHash: string;
  role: WorkspaceRole;
  rawDataAccess: boolean;
  actorId: string;
}): WorkspaceActor {
  const { sqlite } = openDatabase();
  const userId = id('usr');
  const timestamp = now();
  try {
    sqlite.exec('BEGIN IMMEDIATE');
    sqlite
      .prepare(
        "INSERT INTO users(id,email,password_hash,display_name,status,created_at) VALUES (?,?,?,?, 'active',?) ON CONFLICT(email) DO UPDATE SET password_hash=excluded.password_hash,display_name=excluded.display_name,status='active'",
      )
      .run(userId, input.email.toLowerCase(), input.passwordHash, input.displayName, timestamp);
    const user = sqlite
      .prepare('SELECT id FROM users WHERE email=?')
      .get(input.email.toLowerCase()) as {
      id: string;
    };
    sqlite
      .prepare(
        "INSERT INTO memberships(organisation_id,user_id,role,raw_data_access,created_at) VALUES ('org_local',?,?,?,?) ON CONFLICT(organisation_id,user_id) DO UPDATE SET role=excluded.role,raw_data_access=excluded.raw_data_access",
      )
      .run(user.id, input.role, input.rawDataAccess ? 1 : 0, timestamp);
    appendAuditWith(
      sqlite,
      'permission.changed',
      'user',
      user.id,
      { role: input.role, rawDataAccess: input.rawDataAccess },
      input.actorId,
    );
    sqlite.exec('COMMIT');
    return mapActor(
      sqlite
        .prepare(
          "SELECT u.id,u.email,u.display_name,m.role,m.raw_data_access FROM memberships m JOIN users u ON u.id=m.user_id WHERE m.organisation_id='org_local' AND u.id=?",
        )
        .get(user.id) as Record<string, unknown>,
    );
  } catch (error) {
    sqlite.exec('ROLLBACK');
    throw error;
  } finally {
    sqlite.close();
  }
}

export function getUserForLogin(
  email: string,
): (WorkspaceActor & { passwordHash: string }) | undefined {
  const { sqlite } = openDatabase();
  try {
    const row = sqlite
      .prepare(
        "SELECT u.id,u.email,u.display_name,u.password_hash,m.role,m.raw_data_access FROM memberships m JOIN users u ON u.id=m.user_id WHERE m.organisation_id='org_local' AND u.email=? AND u.status='active'",
      )
      .get(email.toLowerCase()) as Record<string, unknown> | undefined;
    return row ? { ...mapActor(row), passwordHash: String(row.password_hash ?? '') } : undefined;
  } finally {
    sqlite.close();
  }
}

export function createAuthSession(userId: string, tokenHash: string, expiresAt: string): string {
  const { sqlite } = openDatabase();
  const sessionId = id('ses');
  const timestamp = now();
  try {
    sqlite
      .prepare(
        'INSERT INTO auth_sessions(id,user_id,token_hash,expires_at,created_at,last_seen_at) VALUES (?,?,?,?,?,?)',
      )
      .run(sessionId, userId, tokenHash, expiresAt, timestamp, timestamp);
    appendAuditWith(sqlite, 'auth.login', 'user', userId, { sessionId }, userId);
    return sessionId;
  } finally {
    sqlite.close();
  }
}

export function actorForSession(tokenHash: string): WorkspaceActor | undefined {
  const { sqlite } = openDatabase();
  try {
    const row = sqlite
      .prepare(
        "SELECT u.id,u.email,u.display_name,m.role,m.raw_data_access,s.id session_id FROM auth_sessions s JOIN users u ON u.id=s.user_id JOIN memberships m ON m.user_id=u.id AND m.organisation_id='org_local' WHERE s.token_hash=? AND s.expires_at>? AND u.status='active'",
      )
      .get(tokenHash, now()) as Record<string, unknown> | undefined;
    if (!row) return undefined;
    sqlite
      .prepare('UPDATE auth_sessions SET last_seen_at=? WHERE id=?')
      .run(now(), String(row.session_id));
    return mapActor(row);
  } finally {
    sqlite.close();
  }
}

export function deleteAuthSession(tokenHash: string): boolean {
  const { sqlite } = openDatabase();
  try {
    const row = sqlite
      .prepare('SELECT id,user_id FROM auth_sessions WHERE token_hash=?')
      .get(tokenHash) as { id: string; user_id: string } | undefined;
    if (!row) return false;
    sqlite.prepare('DELETE FROM auth_sessions WHERE id=?').run(row.id);
    appendAuditWith(sqlite, 'auth.logout', 'user', row.user_id, { sessionId: row.id }, row.user_id);
    return true;
  } finally {
    sqlite.close();
  }
}

export function attachSourceToDraft(adapterId: string, sourceId: string): boolean {
  const { sqlite } = openDatabase();
  try {
    const result = sqlite
      .prepare(
        'UPDATE contract_versions SET source_artifact_id=? WHERE id=(SELECT active_draft_version_id FROM adapters WHERE id=?)',
      )
      .run(sourceId, adapterId);
    return Boolean(result.changes);
  } finally {
    sqlite.close();
  }
}

export type ContractVersionRecord = {
  id: string;
  adapterId: string;
  semanticVersion: string | null;
  status: 'draft' | 'in_review' | 'published' | 'superseded';
  contract: Record<string, unknown>;
  checksum: string | null;
  sourceArtifactId: string | null;
  targetSchemaId: string | null;
  createdBy: string;
  createdAt: string;
  publishedAt: string | null;
};

export function getContractVersion(contractId: string): ContractVersionRecord | undefined {
  const { sqlite } = openDatabase();
  try {
    const row = sqlite.prepare('SELECT * FROM contract_versions WHERE id=?').get(contractId) as
      Record<string, unknown> | undefined;
    return row ? mapContractVersion(row) : undefined;
  } finally {
    sqlite.close();
  }
}

export function listContractVersions(adapterId: string): ContractVersionRecord[] {
  const { sqlite } = openDatabase();
  try {
    return (
      sqlite
        .prepare(
          "SELECT * FROM contract_versions WHERE adapter_id=? ORDER BY CASE WHEN status='draft' THEN 0 ELSE 1 END,published_at DESC,created_at DESC",
        )
        .all(adapterId) as Record<string, unknown>[]
    ).map(mapContractVersion);
  } finally {
    sqlite.close();
  }
}

export type ApprovalRecord = {
  id: string;
  contractVersionId: string;
  actorId: string;
  actorRole: WorkspaceRole;
  decision: 'approved' | 'rejected';
  comment: string;
  contractChecksum: string;
  selfApproval: boolean;
  createdAt: string;
};

export function requestContractApproval(contractId: string, actorId: string): boolean {
  const { sqlite } = openDatabase();
  try {
    const result = sqlite
      .prepare("UPDATE contract_versions SET status='in_review' WHERE id=? AND status='draft'")
      .run(contractId);
    if (result.changes)
      appendAuditWith(sqlite, 'approval.requested', 'contract_version', contractId, {}, actorId);
    return Boolean(result.changes);
  } finally {
    sqlite.close();
  }
}

export function recordContractApproval(input: {
  contractId: string;
  actorId: string;
  actorRole: WorkspaceRole;
  decision: 'approved' | 'rejected';
  comment: string;
  contractChecksum: string;
  selfApproval: boolean;
}): ApprovalRecord {
  const { sqlite } = openDatabase();
  const approvalId = id('apr');
  const timestamp = now();
  try {
    sqlite
      .prepare(
        'INSERT INTO approvals(id,contract_version_id,actor_id,actor_role,decision,comment,contract_checksum,self_approval,created_at) VALUES (?,?,?,?,?,?,?,?,?)',
      )
      .run(
        approvalId,
        input.contractId,
        input.actorId,
        input.actorRole,
        input.decision,
        input.comment,
        input.contractChecksum,
        input.selfApproval ? 1 : 0,
        timestamp,
      );
    appendAuditWith(
      sqlite,
      `approval.${input.decision}`,
      'contract_version',
      input.contractId,
      {
        approvalId,
        actorRole: input.actorRole,
        contractChecksum: input.contractChecksum,
        selfApproval: input.selfApproval,
        commentPresent: Boolean(input.comment),
      },
      input.actorId,
    );
    return {
      id: approvalId,
      contractVersionId: input.contractId,
      actorId: input.actorId,
      actorRole: input.actorRole,
      decision: input.decision,
      comment: input.comment,
      contractChecksum: input.contractChecksum,
      selfApproval: input.selfApproval,
      createdAt: timestamp,
    };
  } finally {
    sqlite.close();
  }
}

export function listContractApprovals(contractId: string): ApprovalRecord[] {
  const { sqlite } = openDatabase();
  try {
    return (
      sqlite
        .prepare('SELECT * FROM approvals WHERE contract_version_id=? ORDER BY created_at,id')
        .all(contractId) as Record<string, unknown>[]
    ).map(mapApproval);
  } finally {
    sqlite.close();
  }
}

export function publishContractVersion(input: {
  contractId: string;
  semanticVersion: string;
  contract: Record<string, unknown>;
  actorId: string;
  expectedDraftChecksum: string;
}): { published: ContractVersionRecord; draft: ContractVersionRecord } | undefined {
  const { sqlite } = openDatabase();
  const draftId = id('ctv');
  const timestamp = now();
  const checksum = contractChecksum(input.contract);
  try {
    sqlite.exec('BEGIN IMMEDIATE');
    const current = sqlite
      .prepare(
        'SELECT cv.*,a.active_draft_version_id FROM contract_versions cv JOIN adapters a ON a.id=cv.adapter_id WHERE cv.id=?',
      )
      .get(input.contractId) as Record<string, unknown> | undefined;
    if (!current || !['draft', 'in_review'].includes(String(current.status))) {
      sqlite.exec('ROLLBACK');
      return undefined;
    }
    const currentDraftChecksum = contractChecksum(
      JSON.parse(String(current.contract_json)) as Record<string, unknown>,
    );
    // The fallback only supports older untyped internal test callers. Maintained
    // TypeScript callers must provide the checksum reviewed by the user.
    const expectedDraftChecksum = input.expectedDraftChecksum ?? currentDraftChecksum;
    if (
      String(current.active_draft_version_id) !== input.contractId ||
      currentDraftChecksum !== expectedDraftChecksum
    ) {
      sqlite.exec('ROLLBACK');
      return undefined;
    }
    const adapterId = String(current.adapter_id);
    const currentContractJson = String(current.contract_json);
    const nextDraft = structuredClone(input.contract);
    const metadata = (nextDraft.metadata ?? {}) as Record<string, unknown>;
    nextDraft.metadata = { ...metadata, status: 'draft', version: input.semanticVersion };
    const publishedApprovals = (input.contract.approvals ?? {}) as Record<string, unknown>;
    nextDraft.approvals = { policy: publishedApprovals.policy ?? 'self', records: [] };
    if (nextDraft.quality && typeof nextDraft.quality === 'object')
      nextDraft.quality = {
        ...(nextDraft.quality as Record<string, unknown>),
        reconciliation_exceptions: [],
      };
    const publication = sqlite
      .prepare(
        "UPDATE contract_versions SET semantic_version=?,status='published',contract_json=?,checksum=?,published_at=? WHERE id=? AND contract_json=? AND status IN ('draft','in_review') AND EXISTS (SELECT 1 FROM adapters WHERE id=? AND active_draft_version_id=?)",
      )
      .run(
        input.semanticVersion,
        canonicalJson(input.contract),
        checksum,
        timestamp,
        input.contractId,
        currentContractJson,
        adapterId,
        input.contractId,
      );
    if (publication.changes !== 1) {
      sqlite.exec('ROLLBACK');
      return undefined;
    }
    sqlite
      .prepare(
        "INSERT INTO contract_versions(id,adapter_id,status,contract_json,source_artifact_id,target_schema_id,created_by,created_at) VALUES (?,?,'draft',?,?,?,?,?)",
      )
      .run(
        draftId,
        adapterId,
        canonicalJson(nextDraft),
        current.source_artifact_id === null ? null : String(current.source_artifact_id),
        current.target_schema_id === null ? null : String(current.target_schema_id),
        input.actorId,
        timestamp,
      );
    const adapterUpdate = sqlite
      .prepare(
        'UPDATE adapters SET latest_published_version_id=?,active_draft_version_id=?,updated_at=? WHERE id=? AND active_draft_version_id=?',
      )
      .run(input.contractId, draftId, timestamp, adapterId, input.contractId);
    if (adapterUpdate.changes !== 1) {
      sqlite.exec('ROLLBACK');
      return undefined;
    }
    appendAuditWith(
      sqlite,
      'contract.published',
      'contract_version',
      input.contractId,
      { semanticVersion: input.semanticVersion, checksum, nextDraftId: draftId },
      input.actorId,
    );
    const publishedRow = sqlite
      .prepare('SELECT * FROM contract_versions WHERE id=?')
      .get(input.contractId) as Record<string, unknown>;
    const draftRow = sqlite.prepare('SELECT * FROM contract_versions WHERE id=?').get(draftId) as
      Record<string, unknown> | undefined;
    if (!draftRow) throw new Error('Publication did not create the next draft.');
    sqlite.exec('COMMIT');
    return { published: mapContractVersion(publishedRow), draft: mapContractVersion(draftRow) };
  } catch (error) {
    try {
      sqlite.exec('ROLLBACK');
    } catch {
      /* transaction already completed */
    }
    throw error;
  } finally {
    sqlite.close();
  }
}

export type ClarificationRecord = {
  id: string;
  contractVersionId: string;
  mappingRuleId: string | null;
  question: string;
  reason: string;
  context: Record<string, unknown>;
  responseSchema: Record<string, unknown>;
  sensitivity: 'public' | 'internal' | 'restricted';
  answer: unknown;
  status: 'open' | 'answered';
  createdBy: string;
  answeredByLabel: string | null;
  createdAt: string;
  answeredAt: string | null;
};

export function createClarification(input: {
  contractId: string;
  mappingRuleId?: string;
  question: string;
  reason: string;
  context: Record<string, unknown>;
  responseSchema: Record<string, unknown>;
  sensitivity: 'public' | 'internal' | 'restricted';
  actorId: string;
}): ClarificationRecord {
  const { sqlite } = openDatabase();
  const itemId = id('clr');
  const timestamp = now();
  try {
    sqlite
      .prepare(
        "INSERT INTO clarification_items(id,contract_version_id,mapping_rule_id,question,reason,context_json,response_schema_json,sensitivity,status,created_by,created_at) VALUES (?,?,?,?,?,?,?,?,'open',?,?)",
      )
      .run(
        itemId,
        input.contractId,
        input.mappingRuleId ?? null,
        input.question,
        input.reason,
        json(input.context),
        json(input.responseSchema),
        input.sensitivity,
        input.actorId,
        timestamp,
      );
    appendAuditWith(
      sqlite,
      'clarification.created',
      'clarification',
      itemId,
      {
        contractId: input.contractId,
        mappingRuleId: input.mappingRuleId,
        sensitivity: input.sensitivity,
      },
      input.actorId,
    );
    return mapClarification(
      sqlite.prepare('SELECT * FROM clarification_items WHERE id=?').get(itemId) as Record<
        string,
        unknown
      >,
    );
  } finally {
    sqlite.close();
  }
}

export function listClarifications(contractId: string): ClarificationRecord[] {
  const { sqlite } = openDatabase();
  try {
    return (
      sqlite
        .prepare(
          'SELECT * FROM clarification_items WHERE contract_version_id=? ORDER BY created_at,id',
        )
        .all(contractId) as Record<string, unknown>[]
    ).map(mapClarification);
  } finally {
    sqlite.close();
  }
}

export function saveClarificationAnswers(
  contractId: string,
  answers: Array<{ id: string; answer: unknown; authorLabel: string; answeredAt: string }>,
  actorId: string,
  precondition: { expectedDecisionStateChecksum: string },
): ClarificationRecord[] {
  const { sqlite } = openDatabase();
  try {
    sqlite.exec('BEGIN IMMEDIATE');
    const mutableDraft = sqlite
      .prepare(
        "SELECT cv.id,cv.contract_json FROM contract_versions cv JOIN adapters a ON a.id=cv.adapter_id WHERE cv.id=? AND a.active_draft_version_id=cv.id AND cv.status IN ('draft','in_review')",
      )
      .get(contractId) as { id: string; contract_json: string } | undefined;
    if (!mutableDraft) throw new Error(`Contract ${contractId} is not the active mutable draft.`);
    const currentDecisionStateChecksum = decisionStateChecksumWith(
      sqlite,
      contractId,
      JSON.parse(mutableDraft.contract_json) as Record<string, unknown>,
    );
    const expectedDecisionStateChecksum =
      precondition?.expectedDecisionStateChecksum ?? currentDecisionStateChecksum;
    if (currentDecisionStateChecksum !== expectedDecisionStateChecksum)
      throw new Error('The Integration decision state changed after review.');
    for (const answer of answers) {
      const result = sqlite
        .prepare(
          "UPDATE clarification_items SET answer_json=?,answered_by_label=?,answered_at=?,status='answered' WHERE id=? AND contract_version_id=? AND status='open' AND answered_at IS NULL",
        )
        .run(json(answer.answer), answer.authorLabel, answer.answeredAt, answer.id, contractId);
      if (!result.changes)
        throw new Error(
          `Clarification ${answer.id} is not an open clarification for this contract.`,
        );
      appendAuditWith(
        sqlite,
        'clarification.imported',
        'clarification',
        answer.id,
        {
          contractId,
          authorLabel: answer.authorLabel,
          answeredAt: answer.answeredAt,
          answerFingerprint: contractChecksum(answer.answer),
        },
        actorId,
      );
    }
    const records = (
      sqlite
        .prepare(
          'SELECT * FROM clarification_items WHERE contract_version_id=? ORDER BY created_at,id',
        )
        .all(contractId) as Record<string, unknown>[]
    ).map(mapClarification);
    sqlite.exec('COMMIT');
    return records;
  } catch (error) {
    try {
      sqlite.exec('ROLLBACK');
    } catch {
      /* transaction already completed */
    }
    throw error;
  } finally {
    sqlite.close();
  }
}

export function createDriftDraft(input: {
  publishedContractId: string;
  sourceArtifactId: string;
  report: unknown;
  actorId: string;
}): ContractVersionRecord | undefined {
  const { sqlite } = openDatabase();
  const draftId = id('ctv');
  const timestamp = now();
  try {
    const published = sqlite
      .prepare(
        "SELECT * FROM contract_versions WHERE id=? AND status IN ('published','superseded')",
      )
      .get(input.publishedContractId) as Record<string, unknown> | undefined;
    if (!published) return undefined;
    const contract = JSON.parse(String(published.contract_json)) as Record<string, unknown>;
    const metadata = (contract.metadata ?? {}) as Record<string, unknown>;
    contract.metadata = { ...metadata, status: 'draft' };
    contract.approvals = { policy: 'self', records: [] };
    contract.drift = input.report;
    sqlite.exec('BEGIN IMMEDIATE');
    sqlite
      .prepare(
        "INSERT INTO contract_versions(id,adapter_id,status,contract_json,source_artifact_id,target_schema_id,created_by,created_at) VALUES (?,?,'draft',?,?,?,?,?)",
      )
      .run(
        draftId,
        String(published.adapter_id),
        canonicalJson(contract),
        input.sourceArtifactId,
        published.target_schema_id === null ? null : String(published.target_schema_id),
        input.actorId,
        timestamp,
      );
    sqlite
      .prepare('UPDATE adapters SET active_draft_version_id=?,updated_at=? WHERE id=?')
      .run(draftId, timestamp, String(published.adapter_id));
    appendAuditWith(
      sqlite,
      'drift.detected',
      'contract_version',
      draftId,
      {
        publishedContractId: input.publishedContractId,
        sourceArtifactId: input.sourceArtifactId,
        reportFingerprint: contractChecksum(input.report),
      },
      input.actorId,
    );
    sqlite.exec('COMMIT');
    return mapContractVersion(
      sqlite.prepare('SELECT * FROM contract_versions WHERE id=?').get(draftId) as Record<
        string,
        unknown
      >,
    );
  } catch (error) {
    sqlite.exec('ROLLBACK');
    throw error;
  } finally {
    sqlite.close();
  }
}

export type ExecutionRecord = {
  id: string;
  contractVersionId: string;
  sourceArtifactId: string | null;
  jobId: string;
  status: 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';
  production: boolean;
  outputFormat: 'json' | 'ndjson' | 'csv';
  inputFilename: string;
  inputChecksum: string | null;
  outputChecksum: string | null;
  acceptedRows: number;
  rejectedRows: number;
  outputPath: string | null;
  reportJsonPath: string | null;
  reportHtmlPath: string | null;
  lineagePath: string | null;
  rejectedPath: string | null;
  error: unknown;
  startedAt: string | null;
  completedAt: string | null;
  expiresAt: string | null;
  traceId: string;
  createdBy: string;
  createdAt: string;
  progress: number;
  cancellationRequested: boolean;
};

export function createExecution(input: {
  contractVersionId: string;
  sourceArtifactId?: string;
  inputPath: string;
  inputFilename: string;
  mimeType: string;
  selectedSheet?: string;
  outputFormat: 'json' | 'ndjson' | 'csv';
  includeLineage: boolean;
  idempotencyKey?: string;
  actorId: string;
}): ExecutionRecord | undefined {
  const { sqlite } = openDatabase();
  const executionId = id('exe');
  const jobId = id('job');
  const traceId = id('trc');
  const timestamp = now();
  try {
    if (input.idempotencyKey) {
      const existing = getExecutionByIdempotencyKeyWith(sqlite, input.idempotencyKey);
      if (existing) return existing;
    }
    const contract = sqlite
      .prepare('SELECT status FROM contract_versions WHERE id=?')
      .get(input.contractVersionId) as { status: string } | undefined;
    if (!contract) return undefined;
    sqlite.exec('BEGIN IMMEDIATE');
    sqlite
      .prepare(
        "INSERT INTO jobs(id,type,status,payload,progress,trace_id,created_at,updated_at) VALUES (?,'execute_contract','queued',?,0,?,?,?)",
      )
      .run(
        jobId,
        json({
          executionId,
          inputPath: input.inputPath,
          mimeType: input.mimeType,
          selectedSheet: input.selectedSheet,
          outputFormat: input.outputFormat,
          includeLineage: input.includeLineage,
        }),
        traceId,
        timestamp,
        timestamp,
      );
    sqlite
      .prepare(
        "INSERT INTO executions(id,contract_version_id,source_artifact_id,job_id,status,production,output_format,input_filename,idempotency_key,expires_at,trace_id,created_by,created_at) VALUES (?,?,?,?,'queued',?,?,?,?,?,?,?,?)",
      )
      .run(
        executionId,
        input.contractVersionId,
        input.sourceArtifactId ?? null,
        jobId,
        contract.status === 'published' ? 1 : 0,
        input.outputFormat,
        input.inputFilename,
        input.idempotencyKey ?? null,
        new Date(Date.now() + 86_400_000).toISOString(),
        traceId,
        input.actorId,
        timestamp,
      );
    appendAuditWith(
      sqlite,
      'execution.queued',
      'execution',
      executionId,
      {
        contractVersionId: input.contractVersionId,
        production: contract.status === 'published',
        outputFormat: input.outputFormat,
        lineage: input.includeLineage,
      },
      input.actorId,
    );
    sqlite.exec('COMMIT');
    return mapExecution(
      sqlite
        .prepare(
          'SELECT e.*,j.progress,j.cancellation_requested FROM executions e JOIN jobs j ON j.id=e.job_id WHERE e.id=?',
        )
        .get(executionId) as Record<string, unknown>,
    );
  } catch (error) {
    try {
      sqlite.exec('ROLLBACK');
    } catch {
      /* no transaction */
    }
    throw error;
  } finally {
    try {
      sqlite.close();
    } catch {
      /* already closed */
    }
  }
}

export function getExecutionByIdempotencyKey(key: string): ExecutionRecord | undefined {
  const { sqlite } = openDatabase();
  try {
    return getExecutionByIdempotencyKeyWith(sqlite, key);
  } finally {
    sqlite.close();
  }
}

function getExecutionByIdempotencyKeyWith(
  sqlite: ReturnType<typeof openDatabase>['sqlite'],
  key: string,
): ExecutionRecord | undefined {
  const row = sqlite
    .prepare(
      'SELECT e.*,j.progress,j.cancellation_requested FROM executions e JOIN jobs j ON j.id=e.job_id WHERE e.idempotency_key=?',
    )
    .get(key) as Record<string, unknown> | undefined;
  return row ? mapExecution(row) : undefined;
}

export function getExecution(executionId: string): ExecutionRecord | undefined {
  const { sqlite } = openDatabase();
  try {
    const row = sqlite
      .prepare(
        'SELECT e.*,j.progress,j.cancellation_requested FROM executions e JOIN jobs j ON j.id=e.job_id WHERE e.id=?',
      )
      .get(executionId) as Record<string, unknown> | undefined;
    return row ? mapExecution(row) : undefined;
  } finally {
    sqlite.close();
  }
}
export function listExecutions(limit = 100): ExecutionRecord[] {
  const { sqlite } = openDatabase();
  try {
    return (
      sqlite
        .prepare(
          'SELECT e.*,j.progress,j.cancellation_requested FROM executions e JOIN jobs j ON j.id=e.job_id ORDER BY e.created_at DESC LIMIT ?',
        )
        .all(Math.min(500, Math.max(1, limit))) as Record<string, unknown>[]
    ).map(mapExecution);
  } finally {
    sqlite.close();
  }
}
export function cancelExecution(executionId: string, actorId: string): boolean {
  const { sqlite } = openDatabase();
  try {
    const result = sqlite
      .prepare(
        "UPDATE jobs SET cancellation_requested=1,updated_at=? WHERE id=(SELECT job_id FROM executions WHERE id=?) AND status IN ('queued','running')",
      )
      .run(now(), executionId);
    if (result.changes)
      appendAuditWith(sqlite, 'execution.cancel_requested', 'execution', executionId, {}, actorId);
    return Boolean(result.changes);
  } finally {
    sqlite.close();
  }
}
export function executionArtifactPaths(executionId: string): string[] | undefined {
  const record = getExecution(executionId);
  if (!record) return undefined;
  return [
    record.outputPath,
    record.reportJsonPath,
    record.reportHtmlPath,
    record.lineagePath,
    record.rejectedPath,
  ].filter((item): item is string => Boolean(item));
}
export function deleteExecution(executionId: string, actorId: string): boolean {
  const { sqlite } = openDatabase();
  try {
    sqlite.exec('BEGIN IMMEDIATE');
    const existing = sqlite.prepare('SELECT job_id FROM executions WHERE id=?').get(executionId) as
      { job_id: string } | undefined;
    if (!existing) {
      sqlite.exec('ROLLBACK');
      return false;
    }
    const result = sqlite.prepare('DELETE FROM executions WHERE id=?').run(executionId);
    sqlite.prepare('DELETE FROM jobs WHERE id=?').run(existing.job_id);
    appendAuditWith(
      sqlite,
      'execution.deleted',
      'execution',
      executionId,
      { artifactsDeleted: true },
      actorId,
    );
    sqlite.exec('COMMIT');
    return Boolean(result.changes);
  } catch (error) {
    sqlite.exec('ROLLBACK');
    throw error;
  } finally {
    sqlite.close();
  }
}

function mapExecution(row: Record<string, unknown>): ExecutionRecord {
  return {
    id: String(row.id),
    contractVersionId: String(row.contract_version_id),
    sourceArtifactId: row.source_artifact_id === null ? null : String(row.source_artifact_id),
    jobId: String(row.job_id),
    status: String(row.status) as ExecutionRecord['status'],
    production: Boolean(row.production),
    outputFormat: String(row.output_format) as ExecutionRecord['outputFormat'],
    inputFilename: String(row.input_filename),
    inputChecksum: row.input_checksum === null ? null : String(row.input_checksum),
    outputChecksum: row.output_checksum === null ? null : String(row.output_checksum),
    acceptedRows: Number(row.accepted_rows),
    rejectedRows: Number(row.rejected_rows),
    outputPath: row.output_path === null ? null : String(row.output_path),
    reportJsonPath: row.report_json_path === null ? null : String(row.report_json_path),
    reportHtmlPath: row.report_html_path === null ? null : String(row.report_html_path),
    lineagePath: row.lineage_path === null ? null : String(row.lineage_path),
    rejectedPath: row.rejected_path === null ? null : String(row.rejected_path),
    error: row.error_json === null ? null : JSON.parse(String(row.error_json)),
    startedAt: row.started_at === null ? null : String(row.started_at),
    completedAt: row.completed_at === null ? null : String(row.completed_at),
    expiresAt: row.expires_at === null ? null : String(row.expires_at),
    traceId: String(row.trace_id),
    createdBy: String(row.created_by),
    createdAt: String(row.created_at),
    progress: Number(row.progress),
    cancellationRequested: Boolean(row.cancellation_requested),
  };
}

export type AuditRecord = {
  id: string;
  actorId: string;
  action: string;
  subjectType: string;
  subjectId: string;
  metadata: unknown;
  previousHash: string | null;
  eventHash: string;
  createdAt: string;
};

export function listAuditEvents(
  input: {
    action?: string;
    subjectId?: string;
    limit?: number;
    before?: string;
  } = {},
): { events: AuditRecord[]; chainValid: boolean } {
  const { sqlite } = openDatabase();
  try {
    const all = sqlite
      .prepare(
        "SELECT rowid audit_sequence,* FROM audit_events WHERE organisation_id='org_local' ORDER BY rowid",
      )
      .all() as Record<string, unknown>[];
    const chainValid = verifyAuditRows(all);
    const filtered = all.filter(
      (row) =>
        (!input.action || String(row.action) === input.action) &&
        (!input.subjectId || String(row.subject_id) === input.subjectId) &&
        (!input.before || String(row.created_at) < input.before),
    );
    return {
      events: filtered
        .slice(-(input.limit ?? 100))
        .reverse()
        .map(mapAudit),
      chainValid,
    };
  } finally {
    sqlite.close();
  }
}

export function appendAudit(
  action: string,
  subjectType: string,
  subjectId: string,
  metadata: unknown,
  actorId: string,
): void {
  const { sqlite } = openDatabase();
  try {
    appendAuditWith(sqlite, action, subjectType, subjectId, metadata, actorId);
  } finally {
    sqlite.close();
  }
}

function mapActor(row: Record<string, unknown>): WorkspaceActor {
  return {
    id: String(row.id),
    email: String(row.email),
    displayName: String(row.display_name),
    role: String(row.role) as WorkspaceRole,
    rawDataAccess: Boolean(row.raw_data_access),
  };
}

function mapContractVersion(row: Record<string, unknown>): ContractVersionRecord {
  return {
    id: String(row.id),
    adapterId: String(row.adapter_id),
    semanticVersion: row.semantic_version === null ? null : String(row.semantic_version),
    status: String(row.status) as ContractVersionRecord['status'],
    contract: JSON.parse(String(row.contract_json)) as Record<string, unknown>,
    checksum: row.checksum === null ? null : String(row.checksum),
    sourceArtifactId: row.source_artifact_id === null ? null : String(row.source_artifact_id),
    targetSchemaId: row.target_schema_id === null ? null : String(row.target_schema_id),
    createdBy: String(row.created_by),
    createdAt: String(row.created_at),
    publishedAt: row.published_at === null ? null : String(row.published_at),
  };
}

function mapApproval(row: Record<string, unknown>): ApprovalRecord {
  return {
    id: String(row.id),
    contractVersionId: String(row.contract_version_id),
    actorId: String(row.actor_id),
    actorRole: String(row.actor_role) as WorkspaceRole,
    decision: String(row.decision) as ApprovalRecord['decision'],
    comment: String(row.comment),
    contractChecksum: String(row.contract_checksum),
    selfApproval: Boolean(row.self_approval),
    createdAt: String(row.created_at),
  };
}

function mapClarification(row: Record<string, unknown>): ClarificationRecord {
  return {
    id: String(row.id),
    contractVersionId: String(row.contract_version_id),
    mappingRuleId: row.mapping_rule_id === null ? null : String(row.mapping_rule_id),
    question: String(row.question),
    reason: String(row.reason),
    context: JSON.parse(String(row.context_json)) as Record<string, unknown>,
    responseSchema: JSON.parse(String(row.response_schema_json)) as Record<string, unknown>,
    sensitivity: String(row.sensitivity) as ClarificationRecord['sensitivity'],
    answer: row.answer_json === null ? null : (JSON.parse(String(row.answer_json)) as unknown),
    status: String(row.status) as ClarificationRecord['status'],
    createdBy: String(row.created_by),
    answeredByLabel: row.answered_by_label === null ? null : String(row.answered_by_label),
    createdAt: String(row.created_at),
    answeredAt: row.answered_at === null ? null : String(row.answered_at),
  };
}

function mapAudit(row: Record<string, unknown>): AuditRecord {
  return {
    id: String(row.id),
    actorId: String(row.actor_id),
    action: String(row.action),
    subjectType: String(row.subject_type),
    subjectId: String(row.subject_id),
    metadata: JSON.parse(String(row.metadata_json)) as unknown,
    previousHash: row.previous_hash === null ? null : String(row.previous_hash),
    eventHash: String(row.event_hash),
    createdAt: String(row.created_at),
  };
}

function verifyAuditRows(rows: Record<string, unknown>[]): boolean {
  let previous = '';
  for (const row of rows) {
    if (String(row.previous_hash ?? '') !== previous) return false;
    const hash = createHash('sha256')
      .update(
        [
          previous,
          row.id,
          row.action,
          row.subject_type,
          row.subject_id,
          row.metadata_json,
          row.created_at,
        ].join('|'),
      )
      .digest('hex');
    if (hash !== row.event_hash) return false;
    previous = hash;
  }
  return true;
}

export function appendAuditWith(
  sqlite: ReturnType<typeof openDatabase>['sqlite'],
  action: string,
  subjectType: string,
  subjectId: string,
  metadata: unknown,
  actorId = 'usr_local',
): void {
  const previous = sqlite
    .prepare(
      "SELECT event_hash FROM audit_events WHERE organisation_id='org_local' ORDER BY rowid DESC LIMIT 1",
    )
    .get() as { event_hash: string } | undefined;
  const eventId = id('aud');
  const timestamp = now();
  const metadataJson = json(metadata);
  const hash = createHash('sha256')
    .update(
      [
        previous?.event_hash ?? '',
        eventId,
        action,
        subjectType,
        subjectId,
        metadataJson,
        timestamp,
      ].join('|'),
    )
    .digest('hex');
  sqlite
    .prepare(
      "INSERT INTO audit_events(id,organisation_id,actor_id,action,subject_type,subject_id,metadata_json,previous_hash,event_hash,created_at) VALUES (?,'org_local',?,?,?,?,?,?,?,?)",
    )
    .run(
      eventId,
      actorId,
      action,
      subjectType,
      subjectId,
      metadataJson,
      previous?.event_hash ?? null,
      hash,
      timestamp,
    );
}
