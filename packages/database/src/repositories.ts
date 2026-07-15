import { createHash, randomUUID } from 'node:crypto';
import { queryAll, queryGet, queryRun } from './client.js';

import { canonicalJson, contractChecksum } from '@morphism/governance';



const id = (prefix: string) => `${prefix}_${randomUUID().replaceAll('-', '')}`;
const now = () => new Date().toISOString();
const json = (value: unknown) => JSON.stringify(value);

async function decisionStateChecksumWith(contractId: string,
  draft: Record<string, unknown>,
): Promise<string> {
  const rows = await queryAll('SELECT id,status,answer_json,answered_at FROM clarification_items WHERE contract_version_id=? ORDER BY created_at,id', [contractId]) as Array<{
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

export async function listProjects(includeArchived = false): Promise<ProjectRecord[]> {
  try {
    return (
      await queryAll(`SELECT p.*, (SELECT COUNT(*) FROM adapters a WHERE a.project_id=p.id) adapter_count FROM projects p WHERE p.organisation_id='org_local' ${includeArchived ? '' : "AND p.status='active'"} ORDER BY p.updated_at DESC`, []) as Record<string, unknown>[]
    ).map(mapProject);
  } finally {
    }
}

export async function getProject(
  projectId: string,
): Promise< { project: ProjectRecord; adapters: AdapterRecord[] } | undefined> {
  try {
    const row = await queryGet('SELECT p.*, (SELECT COUNT(*) FROM adapters a WHERE a.project_id=p.id) adapter_count FROM projects p WHERE p.id=?', [projectId]) as Record<string, unknown> | undefined;
    if (!row) return undefined;
    return {
      project: mapProject(row),
      adapters: (
        await queryAll('SELECT * FROM adapters WHERE project_id=? ORDER BY updated_at DESC', [projectId]) as Record<string, unknown>[]
      ).map(mapAdapter),
    };
  } finally {
    }
}

export async function createProject(input: {
  name: string;
  description?: string;
  partnerName?: string;
}): Promise<ProjectRecord> {
  const projectId = id('prj');
  const timestamp = now();
  try {
    await queryRun("INSERT INTO projects(id,organisation_id,name,description,partner_name,status,created_by,created_at,updated_at) VALUES (?,'org_local',?,?,?,?,'usr_local',?,?)", [projectId,
        input.name,
        input.description ?? '',
        input.partnerName ?? '',
        'active',
        timestamp,
        timestamp,]);
    await appendAuditWith('project.created', 'project', projectId, { name: input.name });
    return mapProject({
      ...(await queryGet('SELECT * FROM projects WHERE id=?', [projectId]) as Record<
        string,
        unknown
      >),
      adapter_count: 0,
    });
  } finally {
    }
}

export async function updateProject(
  projectId: string,
  input: {
    name?: string;
    description?: string;
    partnerName?: string;
    action?: 'archive' | 'restore';
  },
): Promise<ProjectRecord | undefined> {
  try {
    const existing = await queryGet('SELECT * FROM projects WHERE id=?', [projectId]) as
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
    await queryRun('UPDATE projects SET name=?,description=?,partner_name=?,status=?,archived_at=?,updated_at=? WHERE id=?', [input.name ?? String(existing.name),
        input.description ?? String(existing.description),
        input.partnerName ?? String(existing.partner_name),
        status,
        archivedAt,
        timestamp,
        projectId,]);
    await appendAuditWith(`project.${input.action ?? 'updated'}`, 'project', projectId, input);
    const count = await queryGet('SELECT COUNT(*) count FROM adapters WHERE project_id=?', [projectId]) as { count: number };
    return mapProject({
      ...(await queryGet('SELECT * FROM projects WHERE id=?', [projectId]) as Record<
        string,
        unknown
      >),
      adapter_count: count.count,
    });
  } finally {
    }
}

export async function deleteProject(projectId: string): Promise<boolean> {
  try {
    const exists = await queryGet('SELECT id FROM projects WHERE id=?', [projectId]);
    if (!exists) {
      return false;
    }
    await appendAuditWith('project.deleted', 'project', projectId, { confirmed: true });
    await queryRun('DELETE FROM projects WHERE id=?', [projectId]);
    return true;
  } catch (error) {
    throw error;
  } finally {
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

export async function exportProjectBundle(
  projectId: string,
  options: { includeProfileValues?: boolean } = {},
): Promise<Record<string, unknown> | undefined> {
  try {
    const project = await queryGet('SELECT * FROM projects WHERE id=?', [projectId]) as
      Record<string, unknown> | undefined;
    if (!project) return undefined;
    const adapters = await queryAll('SELECT * FROM adapters WHERE project_id=? ORDER BY created_at', [projectId]) as Record<string, unknown>[];
    const adapterIds = adapters.map((item) => String(item.id));
    const contractRows = (
      await Promise.all(
        adapterIds.map(
          async (adapterId) =>
            (await queryAll(
              'SELECT * FROM contract_versions WHERE adapter_id=? ORDER BY created_at',
              [adapterId],
            )) as Record<string, unknown>[],
        ),
      )
    ).flat();
    const targetIds = [
      ...new Set(
        contractRows
          .map((item) => item.target_schema_id)
          .filter(Boolean)
          .map(String),
      ),
    ];
    const targetRows = await Promise.all(
      targetIds.map(
        async (targetId) =>
          (await queryGet('SELECT * FROM target_schemas WHERE id=?', [targetId])) as Record<
            string,
            unknown
          >,
      ),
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
    const sourceRows = (
      await Promise.all(
        adapterIds.map(
          async (adapterId) =>
            (await queryAll(
              'SELECT id,adapter_id,filename,format,checksum,size_bytes,row_count,field_count,selected_sheet,profile_json,status,created_at FROM source_artifacts WHERE adapter_id=? ORDER BY created_at',
              [adapterId],
            )) as Record<string, unknown>[],
        ),
      )
    ).flat();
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
    await appendAuditWith('project.exported', 'project', projectId, {
      bundleFingerprint: contractChecksum(bundle),
      adapterCount: adapters.length,
    });
    return bundle;
  } finally {
    }
}

export async function importProjectBundle(bundle: unknown, actorId = 'usr_local'): Promise<ProjectRecord> {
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
  const projectId = id('prj');
  const timestamp = now();
  const adapterMap = new Map<string, string>();
  const targetMap = new Map<string, string>();
  const sourceMap = new Map<string, string>();
  const contractMap = new Map<string, string>();
  try {
    await queryRun("INSERT INTO projects(id,organisation_id,name,description,partner_name,status,created_by,created_at,updated_at) VALUES (?,'org_local',?,?,?,'active',?,?,?)", [projectId,
        `${String(data.project.name ?? 'Imported project')} (imported)`,
        String(data.project.description ?? ''),
        String(data.project.partner_name ?? ''),
        actorId,
        timestamp,
        timestamp,]);
    for (const target of data.targets) {
      const next = id('tgt');
      targetMap.set(String(target.id), next);
      await queryRun("INSERT INTO target_schemas(id,organisation_id,name,version,schema_json,checksum,created_by,created_at) VALUES (?,'org_local',?,?,?,?,?,?)", [next,
          `${String(target.name)} · imported ${projectId.slice(-6)}`,
          Number(target.version),
          String(target.schema_json),
          String(target.checksum),
          actorId,
          timestamp,]);
    }
    for (const adapter of data.adapters) {
      const next = id('adp');
      adapterMap.set(String(adapter.id), next);
      await queryRun('INSERT INTO adapters(id,project_id,name,description,created_at,updated_at) VALUES (?,?,?,?,?,?)', [next,
          projectId,
          String(adapter.name),
          String(adapter.description ?? ''),
          timestamp,
          timestamp,]);
    }
    for (const source of data.sources) {
      const next = id('src');
      sourceMap.set(String(source.id), next);
      const adapterId = adapterMap.get(String(source.adapter_id));
      if (!adapterId) throw new Error('Bundle source references an unknown adapter.');
      await queryRun("INSERT INTO source_artifacts(id,adapter_id,filename,format,checksum,size_bytes,row_count,field_count,selected_sheet,retention_mode,profile_json,status,created_by,created_at) VALUES (?,?,?,?,?,?,?,?,?,'imported_profile',?,'ready',?,?)", [next,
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
          timestamp,]);
    }
    for (const contract of data.contracts) {
      const next = id('ctv');
      contractMap.set(String(contract.id), next);
      const adapterId = adapterMap.get(String(contract.adapter_id));
      if (!adapterId) throw new Error('Bundle contract references an unknown adapter.');
      await queryRun('INSERT INTO contract_versions(id,adapter_id,semantic_version,status,contract_json,checksum,source_artifact_id,target_schema_id,created_by,created_at,published_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)', [next,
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
          contract.published_at === null ? null : String(contract.published_at),]);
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
      await queryRun('UPDATE adapters SET active_draft_version_id=?,latest_published_version_id=? WHERE id=?', [active, latest, next]);
    }
    await appendAuditWith('project.imported',
      'project',
      projectId,
      { sourceFingerprint: contractChecksum(bundle), adapterCount: data.adapters.length },
      actorId,
    );
    return mapProject({
      ...(await queryGet('SELECT * FROM projects WHERE id=?', [projectId]) as Record<
        string,
        unknown
      >),
      adapter_count: data.adapters.length,
    });
  } catch (error) {
    throw error;
  } finally {
    }
}

export async function createSupportBundle(actorId = 'usr_local'): Promise<Record<string, unknown>> {
  try {
    const scalar = async (statement: string) =>
      Number(((await queryGet(statement, [])) as { count: number }).count);
    const schemaVersion = (
      await queryGet("SELECT value FROM system_state WHERE key='schema_version'", []) as
        { value: string } | undefined
    )?.value;
    const jobs = await queryAll('SELECT type,status,COUNT(*) count FROM jobs GROUP BY type,status ORDER BY type,status', []) as Array<{ type: string; status: string; count: number }>;
    const auditRows = await queryAll("SELECT row_number() over (order by created_at, id) as audit_sequence,* FROM audit_events WHERE organisation_id='org_local' ORDER BY created_at, id", []) as Record<string, unknown>[];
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
        projects: await scalar('SELECT COUNT(*) count FROM projects'),
        adapters: await scalar('SELECT COUNT(*) count FROM adapters'),
        contracts: await scalar('SELECT COUNT(*) count FROM contract_versions'),
        sources: await scalar('SELECT COUNT(*) count FROM source_artifacts'),
        executions: await scalar('SELECT COUNT(*) count FROM executions'),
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
    await appendAuditWith('support_bundle.exported', 'organisation', 'org_local', {}, actorId);
    return bundle;
  } finally {
    }
}

export async function createAdapter(
  projectId: string,
  input: { name: string; description?: string },
  actorId = 'usr_local',
): Promise<AdapterRecord | undefined> {
  const adapterId = id('adp');
  const draftId = id('ctv');
  const timestamp = now();
  try {
    if (!await queryGet('SELECT id FROM projects WHERE id=?', [projectId])) return undefined;
    // Insert adapter with NULL draft FK to avoid circular FK violation
    await queryRun(
      'INSERT INTO adapters(id,project_id,name,description,active_draft_version_id,created_at,updated_at) VALUES (?,?,?,?,NULL,?,?)',
      [adapterId, projectId, input.name, input.description ?? '', timestamp, timestamp],
    );
    // Insert the draft contract_version (FK to adapter now satisfied)
    await queryRun(
      "INSERT INTO contract_versions(id,adapter_id,status,contract_json,created_by,created_at) VALUES (?,?,'draft',?,?,?)",
      [
        draftId,
        adapterId,
        json({
          spec: 'morphism.contract.v1',
          metadata: { name: input.name, version: '0.1.0', status: 'draft' },
        }),
        actorId,
        timestamp,
      ],
    );
    // Now point adapter at the draft (FK now satisfied)
    await queryRun('UPDATE adapters SET active_draft_version_id=? WHERE id=?', [draftId, adapterId]);
    await appendAuditWith('adapter.created', 'adapter', adapterId, { projectId, name: input.name }, actorId);
    return mapAdapter(
      await queryGet('SELECT * FROM adapters WHERE id=?', [adapterId]) as Record<string, unknown>,
    );
  } catch (error) {
    throw error;
  }
}

export async function getAdapter(adapterId: string): Promise<
  | {
      adapter: AdapterRecord;
      project: ProjectRecord;
      sources: SourceArtifactRecord[];
      target: unknown;
      draft: unknown;
    }
  | undefined
> {
  try {
    const adapterRow = await queryGet('SELECT * FROM adapters WHERE id=?', [adapterId]) as
      Record<string, unknown> | undefined;
    if (!adapterRow) return undefined;
    const projectRow = await queryGet('SELECT p.*, (SELECT COUNT(*) FROM adapters a WHERE a.project_id=p.id) adapter_count FROM projects p WHERE id=?', [String(adapterRow.project_id)]) as Record<string, unknown>;
    const sources = await queryAll('SELECT * FROM source_artifacts WHERE adapter_id=? ORDER BY created_at DESC', [adapterId]) as Record<string, unknown>[];
    const draft = await queryGet('SELECT target_schema_id,contract_json FROM contract_versions WHERE id=?', [String(adapterRow.active_draft_version_id)]) as {
      target_schema_id: string | null;
      contract_json: string;
    };
    const target = draft.target_schema_id
      ? await queryGet('SELECT * FROM target_schemas WHERE id=?', [draft.target_schema_id])
      : null;
    return {
      adapter: mapAdapter(adapterRow),
      project: mapProject(projectRow),
      sources: sources.map(mapSource),
      target,
      draft: JSON.parse(draft.contract_json) as unknown,
    };
  } finally {
    }
}

export async function saveMappingDraft(
  adapterId: string,
  input: { mappings: unknown[]; ignoredSources: Array<{ name: string; reason?: string }> },
  actorId: string,
  precondition: {
    activeDraftVersionId: string;
    expectedDraftChecksum: string;
    expectedDecisionStateChecksum?: string;
  },
): Promise<unknown | undefined> {
  try {
    const row = await queryGet("SELECT cv.id,cv.contract_json,cv.target_schema_id FROM adapters a JOIN contract_versions cv ON cv.id=a.active_draft_version_id WHERE a.id=? AND cv.status IN ('draft','in_review')", [adapterId]) as
      | {
          id: string;
          contract_json: string;
          target_schema_id: string | null;
        }
      | undefined;
    if (!row) {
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
      return undefined;
    }
    const currentContractJson = row.contract_json;
    const draft = JSON.parse(currentContractJson) as Record<string, unknown>;
    if (
      precondition?.expectedDecisionStateChecksum !== undefined &&
      await decisionStateChecksumWith(row.id, draft) !==
        precondition.expectedDecisionStateChecksum
    ) {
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
    const update = await queryRun("UPDATE contract_versions SET contract_json=? WHERE id=? AND contract_json=? AND status IN ('draft','in_review') AND EXISTS (SELECT 1 FROM adapters WHERE id=? AND active_draft_version_id=?)", [json(draft), row.id, currentContractJson, adapterId, row.id]);
    if (update.changes !== 1) {
      return undefined;
    }
    const adapterUpdate = await queryRun('UPDATE adapters SET updated_at=? WHERE id=? AND active_draft_version_id=?', [timestamp, adapterId, row.id]);
    if (adapterUpdate.changes !== 1) {
      return undefined;
    }
    await appendAuditWith('mapping.draft_saved',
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
        await queryRun("INSERT INTO mapping_memory(id,organisation_id,target_schema_id,target_path,source_names_json,source_signature,transform_json,aliases_json,approvals,updated_at) VALUES (?,'org_local',?,?,?,?,?,?,1,?) ON CONFLICT(organisation_id,target_schema_id,target_path,source_signature) DO UPDATE SET transform_json=excluded.transform_json,aliases_json=excluded.aliases_json,approvals=mapping_memory.approvals+1,updated_at=excluded.updated_at", [id('mem'),
            row.target_schema_id,
            String(mapping.target),
            json(sources),
            signature,
            json(mapping.transform),
            json(aliases),
            timestamp,]);
      }
    }
    return draft;
  } catch (error) {
    try {
      } catch {
      /* no transaction */
    }
    throw error;
  } finally {
    }
}

export async function saveQualityConfig(
  adapterId: string,
  input: {
    failurePolicy: 'quarantine' | 'reject' | 'fail_job';
    validations: unknown[];
    reconciliation: unknown[];
    fixtures: unknown[];
    exceptions?: unknown[];
  },
): Promise<unknown | undefined> {
  try {
    const adapter = await queryGet('SELECT active_draft_version_id FROM adapters WHERE id=?', [adapterId]) as { active_draft_version_id: string } | undefined;
    if (!adapter) return undefined;
    const row = await queryGet('SELECT contract_json FROM contract_versions WHERE id=?', [adapter.active_draft_version_id]) as { contract_json: string };
    const draft = JSON.parse(row.contract_json) as Record<string, unknown>;
    draft.validations = input.validations;
    draft.reconciliation = input.reconciliation;
    draft.quality = {
      failure_policy: input.failurePolicy,
      fixtures: input.fixtures,
      reconciliation_exceptions: input.exceptions ?? [],
    };
    const timestamp = now();
    await queryRun('UPDATE contract_versions SET contract_json=? WHERE id=?', [json(draft), adapter.active_draft_version_id]);
    await queryRun('UPDATE adapters SET updated_at=? WHERE id=?', [timestamp, adapterId]);
    await appendAuditWith('quality.config_saved',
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
    return draft;
  } catch (error) {
    try {
      } catch {
      /* no transaction */
    }
    throw error;
  } finally {
    }
}

export async function listMappingMemory(adapterId: string): Promise<Array< {
  targetPath: string;
  sourceNames: string[];
  transform: unknown;
  aliases: string[];
  approvals: number;
}>> {
  try {
    const row = await queryGet('SELECT cv.target_schema_id FROM adapters a JOIN contract_versions cv ON cv.id=a.active_draft_version_id WHERE a.id=?', [adapterId]) as { target_schema_id: string | null } | undefined;
    if (!row?.target_schema_id) return [];
    return (
      await queryAll("SELECT * FROM mapping_memory WHERE organisation_id='org_local' AND target_schema_id=?", [row.target_schema_id]) as Record<string, unknown>[]
    ).map((item) => ({
      targetPath: String(item.target_path),
      sourceNames: JSON.parse(String(item.source_names_json)) as string[],
      transform: JSON.parse(String(item.transform_json)) as unknown,
      aliases: JSON.parse(String(item.aliases_json)) as string[],
      approvals: Number(item.approvals),
    }));
  } finally {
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
export async function saveAIProviderConfig(input: {
  id?: string;
  provider: string;
  model: string;
  endpoint?: string;
  encryptedSecret?: string;
  config: Record<string, unknown>;
}): Promise<AIProviderConfigRecord> {
  const configId = input.id ?? id('aicfg');
  const timestamp = now();
  try {
    await queryRun("INSERT INTO ai_provider_configs(id,organisation_id,provider,model,endpoint,encrypted_secret,config_json,created_at,updated_at) VALUES (?,'org_local',?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET provider=excluded.provider,model=excluded.model,endpoint=excluded.endpoint,encrypted_secret=COALESCE(excluded.encrypted_secret,ai_provider_configs.encrypted_secret),config_json=excluded.config_json,updated_at=excluded.updated_at", [configId,
        input.provider,
        input.model,
        input.endpoint ?? null,
        input.encryptedSecret ?? null,
        json(input.config),
        timestamp,
        timestamp,]);
    await appendAuditWith('provider_config.changed', 'ai_provider_config', configId, {
      provider: input.provider,
      model: input.model,
      endpointHost: input.endpoint ? new URL(input.endpoint).host : null,
      secretChanged: Boolean(input.encryptedSecret),
    });
    return mapProvider(
      await queryGet('SELECT * FROM ai_provider_configs WHERE id=?', [configId]) as Record<
        string,
        unknown
      >,
    );
  } finally {
    }
}
export async function listAIProviderConfigs(): Promise<AIProviderConfigRecord[]> {
  try {
    return (
      await queryAll("SELECT * FROM ai_provider_configs WHERE organisation_id='org_local' ORDER BY updated_at DESC", []) as Record<string, unknown>[]
    ).map(mapProvider);
  } finally {
    }
}
export async function getAIProviderConfig(configId: string): Promise<AIProviderConfigRecord | undefined> {
  try {
    const row = await queryGet("SELECT * FROM ai_provider_configs WHERE id=? AND organisation_id='org_local'", [configId]) as Record<string, unknown> | undefined;
    return row ? mapProvider(row) : undefined;
  } finally {
    }
}
export async function clearAIProviderEncryptedSecret(configId: string): Promise<void> {
  try {
    await queryRun("UPDATE ai_provider_configs SET encrypted_secret=NULL,updated_at=? WHERE id=? AND organisation_id='org_local'", [now(), configId]);
  } finally {
    }
}
export async function deleteAIProviderConfig(configId: string): Promise<boolean> {
  try {
    const result = await queryRun("DELETE FROM ai_provider_configs WHERE id=? AND organisation_id='org_local'", [configId]);
    if (result.changes)
      await appendAuditWith('provider_config.deleted', 'ai_provider_config', configId, {});
    return Boolean(result.changes);
  } finally {
    }
}
export async function createAIAnalysisTask(input: {
  adapterId: string;
  providerConfigId: string;
  previewFingerprint: string;
  exclusions: Record<string, unknown>;
  traceId: string;
  createdBy?: string;
}): Promise<AIAnalysisTaskRecord> {
  const taskId = id('aitask');
  const timestamp = now();
  try {
    await queryRun("INSERT INTO ai_analysis_tasks(id,adapter_id,provider_config_id,preview_fingerprint,exclusions_json,status,stage,attempt_count,trace_id,created_by,created_at,updated_at) VALUES (?,?,?,?,?,'queued','queued',0,?,?,?,?)", [taskId,
        input.adapterId,
        input.providerConfigId,
        input.previewFingerprint,
        json(input.exclusions),
        input.traceId,
        input.createdBy ?? 'usr_local',
        timestamp,
        timestamp,]);
    await appendAuditWith('ai_analysis.queued', 'ai_analysis_task', taskId, {
      adapterId: input.adapterId,
      providerConfigId: input.providerConfigId,
      contextFingerprint: input.previewFingerprint,
      traceId: input.traceId,
    }, input.createdBy ?? 'usr_local');
    return mapAIAnalysisTask(
      await queryGet('SELECT * FROM ai_analysis_tasks WHERE id=?', [taskId]) as Record<string, unknown>,
    );
  } finally {
    }
}
export async function getAIAnalysisTask(taskId: string): Promise<AIAnalysisTaskRecord | undefined> {
  try {
    const row = await queryGet('SELECT * FROM ai_analysis_tasks WHERE id=?', [taskId]) as
      | Record<string, unknown>
      | undefined;
    return row ? mapAIAnalysisTask(row) : undefined;
  } finally {
    }
}
export async function findActiveAIAnalysisTask(input: {
  adapterId: string;
  providerConfigId: string;
  previewFingerprint: string;
}): Promise<AIAnalysisTaskRecord | undefined> {
  try {
    const row = await queryGet("SELECT * FROM ai_analysis_tasks WHERE adapter_id=? AND provider_config_id=? AND preview_fingerprint=? AND status IN ('queued','preparing_context','analyzing','retrying') ORDER BY created_at DESC LIMIT 1", [input.adapterId, input.providerConfigId, input.previewFingerprint]) as
      | Record<string, unknown>
      | undefined;
    return row ? mapAIAnalysisTask(row) : undefined;
  } finally {
    }
}
export async function updateAIAnalysisTask(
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
): Promise<AIAnalysisTaskRecord | undefined> {
  try {
    const existing = await queryGet('SELECT * FROM ai_analysis_tasks WHERE id=?', [taskId]) as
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
    await queryRun('UPDATE ai_analysis_tasks SET status=?,stage=?,attempt_count=?,retry_at=?,failure_code=?,failure_message=?,result_json=?,updated_at=?,completed_at=? WHERE id=?', [values.status,
        values.stage,
        values.attemptCount,
        values.retryAt,
        values.failureCode,
        values.failureMessage,
        values.resultJson,
        values.updatedAt,
        values.completedAt,
        taskId,]);
    await appendAuditWith(`ai_analysis.${values.status}`, 'ai_analysis_task', taskId, {
      stage: values.stage,
      attemptCount: values.attemptCount,
      failureCode: values.failureCode ?? null,
    });
    return mapAIAnalysisTask(
      await queryGet('SELECT * FROM ai_analysis_tasks WHERE id=?', [taskId]) as Record<string, unknown>,
    );
  } finally {
    }
}
export async function cancelAIAnalysisTask(taskId: string): Promise<AIAnalysisTaskRecord | undefined> {
  const existing = await getAIAnalysisTask(taskId);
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
export async function failUnfinishedAIAnalysisTasksOnRestart(): Promise<number> {
  try {
    const timestamp = now();
    let result;
    try {
      result = await queryRun("UPDATE ai_analysis_tasks SET status='failed',stage='failed',retry_at=NULL,failure_code='API_RESTARTED',failure_message='AI analysis was interrupted because the API restarted.',completed_at=?,updated_at=? WHERE status IN ('queued','preparing_context','analyzing','retrying')", [timestamp, timestamp]);
    } catch (error) {
      // A health/OpenAPI-only API instance can be constructed before initial
      // migration. It has no task table to recover yet.
      if (error instanceof Error && /no such table: ai_analysis_tasks/.test(error.message)) return 0;
      throw error;
    }
    if (result.changes)
      await appendAuditWith('ai_analysis.failed_after_restart', 'organisation', 'org_local', {
        count: Number(result.changes),
        failureCode: 'API_RESTARTED',
      });
    return Number(result.changes);
  } finally {
    }
}
export async function createAICall(input: {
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
}): Promise<string> {
  const callId = id('aicall');
  try {
    await queryRun("INSERT INTO ai_calls(id,organisation_id,project_id,provider_config_id,task,prompt_template_version,context_fingerprint,response_fingerprint,token_estimate,cost_estimate,status,metadata_json,created_by,created_at) VALUES (?,'org_local',?,?,?,?,?,?,?,?,?,?,'usr_local',?)", [callId,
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
        now(),]);
    await appendAuditWith(`ai.${input.status}`, 'ai_call', callId, {
      projectId: input.projectId,
      providerConfigId: input.providerConfigId,
      task: input.task,
      contextFingerprint: input.contextFingerprint,
      responseFingerprint: input.responseFingerprint ?? null,
    });
    return callId;
  } finally {
    }
}
export async function finishAICall(
  callId: string,
  input: {
    status: 'received' | 'failed';
    responseFingerprint?: string;
    metadata: Record<string, unknown>;
  },
): Promise<void> {
  try {
    await queryRun('UPDATE ai_calls SET status=?,response_fingerprint=?,metadata_json=? WHERE id=?', [input.status, input.responseFingerprint ?? null, json(input.metadata), callId]);
    await appendAuditWith(`ai.${input.status}`, 'ai_call', callId, {
      responseFingerprint: input.responseFingerprint ?? null,
      ...input.metadata,
    });
  } finally {
    }
}
export async function listAICalls(): Promise<Array<Record<string, unknown>>> {
  try {
    return await queryAll("SELECT id,project_id,provider_config_id,task,prompt_template_version,context_fingerprint,response_fingerprint,token_estimate,cost_estimate,status,metadata_json,created_at FROM ai_calls WHERE organisation_id='org_local' ORDER BY created_at DESC", []) as Record<string, unknown>[];
  } finally {
    }
}
export async function deleteAIHistory(): Promise<number> {
  try {
    const result = await queryRun("DELETE FROM ai_calls WHERE organisation_id='org_local'", []);
    await appendAuditWith('ai.history_deleted', 'organisation', 'org_local', {
      deleted: Number(result.changes),
    });
    return Number(result.changes);
  } finally {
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

export async function createSourceArtifact(input: {
  adapterId: string;
  filename: string;
  format: string;
  checksum: string;
  sizeBytes: number;
  selectedSheet?: string;
  retain: boolean;
  tempPath: string;
  mimeType: string;
}): Promise<SourceArtifactRecord> {
  const sourceId = id('src');
  const jobId = id('job');
  const timestamp = now();
  try {
    await queryRun("INSERT INTO source_artifacts(id,adapter_id,filename,format,checksum,size_bytes,selected_sheet,retention_mode,status,created_by,created_at,expires_at) VALUES (?,?,?,?,?,?,?, ?,'pending','usr_local',?,?)", [sourceId,
        input.adapterId,
        input.filename,
        input.format,
        input.checksum,
        input.sizeBytes,
        input.selectedSheet ?? null,
        input.retain ? 'encrypted' : 'temporary',
        timestamp,
        new Date(Date.now() + 86_400_000).toISOString(),]);
    await queryRun("INSERT INTO jobs(id,type,status,payload,progress,trace_id,created_at,updated_at) VALUES (?,'profile_source','queued',?,0,?,?,?)", [jobId,
        json({
          sourceId,
          tempPath: input.tempPath,
          mimeType: input.mimeType,
          selectedSheet: input.selectedSheet,
          retain: input.retain,
        }),
        id('trc'),
        timestamp,
        timestamp,]);
    await appendAuditWith('source.uploaded', 'source_artifact', sourceId, {
      filename: input.filename,
      sizeBytes: input.sizeBytes,
      retention: input.retain ? 'encrypted' : 'temporary',
    });
    return mapSource(
      await queryGet('SELECT * FROM source_artifacts WHERE id=?', [sourceId]) as Record<
        string,
        unknown
      >,
    );
  } catch (error) {
    throw error;
  } finally {
    }
}

export async function getSourceArtifact(sourceId: string): Promise<SourceArtifactRecord | undefined> {
  try {
    const row = await queryGet('SELECT * FROM source_artifacts WHERE id=?', [sourceId]) as
      Record<string, unknown> | undefined;
    return row ? mapSource(row) : undefined;
  } finally {
    }
}

export async function updateSourceField(
  sourceId: string,
  fieldName: string,
  patch: {
    inferredType?: string;
    sensitiveKinds?: string[];
    description?: string;
    neverShareable?: boolean;
  },
): Promise<SourceArtifactRecord | undefined> {
  try {
    const row = await queryGet('SELECT * FROM source_artifacts WHERE id=?', [sourceId]) as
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
    await queryRun('UPDATE source_artifacts SET profile_json=? WHERE id=?', [json(profile), sourceId]);
    await appendAuditWith('source.field_override', 'source_artifact', sourceId, {
      fieldName,
      changed: Object.keys(patch),
    });
    return mapSource(
      await queryGet('SELECT * FROM source_artifacts WHERE id=?', [sourceId]) as Record<
        string,
        unknown
      >,
    );
  } finally {
    }
}

export async function attachTargetSchema(
  adapterId: string,
  input: { name: string; schema: unknown },
): Promise<Record<string, unknown> | undefined> {
  const targetId = id('tgt');
  const timestamp = now();
  const schemaJson = json(input.schema);
  const checksum = `sha256:${createHash('sha256').update(schemaJson).digest('hex')}`;
  try {
    const adapter = await queryGet('SELECT active_draft_version_id FROM adapters WHERE id=?', [adapterId]) as { active_draft_version_id: string } | undefined;
    if (!adapter) return undefined;
    const versionRow = await queryGet("SELECT COALESCE(MAX(version),0)+1 version FROM target_schemas WHERE organisation_id='org_local' AND name=?", [input.name]) as { version: number };
    await queryRun("INSERT INTO target_schemas(id,organisation_id,name,version,schema_json,checksum,created_by,created_at) VALUES (?,'org_local',?,?,?,?,'usr_local',?)", [targetId, input.name, versionRow.version, schemaJson, checksum, timestamp]);
    await queryRun('UPDATE contract_versions SET target_schema_id=? WHERE id=?', [targetId, adapter.active_draft_version_id]);
    await appendAuditWith('target_schema.created', 'target_schema', targetId, {
      adapterId,
      name: input.name,
      version: versionRow.version,
    });
    return await queryGet('SELECT * FROM target_schemas WHERE id=?', [targetId]) as Record<
      string,
      unknown
    >;
  } catch (error) {
    throw error;
  } finally {
    }
}

export async function getWorkspaceSettings(): Promise< {
  id: string;
  name: string;
  mode: 'personal' | 'team';
  policy: { approval: ApprovalPolicy };
}> {
  try {
    const row = await queryGet("SELECT * FROM organisations WHERE id='org_local'", []) as Record<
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
    }
}

export async function saveWorkspaceSettings(input: {
  name: string;
  mode: 'personal' | 'team';
  approval: ApprovalPolicy;
  actorId?: string;
}): Promise<ReturnType<typeof getWorkspaceSettings>> {
  try {
    if (input.mode === 'team') {
      const owner = await queryGet("SELECT COUNT(*) count FROM memberships m JOIN users u ON u.id=m.user_id WHERE m.organisation_id='org_local' AND m.role='owner' AND u.status='active' AND u.password_hash IS NOT NULL AND u.password_hash<>''", []) as { count: number };
      if (!owner.count) throw new Error('Team mode requires at least one owner with a password.');
    }
    await queryRun("UPDATE organisations SET name=?,mode=?,policy_json=?,updated_at=? WHERE id='org_local'", [input.name, input.mode, json({ approval: input.approval }), now()]);
    await appendAuditWith('security_policy.changed',
      'organisation',
      'org_local',
      { mode: input.mode, approval: input.approval },
      input.actorId,
    );
  } finally {
    }
  return await getWorkspaceSettings();
}

export async function listWorkspaceMembers(): Promise<WorkspaceActor[]> {
  try {
    return (
      await queryAll("SELECT u.id,u.email,u.display_name,m.role,m.raw_data_access FROM memberships m JOIN users u ON u.id=m.user_id WHERE m.organisation_id='org_local' AND u.status='active' ORDER BY u.created_at", []) as Record<string, unknown>[]
    ).map(mapActor);
  } finally {
    }
}

export async function saveWorkspaceMember(input: {
  email: string;
  displayName: string;
  passwordHash: string;
  role: WorkspaceRole;
  rawDataAccess: boolean;
  actorId: string;
}): Promise<WorkspaceActor> {
  const userId = id('usr');
  const timestamp = now();
  try {
    await queryRun("INSERT INTO users(id,email,password_hash,display_name,status,created_at) VALUES (?,?,?,?, 'active',?) ON CONFLICT(email) DO UPDATE SET password_hash=excluded.password_hash,display_name=excluded.display_name,status='active'", [userId, input.email.toLowerCase(), input.passwordHash, input.displayName, timestamp]);
    const user = await queryGet('SELECT id FROM users WHERE email=?', [input.email.toLowerCase()]) as {
      id: string;
    };
    await queryRun("INSERT INTO memberships(organisation_id,user_id,role,raw_data_access,created_at) VALUES ('org_local',?,?,?,?) ON CONFLICT(organisation_id,user_id) DO UPDATE SET role=excluded.role,raw_data_access=excluded.raw_data_access", [user.id, input.role, input.rawDataAccess ? 1 : 0, timestamp]);
    await appendAuditWith('permission.changed',
      'user',
      user.id,
      { role: input.role, rawDataAccess: input.rawDataAccess },
      input.actorId,
    );
    return mapActor(
      await queryGet("SELECT u.id,u.email,u.display_name,m.role,m.raw_data_access FROM memberships m JOIN users u ON u.id=m.user_id WHERE m.organisation_id='org_local' AND u.id=?", [user.id]) as Record<string, unknown>,
    );
  } catch (error) {
    throw error;
  } finally {
    }
}

export async function getUserForLogin(
  email: string,
): Promise<(WorkspaceActor & { passwordHash: string }) | undefined> {
  try {
    const row = await queryGet("SELECT u.id,u.email,u.display_name,u.password_hash,m.role,m.raw_data_access FROM memberships m JOIN users u ON u.id=m.user_id WHERE m.organisation_id='org_local' AND u.email=? AND u.status='active'", [email.toLowerCase()]) as Record<string, unknown> | undefined;
    return row ? { ...mapActor(row), passwordHash: String(row.password_hash ?? '') } : undefined;
  } finally {
    }
}

export async function createAuthSession(userId: string, tokenHash: string, expiresAt: string): Promise<string> {
  const sessionId = id('ses');
  const timestamp = now();
  try {
    await queryRun('INSERT INTO auth_sessions(id,user_id,token_hash,expires_at,created_at,last_seen_at) VALUES (?,?,?,?,?,?)', [sessionId, userId, tokenHash, expiresAt, timestamp, timestamp]);
    await appendAuditWith('auth.login', 'user', userId, { sessionId }, userId);
    return sessionId;
  } finally {
    }
}

export async function actorForSession(tokenHash: string): Promise<WorkspaceActor | undefined> {
  try {
    const row = await queryGet("SELECT u.id,u.email,u.display_name,m.role,m.raw_data_access,s.id session_id FROM auth_sessions s JOIN users u ON u.id=s.user_id JOIN memberships m ON m.user_id=u.id AND m.organisation_id='org_local' WHERE s.token_hash=? AND s.expires_at>? AND u.status='active'", [tokenHash, now()]) as Record<string, unknown> | undefined;
    if (!row) return undefined;
    await queryRun('UPDATE auth_sessions SET last_seen_at=? WHERE id=?', [now(), String(row.session_id)]);
    return mapActor(row);
  } finally {
    }
}

export async function deleteAuthSession(tokenHash: string): Promise<boolean> {
  try {
    const row = await queryGet('SELECT id,user_id FROM auth_sessions WHERE token_hash=?', [tokenHash]) as { id: string; user_id: string } | undefined;
    if (!row) return false;
    await queryRun('DELETE FROM auth_sessions WHERE id=?', [row.id]);
    await appendAuditWith('auth.logout', 'user', row.user_id, { sessionId: row.id }, row.user_id);
    return true;
  } finally {
    }
}

export async function attachSourceToDraft(adapterId: string, sourceId: string): Promise<boolean> {
  try {
    const result = await queryRun('UPDATE contract_versions SET source_artifact_id=? WHERE id=(SELECT active_draft_version_id FROM adapters WHERE id=?)', [sourceId, adapterId]);
    return Boolean(result.changes);
  } finally {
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

export async function getContractVersion(contractId: string): Promise<ContractVersionRecord | undefined> {
  try {
    const row = await queryGet('SELECT * FROM contract_versions WHERE id=?', [contractId]) as
      Record<string, unknown> | undefined;
    return row ? mapContractVersion(row) : undefined;
  } finally {
    }
}

export async function listContractVersions(adapterId: string): Promise<ContractVersionRecord[]> {
  try {
    return (
      await queryAll("SELECT * FROM contract_versions WHERE adapter_id=? ORDER BY CASE WHEN status='draft' THEN 0 ELSE 1 END,published_at DESC,created_at DESC", [adapterId]) as Record<string, unknown>[]
    ).map(mapContractVersion);
  } finally {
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

export async function requestContractApproval(contractId: string, actorId: string): Promise<boolean> {
  try {
    const result = await queryRun("UPDATE contract_versions SET status='in_review' WHERE id=? AND status='draft'", [contractId]);
    if (result.changes)
      await appendAuditWith('approval.requested', 'contract_version', contractId, {}, actorId);
    return Boolean(result.changes);
  } finally {
    }
}

export async function recordContractApproval(input: {
  contractId: string;
  actorId: string;
  actorRole: WorkspaceRole;
  decision: 'approved' | 'rejected';
  comment: string;
  contractChecksum: string;
  selfApproval: boolean;
}): Promise<ApprovalRecord> {
  const approvalId = id('apr');
  const timestamp = now();
  try {
    await queryRun('INSERT INTO approvals(id,contract_version_id,actor_id,actor_role,decision,comment,contract_checksum,self_approval,created_at) VALUES (?,?,?,?,?,?,?,?,?)', [approvalId,
        input.contractId,
        input.actorId,
        input.actorRole,
        input.decision,
        input.comment,
        input.contractChecksum,
        input.selfApproval ? 1 : 0,
        timestamp,]);
    await appendAuditWith(`approval.${input.decision}`,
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
    }
}

export async function listContractApprovals(contractId: string): Promise<ApprovalRecord[]> {
  try {
    return (
      await queryAll('SELECT * FROM approvals WHERE contract_version_id=? ORDER BY created_at,id', [contractId]) as Record<string, unknown>[]
    ).map(mapApproval);
  } finally {
    }
}

export async function publishContractVersion(input: {
  contractId: string;
  semanticVersion: string;
  contract: Record<string, unknown>;
  actorId: string;
  expectedDraftChecksum: string;
}): Promise< { published: ContractVersionRecord; draft: ContractVersionRecord } | undefined> {
  const draftId = id('ctv');
  const timestamp = now();
  const checksum = contractChecksum(input.contract);
  try {
    const current = await queryGet('SELECT cv.*,a.active_draft_version_id FROM contract_versions cv JOIN adapters a ON a.id=cv.adapter_id WHERE cv.id=?', [input.contractId]) as Record<string, unknown> | undefined;
    if (!current || !['draft', 'in_review'].includes(String(current.status))) {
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
    const publication = await queryRun("UPDATE contract_versions SET semantic_version=?,status='published',contract_json=?,checksum=?,published_at=? WHERE id=? AND contract_json=? AND status IN ('draft','in_review') AND EXISTS (SELECT 1 FROM adapters WHERE id=? AND active_draft_version_id=?)", [input.semanticVersion,
        canonicalJson(input.contract),
        checksum,
        timestamp,
        input.contractId,
        currentContractJson,
        adapterId,
        input.contractId,]);
    if (publication.changes !== 1) {
      return undefined;
    }
    await queryRun("INSERT INTO contract_versions(id,adapter_id,status,contract_json,source_artifact_id,target_schema_id,created_by,created_at) VALUES (?,?,'draft',?,?,?,?,?)", [draftId,
        adapterId,
        canonicalJson(nextDraft),
        current.source_artifact_id === null ? null : String(current.source_artifact_id),
        current.target_schema_id === null ? null : String(current.target_schema_id),
        input.actorId,
        timestamp,]);
    const adapterUpdate = await queryRun('UPDATE adapters SET latest_published_version_id=?,active_draft_version_id=?,updated_at=? WHERE id=? AND active_draft_version_id=?', [input.contractId, draftId, timestamp, adapterId, input.contractId]);
    if (adapterUpdate.changes !== 1) {
      return undefined;
    }
    await appendAuditWith('contract.published',
      'contract_version',
      input.contractId,
      { semanticVersion: input.semanticVersion, checksum, nextDraftId: draftId },
      input.actorId,
    );
    const publishedRow = await queryGet('SELECT * FROM contract_versions WHERE id=?', [input.contractId]) as Record<string, unknown>;
    const draftRow = await queryGet('SELECT * FROM contract_versions WHERE id=?', [draftId]) as
      Record<string, unknown> | undefined;
    if (!draftRow) throw new Error('Publication did not create the next draft.');
    return { published: mapContractVersion(publishedRow), draft: mapContractVersion(draftRow) };
  } catch (error) {
    try {
      } catch {
      /* transaction already completed */
    }
    throw error;
  } finally {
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

export async function createClarification(input: {
  contractId: string;
  mappingRuleId?: string;
  question: string;
  reason: string;
  context: Record<string, unknown>;
  responseSchema: Record<string, unknown>;
  sensitivity: 'public' | 'internal' | 'restricted';
  actorId: string;
}): Promise<ClarificationRecord> {
  const itemId = id('clr');
  const timestamp = now();
  try {
    await queryRun("INSERT INTO clarification_items(id,contract_version_id,mapping_rule_id,question,reason,context_json,response_schema_json,sensitivity,status,created_by,created_at) VALUES (?,?,?,?,?,?,?,?,'open',?,?)", [itemId,
        input.contractId,
        input.mappingRuleId ?? null,
        input.question,
        input.reason,
        json(input.context),
        json(input.responseSchema),
        input.sensitivity,
        input.actorId,
        timestamp,]);
    await appendAuditWith('clarification.created',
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
      await queryGet('SELECT * FROM clarification_items WHERE id=?', [itemId]) as Record<
        string,
        unknown
      >,
    );
  } finally {
    }
}

export async function listClarifications(contractId: string): Promise<ClarificationRecord[]> {
  try {
    return (
      await queryAll('SELECT * FROM clarification_items WHERE contract_version_id=? ORDER BY created_at,id', [contractId]) as Record<string, unknown>[]
    ).map(mapClarification);
  } finally {
    }
}

export async function saveClarificationAnswers(
  contractId: string,
  answers: Array<{ id: string; answer: unknown; authorLabel: string; answeredAt: string }>,
  actorId: string,
  precondition: { expectedDecisionStateChecksum: string },
): Promise<ClarificationRecord[]> {
  try {
    const mutableDraft = await queryGet("SELECT cv.id,cv.contract_json FROM contract_versions cv JOIN adapters a ON a.id=cv.adapter_id WHERE cv.id=? AND a.active_draft_version_id=cv.id AND cv.status IN ('draft','in_review')", [contractId]) as { id: string; contract_json: string } | undefined;
    if (!mutableDraft) throw new Error(`Contract ${contractId} is not the active mutable draft.`);
    const currentDecisionStateChecksum = await decisionStateChecksumWith(contractId,
      JSON.parse(mutableDraft.contract_json) as Record<string, unknown>,
    );
    const expectedDecisionStateChecksum =
      precondition?.expectedDecisionStateChecksum ?? currentDecisionStateChecksum;
    if (currentDecisionStateChecksum !== expectedDecisionStateChecksum)
      throw new Error('The Integration decision state changed after review.');
    for (const answer of answers) {
      const result = await queryRun("UPDATE clarification_items SET answer_json=?,answered_by_label=?,answered_at=?,status='answered' WHERE id=? AND contract_version_id=? AND status='open' AND answered_at IS NULL", [json(answer.answer), answer.authorLabel, answer.answeredAt, answer.id, contractId]);
      if (!result.changes)
        throw new Error(
          `Clarification ${answer.id} is not an open clarification for this contract.`,
        );
      await appendAuditWith('clarification.imported',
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
      await queryAll('SELECT * FROM clarification_items WHERE contract_version_id=? ORDER BY created_at,id', [contractId]) as Record<string, unknown>[]
    ).map(mapClarification);
    return records;
  } catch (error) {
    try {
      } catch {
      /* transaction already completed */
    }
    throw error;
  } finally {
    }
}

export async function createDriftDraft(input: {
  publishedContractId: string;
  sourceArtifactId: string;
  report: unknown;
  actorId: string;
}): Promise<ContractVersionRecord | undefined> {
  const draftId = id('ctv');
  const timestamp = now();
  try {
    const published = await queryGet("SELECT * FROM contract_versions WHERE id=? AND status IN ('published','superseded')", [input.publishedContractId]) as Record<string, unknown> | undefined;
    if (!published) return undefined;
    const contract = JSON.parse(String(published.contract_json)) as Record<string, unknown>;
    const metadata = (contract.metadata ?? {}) as Record<string, unknown>;
    contract.metadata = { ...metadata, status: 'draft' };
    contract.approvals = { policy: 'self', records: [] };
    contract.drift = input.report;
    await queryRun("INSERT INTO contract_versions(id,adapter_id,status,contract_json,source_artifact_id,target_schema_id,created_by,created_at) VALUES (?,?,'draft',?,?,?,?,?)", [draftId,
        String(published.adapter_id),
        canonicalJson(contract),
        input.sourceArtifactId,
        published.target_schema_id === null ? null : String(published.target_schema_id),
        input.actorId,
        timestamp,]);
    await queryRun('UPDATE adapters SET active_draft_version_id=?,updated_at=? WHERE id=?', [draftId, timestamp, String(published.adapter_id)]);
    await appendAuditWith('drift.detected',
      'contract_version',
      draftId,
      {
        publishedContractId: input.publishedContractId,
        sourceArtifactId: input.sourceArtifactId,
        reportFingerprint: contractChecksum(input.report),
      },
      input.actorId,
    );
    return mapContractVersion(
      await queryGet('SELECT * FROM contract_versions WHERE id=?', [draftId]) as Record<
        string,
        unknown
      >,
    );
  } catch (error) {
    throw error;
  } finally {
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

export async function createExecution(input: {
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
}): Promise<ExecutionRecord | undefined> {
  const executionId = id('exe');
  const jobId = id('job');
  const traceId = id('trc');
  const timestamp = now();
  try {
    if (input.idempotencyKey) {
      const existing = await getExecutionByIdempotencyKeyWith(input.idempotencyKey);
      if (existing) return existing;
    }
    const contract = await queryGet('SELECT status FROM contract_versions WHERE id=?', [input.contractVersionId]) as { status: string } | undefined;
    if (!contract) return undefined;
    await queryRun("INSERT INTO jobs(id,type,status,payload,progress,trace_id,created_at,updated_at) VALUES (?,'execute_contract','queued',?,0,?,?,?)", [jobId,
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
        timestamp,]);
    await queryRun("INSERT INTO executions(id,contract_version_id,source_artifact_id,job_id,status,production,output_format,input_filename,idempotency_key,expires_at,trace_id,created_by,created_at) VALUES (?,?,?,?,'queued',?,?,?,?,?,?,?,?)", [executionId,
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
        timestamp,]);
    await appendAuditWith('execution.queued',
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
    return mapExecution(
      await queryGet('SELECT e.*,j.progress,j.cancellation_requested FROM executions e JOIN jobs j ON j.id=e.job_id WHERE e.id=?', [executionId]) as Record<string, unknown>,
    );
  } catch (error) {
    try {
      } catch {
      /* no transaction */
    }
    throw error;
  } finally {
    try {
      } catch {
      /* already closed */
    }
  }
}

export async function getExecutionByIdempotencyKey(key: string): Promise<ExecutionRecord | undefined> {
  try {
    return await getExecutionByIdempotencyKeyWith(key);
  } finally {
    }
}

async function getExecutionByIdempotencyKeyWith(key: string,
): Promise<ExecutionRecord | undefined> {
  const row = await queryGet('SELECT e.*,j.progress,j.cancellation_requested FROM executions e JOIN jobs j ON j.id=e.job_id WHERE e.idempotency_key=?', [key]) as Record<string, unknown> | undefined;
  return row ? mapExecution(row) : undefined;
}

export async function getExecution(executionId: string): Promise<ExecutionRecord | undefined> {
  try {
    const row = await queryGet('SELECT e.*,j.progress,j.cancellation_requested FROM executions e JOIN jobs j ON j.id=e.job_id WHERE e.id=?', [executionId]) as Record<string, unknown> | undefined;
    return row ? mapExecution(row) : undefined;
  } finally {
    }
}
export async function listExecutions(limit = 100): Promise<ExecutionRecord[]> {
  try {
    return (
      await queryAll('SELECT e.*,j.progress,j.cancellation_requested FROM executions e JOIN jobs j ON j.id=e.job_id ORDER BY e.created_at DESC LIMIT ?', [Math.min(500, Math.max(1, limit))]) as Record<string, unknown>[]
    ).map(mapExecution);
  } finally {
    }
}
export async function cancelExecution(executionId: string, actorId: string): Promise<boolean> {
  try {
    const result = await queryRun("UPDATE jobs SET cancellation_requested=1,updated_at=? WHERE id=(SELECT job_id FROM executions WHERE id=?) AND status IN ('queued','running')", [now(), executionId]);
    if (result.changes)
      await appendAuditWith('execution.cancel_requested', 'execution', executionId, {}, actorId);
    return Boolean(result.changes);
  } finally {
    }
}
export async function executionArtifactPaths(executionId: string): Promise<string[] | undefined> {
  const record = await getExecution(executionId);
  if (!record) return undefined;
  return [
    record.outputPath,
    record.reportJsonPath,
    record.reportHtmlPath,
    record.lineagePath,
    record.rejectedPath,
  ].filter((item): item is string => Boolean(item));
}
export async function deleteExecution(executionId: string, actorId: string): Promise<boolean> {
  try {
    const existing = await queryGet('SELECT job_id FROM executions WHERE id=?', [executionId]) as
      { job_id: string } | undefined;
    if (!existing) {
      return false;
    }
    const result = await queryRun('DELETE FROM executions WHERE id=?', [executionId]);
    await queryRun('DELETE FROM jobs WHERE id=?', [existing.job_id]);
    await appendAuditWith('execution.deleted',
      'execution',
      executionId,
      { artifactsDeleted: true },
      actorId,
    );
    return Boolean(result.changes);
  } catch (error) {
    throw error;
  } finally {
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

export async function listAuditEvents(
  input: {
    action?: string;
    subjectId?: string;
    limit?: number;
    before?: string;
  } = {},
): Promise< { events: AuditRecord[]; chainValid: boolean }> {
  try {
    const all = await queryAll("SELECT row_number() over (order by created_at, id) as audit_sequence,* FROM audit_events WHERE organisation_id='org_local' ORDER BY created_at, id", []) as Record<string, unknown>[];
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
    }
}

export async function appendAudit(
  action: string,
  subjectType: string,
  subjectId: string,
  metadata: unknown,
  actorId: string,
): Promise<void> {
  try {
    await appendAuditWith(action, subjectType, subjectId, metadata, actorId);
  } finally {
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

export async function appendAuditWith(action: string,
  subjectType: string,
  subjectId: string,
  metadata: unknown,
  actorId = 'usr_local',
): Promise<void> {
  const previous = await queryGet("SELECT event_hash FROM audit_events WHERE organisation_id='org_local' ORDER BY created_at DESC, id DESC LIMIT 1", []) as { event_hash: string } | undefined;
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
  await queryRun("INSERT INTO audit_events(id,organisation_id,actor_id,action,subject_type,subject_id,metadata_json,previous_hash,event_hash,created_at) VALUES (?,'org_local',?,?,?,?,?,?,?,?)", [eventId,
      actorId,
      action,
      subjectType,
      subjectId,
      metadataJson,
      previous?.event_hash ?? null,
      hash,
      timestamp,]);
}
