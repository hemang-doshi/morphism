import { API_BASE_URL, apiRequest } from '@/features/shared/api/client';

import {
  aggregateActivity,
  type AuditEvent,
  type AuditFeed,
  type BrowserExecution,
  type ExecutionStatus,
} from '../model/activity';

const executionStatuses = new Set<ExecutionStatus>([
  'queued',
  'running',
  'completed',
  'failed',
  'cancelled',
]);
const outputFormats = new Set<BrowserExecution['outputFormat']>(['json', 'ndjson', 'csv']);

function record(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${label} response was not an object.`);
  }
  return value as Record<string, unknown>;
}

function text(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.length === 0) throw new Error(`${label} was missing.`);
  return value;
}

function nullableText(value: unknown, label: string): string | null {
  return value === null ? null : text(value, label);
}

function finiteNumber(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`${label} was invalid.`);
  return value;
}

function boolean(value: unknown, label: string): boolean {
  if (typeof value !== 'boolean') throw new Error(`${label} was invalid.`);
  return value;
}

export function parseExecution(value: unknown): BrowserExecution {
  const item = record(value, 'Execution');
  const status = text(item.status, 'Execution status') as ExecutionStatus;
  const outputFormat = text(item.outputFormat, 'Execution output format') as BrowserExecution['outputFormat'];
  if (!executionStatuses.has(status)) throw new Error('Execution status was unsupported.');
  if (!outputFormats.has(outputFormat)) throw new Error('Execution output format was unsupported.');
  const artifacts = record(item.artifacts, 'Execution artifacts');
  return {
    id: text(item.id, 'Execution id'),
    contractVersionId: text(item.contractVersionId, 'Contract version id'),
    status,
    production: boolean(item.production, 'Execution production flag'),
    outputFormat,
    inputFilename: text(item.inputFilename, 'Execution filename'),
    inputChecksum: nullableText(item.inputChecksum, 'Input checksum'),
    outputChecksum: nullableText(item.outputChecksum, 'Output checksum'),
    acceptedRows: finiteNumber(item.acceptedRows, 'Accepted row count'),
    rejectedRows: finiteNumber(item.rejectedRows, 'Rejected row count'),
    error: item.error,
    startedAt: nullableText(item.startedAt, 'Execution start time'),
    completedAt: nullableText(item.completedAt, 'Execution completion time'),
    expiresAt: nullableText(item.expiresAt, 'Execution expiry time'),
    traceId: text(item.traceId, 'Execution trace id'),
    createdAt: text(item.createdAt, 'Execution creation time'),
    progress: finiteNumber(item.progress, 'Execution progress'),
    cancellationRequested: boolean(item.cancellationRequested, 'Cancellation flag'),
    artifacts: {
      output: boolean(artifacts.output, 'Output artifact flag'),
      report: boolean(artifacts.report, 'Report artifact flag'),
      html: boolean(artifacts.html, 'HTML artifact flag'),
      lineage: boolean(artifacts.lineage, 'Lineage artifact flag'),
      rejected: boolean(artifacts.rejected, 'Rejected rows artifact flag'),
    },
  };
}

function parseExecutions(value: unknown): BrowserExecution[] {
  if (!Array.isArray(value)) throw new Error('Execution list response was invalid.');
  return value.map(parseExecution);
}

function parseAuditEvent(value: unknown): AuditEvent {
  const item = record(value, 'Audit event');
  return {
    id: text(item.id, 'Audit event id'),
    actorId: text(item.actorId, 'Audit actor id'),
    action: text(item.action, 'Audit action'),
    subjectType: text(item.subjectType, 'Audit subject type'),
    subjectId: text(item.subjectId, 'Audit subject id'),
    eventHash: text(item.eventHash, 'Audit evidence hash'),
    createdAt: text(item.createdAt, 'Audit event time'),
  };
}

function parseAudit(value: unknown): AuditFeed {
  const result = record(value, 'Audit');
  if (!Array.isArray(result.events)) throw new Error('Audit event list response was invalid.');
  return {
    chainValid: boolean(result.chainValid, 'Audit chain state'),
    events: result.events.map(parseAuditEvent),
  };
}

export const activityQueryKey = ['workspace-activity'] as const;

export const activityApi = {
  async list({ signal }: { signal?: AbortSignal } = {}) {
    const [executions, audit] = await Promise.all([
      apiRequest('/executions?limit=200', {
        ...(signal ? { signal } : {}),
        parse: parseExecutions,
      }),
      apiRequest('/audit?limit=300', {
        ...(signal ? { signal } : {}),
        parse: parseAudit,
      }),
    ]);
    return { items: aggregateActivity(executions, audit), chainValid: audit.chainValid };
  },
};

export const executionDetailApi = {
  get(executionId: string, signal?: AbortSignal) {
    return apiRequest(`/executions/${encodeURIComponent(executionId)}`, {
      ...(signal ? { signal } : {}),
      parse: parseExecution,
    });
  },
  cancel(executionId: string) {
    return apiRequest<void>(`/executions/${encodeURIComponent(executionId)}/cancel`, {
      method: 'POST',
      parse: () => undefined,
    });
  },
  rerunFailed(
    executionId: string,
    input: { contractVersionId: string; format: BrowserExecution['outputFormat']; lineage: boolean },
  ) {
    return apiRequest(`/executions/${encodeURIComponent(executionId)}/rerun-failed`, {
      method: 'POST',
      body: input,
      parse: parseExecution,
    });
  },
  remove(executionId: string) {
    return apiRequest<void>(`/executions/${encodeURIComponent(executionId)}`, {
      method: 'DELETE',
      parse: () => undefined,
    });
  },
  artifactUrl(executionId: string, kind: keyof BrowserExecution['artifacts']) {
    return `${API_BASE_URL}/executions/${encodeURIComponent(executionId)}/artifacts/${kind}`;
  },
};
