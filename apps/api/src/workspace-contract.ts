import { contractSchema, type Contract } from '@morphism/contract';
import type { getAdapter } from '@morphism/database';
import type { QualityConfig } from '@morphism/pipeline';
import { importJsonSchema } from '@morphism/schema';

export function qualityConfigFromDraft(draftValue: unknown): QualityConfig {
  const draft = (draftValue ?? {}) as Record<string, unknown>;
  const quality = (draft.quality ?? {}) as Record<string, unknown>;
  return {
    failurePolicy:
      quality.failure_policy === 'reject' || quality.failure_policy === 'fail_job'
        ? quality.failure_policy
        : quality.failurePolicy === 'reject' || quality.failurePolicy === 'fail_job'
          ? quality.failurePolicy
          : 'quarantine',
    validations: Array.isArray(draft.validations)
      ? (draft.validations as QualityConfig['validations'])
      : [],
    reconciliation: Array.isArray(draft.reconciliation)
      ? (draft.reconciliation as QualityConfig['reconciliation'])
      : [],
    fixtures: Array.isArray(quality.fixtures)
      ? (quality.fixtures as QualityConfig['fixtures'])
      : [],
    exceptions: Array.isArray(quality.reconciliation_exceptions)
      ? (quality.reconciliation_exceptions as NonNullable<QualityConfig['exceptions']>)
      : [],
  };
}

export function contractForWorkspace(
  workspace: NonNullable<ReturnType<typeof getAdapter>>,
): Contract {
  const draft = workspace.draft as Partial<Contract> & { mappings?: Contract['mappings'] };
  const profile = workspace.sources.find((item) => item.status === 'ready' && item.profile)
    ?.profile as
    { fingerprint?: string; fields?: Array<{ name: string; inferredType: string }> } | undefined;
  const target = workspace.target as { checksum?: string; schema_json?: string } | null;
  const targetFields = target?.schema_json
    ? importJsonSchema(JSON.parse(target.schema_json)).fields
    : [];
  const quality = qualityConfigFromDraft(workspace.draft);
  const value: Contract = {
    spec: 'morphism.contract.v1',
    metadata: {
      name: draft.metadata?.name ?? workspace.adapter.name,
      version: draft.metadata?.version ?? '0.1.0',
      status: draft.metadata?.status ?? 'draft',
      ...(draft.metadata?.description ? { description: draft.metadata.description } : {}),
    },
    source: {
      format: (workspace.sources[0]?.format ?? 'json') as Contract['source']['format'],
      fingerprint: profile?.fingerprint ?? 'sha256:unprofiled',
      fields: Object.fromEntries(
        (profile?.fields ?? []).map((field) => [field.name, { type: field.inferredType }]),
      ),
    },
    target: {
      fingerprint: target?.checksum ?? 'sha256:undefined-target',
      required_fields: targetFields
        .filter((field) => field.type !== 'object' && field.required)
        .map((field) => field.path),
    },
    mappings: draft.mappings ?? [],
    validations: draft.validations ?? [],
    reconciliation: draft.reconciliation ?? [],
    tests: draft.tests ?? {
      fixtures: [],
      requirements: {
        deterministic_rerun: true,
        mapping_completeness: true,
        target_schema: true,
      },
    },
    quality: {
      failure_policy: quality.failurePolicy,
      fixtures: quality.fixtures,
      reconciliation_exceptions: quality.exceptions ?? [],
    },
    approvals: draft.approvals ?? { policy: 'self', records: [] },
    compatibility: draft.compatibility ?? {},
    provenance: draft.provenance ?? {
      generated_by: 'morphism',
      application_version: '0.1.0',
    },
  };
  const parsed = contractSchema.safeParse(value);
  if (!parsed.success) {
    throw Object.assign(
      new Error(`Draft quality configuration is invalid: ${parsed.error.issues[0]?.message}.`),
      { statusCode: 409 },
    );
  }
  return value;
}
