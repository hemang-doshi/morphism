import { createHash } from 'node:crypto';

import type { Contract, JsonValue, Row } from '@morphism/contract';
import { reconcile, type ReconciliationResult } from '@morphism/reconciliation';
import type { TargetField } from '@morphism/schema';
import { transformRecord, type Lineage } from '@morphism/transform';
import { validateRows, type ValidationIssue } from '@morphism/validation';

export type FailurePolicy = 'quarantine' | 'reject' | 'fail_job';
export type SampledRow = {
  index: number;
  kinds: string[];
  values: Record<string, JsonValue>;
};
export type QualityFixture = {
  id: string;
  name: string;
  input: Row[];
  expected?: Array<Record<string, JsonValue>>;
  origin: 'golden' | 'generated' | 'manual';
  accepted: boolean;
  rationale?: string;
};
export type QualityConfig = {
  failurePolicy: FailurePolicy;
  validations: Contract['validations'];
  reconciliation: Contract['reconciliation'];
  fixtures: QualityFixture[];
  exceptions?: NonNullable<Contract['quality']>['reconciliation_exceptions'];
};
export type PreviewResult = {
  rows: Array<{
    sourceRow: number;
    kinds: string[];
    source: Row;
    target: Record<string, JsonValue> | null;
    lineage: Lineage[];
    status: 'accepted' | 'quarantined' | 'rejected' | 'blocked' | 'warning';
    issues: ValidationIssue[];
  }>;
  counts: { input: number; accepted: number; rejected: number; warnings: number };
  issues: ValidationIssue[];
  reconciliation: ReconciliationResult[];
  blocking: boolean;
  policy: FailurePolicy;
};
export type TestResult = {
  id: string;
  name: string;
  status: 'passed' | 'failed' | 'needs_expected';
  blocking: boolean;
  detail: string;
  expected?: unknown;
  actual?: unknown;
};

export function targetValidationRules(fields: TargetField[]): Contract['validations'] {
  const rules: Contract['validations'] = [];
  for (const field of fields.filter((item) => item.type !== 'object')) {
    const slug = field.path.replace(/[^a-z0-9]+/gi, '_').toLowerCase();
    if (field.required)
      rules.push({
        id: `schema_${slug}_required`,
        target: field.path,
        rule: { op: 'required' },
        severity: 'error',
      });
    const type =
      field.type === 'enum' ? undefined : field.type === 'timestamp' ? 'date' : field.type;
    if (type)
      rules.push({
        id: `schema_${slug}_type`,
        target: field.path,
        rule: { op: 'type', type },
        severity: 'error',
      });
    if (field.enum)
      rules.push({
        id: `schema_${slug}_enum`,
        target: field.path,
        rule: { op: 'enum', values: field.enum },
        severity: 'error',
      });
    if (field.pattern)
      rules.push({
        id: `schema_${slug}_pattern`,
        target: field.path,
        rule: { op: 'pattern', pattern: field.pattern },
        severity: 'error',
      });
    if (field.minimum !== undefined)
      rules.push({
        id: `schema_${slug}_minimum`,
        target: field.path,
        rule: { op: 'minimum', value: field.minimum },
        severity: 'error',
      });
    if (field.maximum !== undefined)
      rules.push({
        id: `schema_${slug}_maximum`,
        target: field.path,
        rule: { op: 'maximum', value: field.maximum },
        severity: 'error',
      });
  }
  return rules;
}

export function analysePreview(
  contract: Contract,
  sampledRows: SampledRow[],
  fields: TargetField[],
  config: QualityConfig,
): PreviewResult {
  const executable = contractWithMappings(contract, ['approved', 'reviewed', 'suggested']);
  const validationContract = {
    ...executable,
    validations: deduplicateRules([...targetValidationRules(fields), ...config.validations]),
    reconciliation: config.reconciliation,
  };
  const transformed: Array<{
    sample: SampledRow;
    target: Record<string, JsonValue>;
    lineage: Lineage[];
  }> = [];
  const transformIssues: ValidationIssue[] = [];
  for (const sample of sampledRows.slice(0, 1_000)) {
    const target: Record<string, JsonValue> = {};
    const lineage: Lineage[] = [];
    for (const mapping of executable.mappings) {
      try {
        const result = transformRecord({ ...executable, mappings: [mapping] }, sample.values);
        mergeObject(target, result.output);
        lineage.push(...result.lineage);
      } catch (error) {
        transformIssues.push({
          row: sample.index + 1,
          field: mapping.target,
          ruleId: mapping.id,
          code: error instanceof Error && 'code' in error ? String(error.code) : 'TRANSFORM_FAILED',
          severity: mapping.status === 'suggested' ? 'warning' : 'error',
          message: error instanceof Error ? error.message : 'Transformation failed.',
          remediation: 'Review the affected mapping or quarantine this row.',
        });
      }
    }
    transformed.push({ sample, target, lineage });
  }
  const validation = validateRows(
    validationContract,
    transformed.map((item) => item.target),
  );
  const remappedIssues = validation.issues.map((issue) => ({
    ...issue,
    row:
      issue.row === null ? null : (transformed[issue.row - 1]?.sample.index ?? issue.row - 1) + 1,
  }));
  const issues = [...transformIssues, ...remappedIssues];
  const errorsByRow = groupRows(issues.filter((issue) => issue.severity === 'error'));
  const warningsByRow = groupRows(issues.filter((issue) => issue.severity === 'warning'));
  const rows = sampledRows.slice(0, 1_000).map((sample) => {
    const result = transformed.find((item) => item.sample.index === sample.index);
    const rowIssues = issues.filter((issue) => issue.row === sample.index + 1);
    const hasError = errorsByRow.has(sample.index + 1);
    const hasWarning = warningsByRow.has(sample.index + 1);
    return {
      sourceRow: sample.index + 1,
      kinds: sample.kinds,
      source: sample.values,
      target: result?.target ?? null,
      lineage: result?.lineage ?? [],
      status: hasError
        ? config.failurePolicy === 'reject'
          ? ('rejected' as const)
          : config.failurePolicy === 'fail_job'
            ? ('blocked' as const)
            : ('quarantined' as const)
        : hasWarning
          ? ('warning' as const)
          : ('accepted' as const),
      issues: rowIssues,
    };
  });
  const acceptedRows = rows
    .filter((row) => (row.status === 'accepted' || row.status === 'warning') && row.target)
    .map((row) => row.target!);
  const counts = {
    input: rows.length,
    accepted: acceptedRows.length,
    rejected: rows.length - acceptedRows.length,
    warnings: issues.filter((issue) => issue.severity === 'warning').length,
  };
  const reconciliation = reconcile(validationContract, counts, acceptedRows);
  const approvedExceptions = new Set(
    (config.exceptions ?? [])
      .filter((item) => item.status === 'approved')
      .map((item) => item.reconciliation_id),
  );
  const blocking =
    issues.some((issue) => issue.severity === 'error') ||
    reconciliation.some(
      (item) => item.severity === 'error' && !item.passed && !approvedExceptions.has(item.id),
    );
  return { rows, counts, issues, reconciliation, blocking, policy: config.failurePolicy };
}

export function runTestBench(
  contract: Contract,
  fields: TargetField[],
  config: QualityConfig,
  fallbackRows: SampledRow[] = [],
): TestResult[] {
  const executable = contractWithMappings(contract, ['approved', 'reviewed']);
  const approvedTargets = new Set(executable.mappings.map((mapping) => mapping.target));
  const requiredTargets = fields
    .filter((field) => field.type !== 'object' && field.required)
    .map((field) => field.path);
  const missing = requiredTargets.filter((target) => !approvedTargets.has(target));
  const results: TestResult[] = [
    {
      id: 'mapping_completeness',
      name: 'Mapping completeness',
      status: missing.length ? 'failed' : 'passed',
      blocking: true,
      detail: missing.length
        ? `${missing.length} required targets are not approved.`
        : 'All required targets are approved.',
      ...(missing.length ? { actual: missing } : {}),
    },
  ];
  const usesSampledPreview = config.fixtures.length === 0 && fallbackRows.length > 0;
  const fixtures = config.fixtures.length
    ? config.fixtures
    : fallbackRows.length
      ? [
          {
            id: 'sampled_preview',
            name: 'Sampled preview',
            input: fallbackRows.slice(0, 10).map((row) => row.values),
            origin: 'generated' as const,
            accepted: true,
          },
        ]
      : [];
  for (const fixture of fixtures) {
    if (!fixture.accepted) {
      results.push({
        id: `${fixture.id}_golden`,
        name: `${fixture.name} · review required`,
        status: 'needs_expected',
        blocking: true,
        detail: 'Generated or changed fixture requires explicit expected-output acceptance.',
      });
      continue;
    }
    const execution = executeFixture(executable, fixture.input);
    if (execution.error) {
      results.push({
        id: `${fixture.id}_execution`,
        name: fixture.name,
        status: 'failed',
        blocking: true,
        detail: execution.error,
      });
      continue;
    }
    const rerun = executeFixture(executable, fixture.input);
    const deterministic = stable(execution.output) === stable(rerun.output);
    results.push({
      id: `${fixture.id}_deterministic`,
      name: `${fixture.name} · deterministic rerun`,
      status: deterministic ? 'passed' : 'failed',
      blocking: true,
      detail: deterministic
        ? 'Two executions are structurally identical.'
        : 'Repeated execution changed output.',
    });
    const validationContract = {
      ...executable,
      validations: deduplicateRules([...targetValidationRules(fields), ...config.validations]),
    };
    const validation = validateRows(validationContract, execution.output);
    results.push({
      id: `${fixture.id}_validation`,
      name: `${fixture.name} · target and validation rules`,
      status: validation.valid ? 'passed' : 'failed',
      blocking: true,
      detail: validation.valid
        ? 'All configured rules pass.'
        : `${validation.issues.filter((issue) => issue.severity === 'error').length} blocking issues found.`,
      ...(validation.valid ? {} : { actual: validation.issues }),
    });
    const rec = reconcile(
      { ...validationContract, reconciliation: config.reconciliation },
      { input: fixture.input.length, accepted: execution.output.length, rejected: 0 },
      execution.output,
    );
    const approvedExceptions = new Set(
      (config.exceptions ?? [])
        .filter((item) => item.status === 'approved')
        .map((item) => item.reconciliation_id),
    );
    const reconciliationPassed = rec.every(
      (item) => item.passed || item.severity === 'info' || approvedExceptions.has(item.id),
    );
    results.push({
      id: `${fixture.id}_reconciliation`,
      name: `${fixture.name} · reconciliation`,
      status: reconciliationPassed ? 'passed' : 'failed',
      blocking: true,
      detail: reconciliationPassed
        ? approvedExceptions.size
          ? 'Blocking reconciliations pass or have a version-scoped approved exception.'
          : 'All blocking reconciliations pass.'
        : 'A blocking reconciliation failed.',
      actual: rec,
    });
    // Profile samples are transient smoke-test input, not a persisted golden fixture.
    // Only explicitly configured fixtures can enter the expected-output acceptance flow.
    if (usesSampledPreview) continue;
    if (!fixture.expected)
      results.push({
        id: `${fixture.id}_golden`,
        name: `${fixture.name} · golden output`,
        status: 'needs_expected',
        blocking: true,
        detail: 'Expected output requires an explicit accept action.',
        actual: execution.output,
      });
    else {
      const same = stable(fixture.expected) === stable(execution.output);
      results.push({
        id: `${fixture.id}_golden`,
        name: `${fixture.name} · golden output`,
        status: same ? 'passed' : 'failed',
        blocking: true,
        detail: same
          ? 'Actual output matches the reviewed golden fixture.'
          : 'Actual output differs from the reviewed golden fixture.',
        expected: fixture.expected,
        actual: execution.output,
      });
    }
  }
  return results;
}

export function acceptFixtureExpected(contract: Contract, fixture: QualityFixture): QualityFixture {
  const execution = executeFixture(
    contractWithMappings(contract, ['approved', 'reviewed']),
    fixture.input,
  );
  if (execution.error) throw new Error(execution.error);
  return { ...fixture, expected: execution.output, accepted: true };
}

export function suggestEdgeCaseFixtures(
  contract: Contract,
  fields: TargetField[],
  baseRow: Row,
): QualityFixture[] {
  const suggestions: QualityFixture[] = [];
  const mappingByTarget = new Map(contract.mappings.map((mapping) => [mapping.target, mapping]));
  const add = (name: string, source: string | undefined, value: JsonValue, rationale: string) => {
    if (!source) return;
    const input = { ...baseRow, [source]: value };
    const fingerprint = createHash('sha256')
      .update(`${name}:${source}:${JSON.stringify(value)}`)
      .digest('hex')
      .slice(0, 12);
    suggestions.push({
      id: `edge_${fingerprint}`,
      name,
      input: [input],
      origin: 'generated',
      accepted: false,
      rationale,
    });
  };
  for (const rule of deduplicateRules([
    ...targetValidationRules(fields),
    ...contract.validations,
  ])) {
    const source = rule.target ? mappingByTarget.get(rule.target)?.sources[0] : undefined;
    if (rule.rule.op === 'required')
      add(`${rule.target} missing`, source, null, 'Exercises a required-value boundary.');
    if (rule.rule.op === 'minimum')
      add(
        `${rule.target} below minimum`,
        source,
        String(Number(rule.rule.value) - 1),
        'Exercises the configured minimum.',
      );
    if (rule.rule.op === 'maximum')
      add(
        `${rule.target} above maximum`,
        source,
        String(Number(rule.rule.value) + 1),
        'Exercises the configured maximum.',
      );
    if (rule.rule.op === 'enum')
      add(`${rule.target} unknown enum`, source, '__UNKNOWN__', 'Exercises closed-enum handling.');
    if (rule.rule.op === 'date_ordering' || (rule.rule.op === 'type' && rule.rule.type === 'date'))
      add(
        `${rule.target ?? 'date'} impossible date`,
        source,
        '31/02/2026',
        'Exercises strict calendar parsing.',
      );
    if (rule.rule.op === 'decimal_precision')
      add(
        `${rule.target} excessive precision`,
        source,
        '1.23456789',
        'Exercises decimal precision.',
      );
  }
  for (const mapping of contract.mappings) {
    if (mapping.transform.op === 'unit_convert')
      add(
        `${mapping.target} malformed unit value`,
        mapping.sources[0],
        'not-a-weight',
        'Exercises deterministic unit parsing.',
      );
    if (mapping.transform.op === 'currency_to_minor' || mapping.transform.op === 'parse_currency')
      add(
        `${mapping.target} malformed currency`,
        mapping.sources[0],
        'not-money',
        'Exercises currency parsing.',
      );
  }
  return suggestions.slice(0, 50);
}

function contractWithMappings(
  contract: Contract,
  statuses: Contract['mappings'][number]['status'][],
): Contract {
  const allowed = new Set(statuses);
  return {
    ...contract,
    mappings: contract.mappings.filter((mapping) => allowed.has(mapping.status)),
  };
}
function deduplicateRules(rules: Contract['validations']): Contract['validations'] {
  return [...new Map(rules.map((rule) => [rule.id, rule])).values()];
}
function groupRows(issues: ValidationIssue[]): Set<number> {
  return new Set(issues.flatMap((issue) => (issue.row === null ? [] : [issue.row])));
}
function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  if (value && typeof value === 'object')
    return `{${Object.entries(value as Record<string, unknown>)
      .sort(([a], [b]) => a.localeCompare(b, 'en'))
      .map(([key, child]) => `${JSON.stringify(key)}:${stable(child)}`)
      .join(',')}}`;
  return JSON.stringify(value);
}
function executeFixture(
  contract: Contract,
  rows: Row[],
): { output: Array<Record<string, JsonValue>>; error?: string } {
  const output: Array<Record<string, JsonValue>> = [];
  try {
    for (const row of rows) output.push(transformRecord(contract, row).output);
    return { output };
  } catch (error) {
    return { output, error: error instanceof Error ? error.message : 'Fixture execution failed.' };
  }
}

function mergeObject(target: Record<string, JsonValue>, source: Record<string, JsonValue>): void {
  for (const [key, value] of Object.entries(source)) {
    if (
      value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      target[key] &&
      typeof target[key] === 'object' &&
      !Array.isArray(target[key])
    )
      mergeObject(target[key] as Record<string, JsonValue>, value as Record<string, JsonValue>);
    else target[key] = value;
  }
}
