import { createHash } from 'node:crypto';

import type { Contract, JsonValue, Row } from '@morphism/contract';
import { canonicalJson, contractChecksum } from '@morphism/governance';
import { parseSource } from '@morphism/parsers';
import { reconcile, type ReconciliationResult } from '@morphism/reconciliation';
import { neutralizeSpreadsheetCell } from '@morphism/security';
import { transformRecord, type Lineage } from '@morphism/transform';
import { partitionRows, validateRows, type ValidationIssue } from '@morphism/validation';

export type OutputFormat = 'json' | 'ndjson' | 'csv';
export type ExecutionOptions = {
  outputFormat: OutputFormat;
  includeLineage?: boolean;
  shouldCancel?: () => boolean;
  onProgress?: (progress: number) => void;
};
export type RejectedExecutionRow = {
  index: number;
  input: Row;
  target: Row;
  issues: ValidationIssue[];
  transformFailures: Array<{ mappingId: string; code: string; message: string }>;
};
export type ExecutionResult = {
  status: 'completed' | 'failed' | 'cancelled';
  production: boolean;
  accepted: Row[];
  rejected: RejectedExecutionRow[];
  lineage: Array<{ row: number; fields: Lineage[] }>;
  validation: { issues: ValidationIssue[]; valid: boolean };
  reconciliation: ReconciliationResult[];
  report: {
    inputRows: number;
    acceptedRows: number;
    rejectedRows: number;
    warningCount: number;
    errorCount: number;
    inputChecksum: string;
    contractChecksum: string;
    outputChecksum: string;
    deterministicRerun: boolean;
    failurePolicy: 'quarantine' | 'reject' | 'fail_job';
  };
};

export async function executeBuffer(
  contract: Contract,
  bytes: Buffer,
  input: { fileName: string; mimeType: string; selectedSheet?: string },
  options: ExecutionOptions,
): Promise<
  ExecutionResult & {
    output: Buffer;
    reportJson: Buffer;
    reportHtml: Buffer;
    lineageSidecar?: Buffer;
    rejectedInput: Buffer;
  }
> {
  const dataset = await parseSource(bytes, input);
  const result = executeRows(contract, dataset.rows, options, bytes);
  const output = serializeOutput(result.accepted, options.outputFormat);
  result.report.outputChecksum = checksum(output);
  const reportJson = Buffer.from(
    `${JSON.stringify({ ...result.report, validation: result.validation, reconciliation: result.reconciliation }, null, 2)}\n`,
  );
  const reportHtml = Buffer.from(renderExecutionReport(contract, result));
  const lineageSidecar = options.includeLineage
    ? Buffer.from(
        result.lineage.map((item) => JSON.stringify(item)).join('\n') +
          (result.lineage.length ? '\n' : ''),
      )
    : undefined;
  const rejectedInput = Buffer.from(
    `${JSON.stringify(
      result.rejected.map((item) => item.input),
      null,
      2,
    )}\n`,
  );
  return {
    ...result,
    output,
    reportJson,
    reportHtml,
    ...(lineageSidecar ? { lineageSidecar } : {}),
    rejectedInput,
  };
}

export function executeRows(
  contract: Contract,
  rows: Row[],
  options: Omit<ExecutionOptions, 'outputFormat'> & { outputFormat?: OutputFormat } = {},
  inputBytes?: Buffer,
): ExecutionResult {
  const executable: Contract = {
    ...contract,
    mappings: contract.mappings.filter((mapping) => mapping.status === 'approved'),
  };
  const targets: Row[] = [];
  const lineages: Array<{ row: number; fields: Lineage[] }> = [];
  const failures = new Map<number, RejectedExecutionRow['transformFailures']>();
  for (let index = 0; index < rows.length; index += 1) {
    if (options.shouldCancel?.()) return cancelled(contract, rows, inputBytes);
    try {
      const transformed = transformRecord(executable, rows[index]!);
      targets.push(transformed.output);
      lineages.push({ row: index + 1, fields: transformed.lineage });
    } catch (error) {
      targets.push({});
      failures.set(index, [
        {
          mappingId: 'execution',
          code: error instanceof Error && 'code' in error ? String(error.code) : 'TRANSFORM_FAILED',
          message: error instanceof Error ? error.message : 'Transformation failed.',
        },
      ]);
    }
    if (index % 100 === 0)
      options.onProgress?.(Math.min(75, Math.round(((index + 1) / Math.max(1, rows.length)) * 75)));
  }
  const validation = validateRows(executable, targets);
  const invalid = new Set([...validation.invalidRows, ...failures.keys()]);
  const partition = partitionRows(targets, [...invalid]);
  const rejected = [...invalid]
    .sort((left, right) => left - right)
    .map((index) => ({
      index: index + 1,
      input: rows[index]!,
      target: targets[index]!,
      issues: validation.issues.filter((issue) => issue.row === index + 1),
      transformFailures: failures.get(index) ?? [],
    }));
  const reconciliation = reconcile(
    executable,
    { input: rows.length, accepted: partition.accepted.length, rejected: rejected.length },
    partition.accepted,
  );
  const approvedExceptions = new Set(
    (contract.quality?.reconciliation_exceptions ?? [])
      .filter((item) => item.status === 'approved')
      .map((item) => item.reconciliation_id),
  );
  const reconciliationFailed = reconciliation.some(
    (item) => item.severity === 'error' && !item.passed && !approvedExceptions.has(item.id),
  );
  const policy = contract.quality?.failure_policy ?? 'quarantine';
  const failed = reconciliationFailed || (policy === 'fail_job' && rejected.length > 0);
  const accepted = failed ? [] : partition.accepted;
  const rerun = targets.map((_, index) => {
    try {
      return transformRecord(executable, rows[index]!).output;
    } catch {
      return {};
    }
  });
  options.onProgress?.(90);
  const outputBytes = serializeOutput(accepted, options.outputFormat ?? 'json');
  return {
    status: failed ? 'failed' : 'completed',
    production: contract.metadata.status === 'published',
    accepted,
    rejected,
    lineage: lineages.filter((item) => !invalid.has(item.row - 1)),
    validation: { issues: validation.issues, valid: validation.valid && failures.size === 0 },
    reconciliation,
    report: {
      inputRows: rows.length,
      acceptedRows: accepted.length,
      rejectedRows: rejected.length,
      warningCount: validation.issues.filter((item) => item.severity === 'warning').length,
      errorCount:
        validation.issues.filter((item) => item.severity === 'error').length + failures.size,
      inputChecksum: checksum(inputBytes ?? Buffer.from(canonicalJson(rows))),
      contractChecksum: contractChecksum(contract),
      outputChecksum: checksum(outputBytes),
      deterministicRerun: canonicalJson(targets) === canonicalJson(rerun),
      failurePolicy: policy,
    },
  };
}

export function serializeOutput(rows: Row[], format: OutputFormat): Buffer {
  if (format === 'json') return Buffer.from(`${JSON.stringify(rows, null, 2)}\n`);
  if (format === 'ndjson')
    return Buffer.from(
      rows.map((row) => JSON.stringify(row)).join('\n') + (rows.length ? '\n' : ''),
    );
  const flat = rows.map((row) => flatten(row));
  const headers = [...new Set(flat.flatMap((row) => Object.keys(row)))].sort();
  const lines = [headers.map(csv).join(',')];
  for (const row of flat) lines.push(headers.map((header) => csv(value(row[header]))).join(','));
  return Buffer.from(`${lines.join('\r\n')}\r\n`);
}

export function renderExecutionReport(contract: Contract, result: ExecutionResult): string {
  const safe = (value: unknown) => escapeHtml(String(value));
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Morphism execution report</title><style>body{font:15px system-ui;max-width:960px;margin:40px auto;padding:0 24px;color:#17211c}header{border-bottom:2px solid #17211c;padding-bottom:18px}.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin:24px 0}.grid div,section{border:1px solid #ccd4cf;border-radius:12px;padding:16px}strong{display:block;font-size:24px}table{width:100%;border-collapse:collapse}td,th{text-align:left;padding:8px;border-bottom:1px solid #dde3df}</style><header><small>MORPHISM · ${result.production ? 'PRODUCTION' : 'NON-PRODUCTION DRAFT'}</small><h1>${safe(contract.metadata.name)} ${safe(contract.metadata.version)}</h1><p>Contract ${safe(result.report.contractChecksum)}</p></header><div class="grid"><div>Input<strong>${result.report.inputRows}</strong></div><div>Accepted<strong>${result.report.acceptedRows}</strong></div><div>Rejected<strong>${result.report.rejectedRows}</strong></div><div>Errors<strong>${result.report.errorCount}</strong></div></div><section><h2>Checksums</h2><p>Input: ${safe(result.report.inputChecksum)}</p><p>Output: ${safe(result.report.outputChecksum)}</p><p>Deterministic rerun: ${result.report.deterministicRerun ? 'passed' : 'failed'}</p></section><section><h2>Reconciliation</h2><table><tr><th>Check</th><th>Status</th><th>Actual</th><th>Expected</th></tr>${result.reconciliation.map((item) => `<tr><td>${safe(item.id)}</td><td>${item.passed ? 'passed' : 'failed'}</td><td>${safe(item.actual)}</td><td>${safe(item.expected)}</td></tr>`).join('')}</table></section></html>`;
}

const checksum = (value: Buffer) => `sha256:${createHash('sha256').update(value).digest('hex')}`;
function cancelled(contract: Contract, rows: Row[], inputBytes?: Buffer): ExecutionResult {
  return {
    status: 'cancelled',
    production: contract.metadata.status === 'published',
    accepted: [],
    rejected: [],
    lineage: [],
    validation: { issues: [], valid: false },
    reconciliation: [],
    report: {
      inputRows: rows.length,
      acceptedRows: 0,
      rejectedRows: 0,
      warningCount: 0,
      errorCount: 0,
      inputChecksum: checksum(inputBytes ?? Buffer.from(canonicalJson(rows))),
      contractChecksum: contractChecksum(contract),
      outputChecksum: checksum(Buffer.alloc(0)),
      deterministicRerun: false,
      failurePolicy: contract.quality?.failure_policy ?? 'quarantine',
    },
  };
}
function flatten(row: Row, prefix = ''): Record<string, JsonValue | undefined> {
  return Object.fromEntries(
    Object.entries(row).flatMap(([key, child]) => {
      const path = prefix ? `${prefix}.${key}` : key;
      return child && typeof child === 'object' && !Array.isArray(child)
        ? Object.entries(flatten(child as Row, path))
        : [[path, child]];
    }),
  );
}
function value(item: JsonValue | undefined): string {
  return item === undefined || item === null
    ? ''
    : typeof item === 'object'
      ? JSON.stringify(item)
      : String(item);
}
function csv(item: string): string {
  const safe = String(neutralizeSpreadsheetCell(item));
  return `"${safe.replaceAll('"', '""')}"`;
}
function escapeHtml(item: string): string {
  return item
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
