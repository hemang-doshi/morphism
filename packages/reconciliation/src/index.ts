import { createHash } from 'node:crypto';
import { Decimal } from 'decimal.js';

import type { Contract, JsonValue, Row } from '@morphism/contract';

export type ExecutionCounts = { input: number; accepted: number; rejected: number };
export type ReconciliationResult = { id: string; passed: boolean; severity: 'error' | 'info'; actual: string | number; expected: string | number; difference?: string; message: string };

function valueAt(row: Row, path?: string): JsonValue | undefined {
  if (!path) return undefined; let value: JsonValue | undefined = row as Record<string, JsonValue>;
  for (const part of path.split('.')) { if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined; value = value[part]; }
  return value;
}

function withinTolerance(actual: Decimal, expected: Decimal, tolerance?: { type: 'absolute' | 'percentage'; value: string | number }): boolean {
  if (!tolerance) return actual.equals(expected);
  const allowed = tolerance.type === 'absolute' ? new Decimal(tolerance.value) : expected.abs().times(tolerance.value).dividedBy(100);
  return actual.minus(expected).abs().lessThanOrEqualTo(allowed);
}

export function reconcile(contract: Contract, counts: ExecutionCounts, acceptedRows: Row[]): ReconciliationResult[] {
  return contract.reconciliation.map((rule) => {
    if (rule.op === 'row_count' && rule.expectation === 'input_equals_accepted_plus_rejected') {
      const actual = counts.accepted + counts.rejected; const passed = counts.input === actual;
      return { id: rule.id, passed, severity: rule.severity, actual, expected: counts.input, difference: String(actual - counts.input), message: passed ? 'Input count reconciles.' : 'Input count does not equal accepted plus rejected.' };
    }
    const values = acceptedRows.map((row) => valueAt(row, rule.field)).filter((value) => value !== null && value !== undefined && value !== '');
    let actual: string | number;
    if (rule.op === 'null_count') actual = acceptedRows.length - values.length;
    else if (rule.op === 'unique_count') actual = new Set(values.map((value) => JSON.stringify(value))).size;
    else if (rule.op === 'identifier_hash') actual = createHash('sha256').update(values.map((value) => JSON.stringify(value)).join('\n')).digest('hex');
    else {
      const decimals = values.map((value) => new Decimal(value as string | number));
      if (rule.op === 'sum') actual = Decimal.sum(...(decimals.length ? decimals : [new Decimal(0)])).toString();
      else if (rule.op === 'minimum') actual = decimals.length ? Decimal.min(...decimals).toString() : '0';
      else actual = decimals.length ? Decimal.max(...decimals).toString() : '0';
    }
    const expected = rule.expected ?? actual;
    let passed: boolean; let difference: string | undefined;
    try { const a = new Decimal(actual); const e = new Decimal(expected); passed = withinTolerance(a, e, rule.tolerance); difference = a.minus(e).toString(); }
    catch { passed = String(actual) === String(expected); }
    return { id: rule.id, passed, severity: rule.severity, actual, expected, ...(difference === undefined ? {} : { difference }), message: passed ? 'Reconciliation passed.' : 'Reconciliation did not meet its expectation.' };
  });
}
