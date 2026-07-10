import { createHash, randomUUID } from 'node:crypto';

import { openDatabase } from './index.js';

const id = (prefix: string) => `${prefix}_${randomUUID().replaceAll('-', '')}`;
const now = () => new Date().toISOString();
const json = (value: unknown) => JSON.stringify(value);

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
      | Record<string, unknown>
      | undefined;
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

export function createAdapter(
  projectId: string,
  input: { name: string; description?: string },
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
        "INSERT INTO contract_versions(id,adapter_id,status,contract_json,created_by,created_at) VALUES (?,? ,'draft',?,'usr_local',?)",
      )
      .run(
        draftId,
        adapterId,
        json({
          spec: 'morphism.contract.v1',
          metadata: { name: input.name, version: '0.1.0', status: 'draft' },
        }),
        timestamp,
      );
    appendAuditWith(sqlite, 'adapter.created', 'adapter', adapterId, {
      projectId,
      name: input.name,
    });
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
      | Record<string, unknown>
      | undefined;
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
): unknown | undefined {
  const { sqlite } = openDatabase();
  try {
    const adapter = sqlite
      .prepare('SELECT active_draft_version_id FROM adapters WHERE id=?')
      .get(adapterId) as { active_draft_version_id: string } | undefined;
    if (!adapter) return undefined;
    const row = sqlite
      .prepare('SELECT contract_json,target_schema_id FROM contract_versions WHERE id=?')
      .get(adapter.active_draft_version_id) as {
      contract_json: string;
      target_schema_id: string | null;
    };
    const draft = JSON.parse(row.contract_json) as Record<string, unknown>;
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
    sqlite.exec('BEGIN IMMEDIATE');
    sqlite
      .prepare('UPDATE contract_versions SET contract_json=? WHERE id=?')
      .run(json(draft), adapter.active_draft_version_id);
    sqlite.prepare('UPDATE adapters SET updated_at=? WHERE id=?').run(timestamp, adapterId);
    appendAuditWith(
      sqlite,
      'mapping.draft_saved',
      'contract_version',
      adapter.active_draft_version_id,
      { adapterId, mappingCount: input.mappings.length, ignoredCount: input.ignoredSources.length },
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
    draft.quality = { failurePolicy: input.failurePolicy, fixtures: input.fixtures };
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
      | Record<string, unknown>
      | undefined;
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
      | Record<string, unknown>
      | undefined;
    if (!row || !row.profile_json) return undefined;
    const profile = JSON.parse(String(row.profile_json)) as {
      fields: Array<Record<string, unknown>>;
    };
    const field = profile.fields.find((item) => item.name === fieldName);
    if (!field) return undefined;
    Object.assign(field, patch);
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

function appendAuditWith(
  sqlite: ReturnType<typeof openDatabase>['sqlite'],
  action: string,
  subjectType: string,
  subjectId: string,
  metadata: unknown,
): void {
  const previous = sqlite
    .prepare(
      "SELECT event_hash FROM audit_events WHERE organisation_id='org_local' ORDER BY created_at DESC,id DESC LIMIT 1",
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
      "INSERT INTO audit_events(id,organisation_id,actor_id,action,subject_type,subject_id,metadata_json,previous_hash,event_hash,created_at) VALUES (?,'org_local','usr_local',?,?,?,?,?,?,?)",
    )
    .run(
      eventId,
      action,
      subjectType,
      subjectId,
      metadataJson,
      previous?.event_hash ?? null,
      hash,
      timestamp,
    );
}
