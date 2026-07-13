import { apiRequest } from '@/features/shared/api/client';

export type SourceContractArtifact = {
  id: string;
  filename: string;
  status: 'pending' | 'ready' | 'failed';
  rowCount: number | null;
  fieldCount: number | null;
  failureCount: number | null;
  sensitiveFieldCount: number | null;
  selectedSheet: string | null;
  retentionMode: string;
  error: { message: string } | null;
};

type LegacySource = {
  id: string;
  filename: string;
  status: SourceContractArtifact['status'];
  rowCount?: number | null;
  fieldCount?: number | null;
  selectedSheet?: string | null;
  retentionMode: string;
  profile?: {
    rowCount: number;
    fieldCount: number;
    failingRows: unknown[];
    fields: Array<{ sensitiveKinds?: unknown[] }>;
  } | null;
  error?: { message?: string } | null;
};

function presentSource(value: unknown): SourceContractArtifact {
  const source = value as LegacySource;
  return {
    id: source.id,
    filename: source.filename,
    status: source.status,
    rowCount: source.profile?.rowCount ?? source.rowCount ?? null,
    fieldCount: source.profile?.fieldCount ?? source.fieldCount ?? null,
    failureCount: source.profile?.failingRows.length ?? null,
    sensitiveFieldCount:
      source.profile?.fields.filter((field) => (field.sensitiveKinds?.length ?? 0) > 0).length ?? null,
    selectedSheet: source.selectedSheet ?? null,
    retentionMode: source.retentionMode,
    error: source.error?.message ? { message: source.error.message } : null,
  };
}

export const contractApi = {
  upload(
    integrationId: string,
    formData: FormData,
    options: { retain: boolean; selectedSheet?: string },
  ): Promise<SourceContractArtifact> {
    const query = new URLSearchParams({ retain: String(options.retain) });
    if (options.selectedSheet) query.set('selectedSheet', options.selectedSheet);
    return apiRequest(`/adapters/${encodeURIComponent(integrationId)}/sources?${query}`, {
      method: 'POST',
      body: formData,
      parse: presentSource,
    });
  },
  get(sourceId: string): Promise<SourceContractArtifact> {
    return apiRequest(`/sources/${encodeURIComponent(sourceId)}`, { parse: presentSource });
  },
};

export type SchemaMode = 'json_schema' | 'sample' | 'visual';
export type ContractField = {
  path: string;
  type: string;
  required: boolean;
  nullable: boolean;
};
export type NormalizedSchema = { schema: Record<string, unknown>; fields: ContractField[] };
export type SavedSchema = { targetSchemaId: string; fieldCount: number; version: number };

export const schemaApi = {
  normalize(mode: SchemaMode, value: unknown): Promise<NormalizedSchema> {
    return apiRequest('/target-schema/normalize', {
      method: 'POST',
      body: { mode, value },
      parse: (result) => result as NormalizedSchema,
    });
  },
  async save(
    integrationId: string,
    input: { name: string; mode: SchemaMode; value: unknown },
  ): Promise<SavedSchema> {
    const result = await apiRequest<{
      target: { id?: string; version?: number };
      fields: ContractField[];
    }>(`/adapters/${encodeURIComponent(integrationId)}/target-schema`, {
      method: 'POST',
      body: input,
    });
    return {
      targetSchemaId: result.target.id ?? 'active-target',
      version: result.target.version ?? 1,
      fieldCount: result.fields.length,
    };
  },
};
