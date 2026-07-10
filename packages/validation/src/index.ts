import { Decimal } from 'decimal.js';

import type { Contract, JsonValue, Row, ValidationRule } from '@morphism/contract';
import { executeTransform } from '@morphism/transform';

export type ValidationIssue = {
  row: number | null;
  field: string | null;
  ruleId: string;
  code: string;
  severity: 'error' | 'warning';
  rawValue?: JsonValue | '[MASKED]';
  message: string;
  remediation: string;
};

export type ValidationOptions = {
  rawDataPermission?: boolean;
  sensitiveFields?: ReadonlySet<string>;
};
export type ValidationResult = {
  valid: boolean;
  issues: ValidationIssue[];
  invalidRows: number[];
  warningRows: number[];
};

function valueAt(row: Row, path?: string): JsonValue | undefined {
  if (!path) return undefined;
  let value: JsonValue | undefined = row as Record<string, JsonValue>;
  for (const part of path.split('.')) {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
    value = value[part];
  }
  return value;
}

const isNull = (value: JsonValue | undefined) =>
  value === undefined || value === null || value === '';
const serialized = (value: JsonValue | undefined) => JSON.stringify(value);

function validDate(value: JsonValue | undefined): boolean {
  if (typeof value !== 'string') return false;
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/.exec(value);
  const separated = /^(\d{2})[/-](\d{2})[/-](\d{4})$/.exec(value);
  if (!iso && !separated) return false;
  const year = Number(iso?.[1] ?? separated?.[3]);
  const month = Number(iso?.[2] ?? separated?.[2]);
  const day = Number(iso?.[3] ?? separated?.[1]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

function safePattern(pattern: string): RegExp | undefined {
  if (pattern.length > 1_000 || /\([^)]*[+*][^)]*\)[+*{]/.test(pattern) || /\\\d/.test(pattern))
    return undefined;
  try {
    return new RegExp(pattern);
  } catch {
    return undefined;
  }
}

function decimal(value: JsonValue | undefined): Decimal | undefined {
  if (typeof value !== 'string' && typeof value !== 'number') return undefined;
  try {
    const result = new Decimal(value);
    return result.isFinite() ? result : undefined;
  } catch {
    return undefined;
  }
}

function compare(
  left: JsonValue | undefined,
  right: JsonValue | undefined,
  operator: string,
): boolean {
  const a = decimal(left);
  const b = decimal(right);
  const result = a && b ? a.comparedTo(b) : String(left).localeCompare(String(right), 'en');
  if (operator === 'eq') return serialized(left) === serialized(right);
  if (operator === 'ne') return serialized(left) !== serialized(right);
  if (operator === 'gt') return result > 0;
  if (operator === 'gte') return result >= 0;
  if (operator === 'lt') return result < 0;
  return result <= 0;
}

function passes(rule: ValidationRule, target: string | undefined, row: Row): boolean {
  const value = valueAt(row, target);
  switch (rule.op) {
    case 'required':
      return !isNull(value);
    case 'type':
      if (isNull(value)) return true;
      if (rule.type === 'string') return typeof value === 'string';
      if (rule.type === 'integer') return decimal(value)?.isInteger() ?? false;
      if (rule.type === 'decimal') return decimal(value) !== undefined;
      if (rule.type === 'boolean') return typeof value === 'boolean';
      if (rule.type === 'date') return validDate(value);
      return typeof value === 'object' && value !== null && !Array.isArray(value);
    case 'enum':
      return (
        isNull(value) ||
        rule.values.some((candidate) => serialized(candidate) === serialized(value))
      );
    case 'pattern': {
      const pattern = safePattern(rule.pattern);
      return (
        isNull(value) ||
        (typeof value === 'string' && Boolean(pattern?.test(value.slice(0, 100_000))))
      );
    }
    case 'minimum': {
      const number = decimal(value);
      return isNull(value) || (number !== undefined && number.greaterThanOrEqualTo(rule.value));
    }
    case 'maximum': {
      const number = decimal(value);
      return isNull(value) || (number !== undefined && number.lessThanOrEqualTo(rule.value));
    }
    case 'length': {
      const length = typeof value === 'string' || Array.isArray(value) ? value.length : undefined;
      return (
        isNull(value) ||
        (length !== undefined &&
          (rule.minimum === undefined || length >= rule.minimum) &&
          (rule.maximum === undefined || length <= rule.maximum))
      );
    }
    case 'unique':
      return true;
    case 'cross_field':
      return compare(valueAt(row, rule.left), valueAt(row, rule.right), rule.operator);
    case 'row_predicate':
      return Boolean(executeTransform(rule.expression, row));
    case 'allowed_null_rate':
      return true;
    case 'date_ordering': {
      const beforeValue = valueAt(row, rule.before);
      const afterValue = valueAt(row, rule.after);
      if (!validDate(beforeValue) || !validDate(afterValue)) return false;
      return new Date(String(beforeValue)) <= new Date(String(afterValue));
    }
    case 'decimal_precision': {
      const number = decimal(value);
      return isNull(value) || (number !== undefined && number.decimalPlaces() <= rule.maximum);
    }
    case 'prohibited_value':
      return !rule.values.some((candidate) => serialized(candidate) === serialized(value));
  }
}

const messages: Record<ValidationRule['op'], [string, string]> = {
  required: ['Required value is missing.', 'Provide a non-empty value.'],
  type: ['Value has the wrong type.', 'Convert the value to the configured target type.'],
  enum: ['Value is outside the allowed set.', 'Map the value to an allowed enum member.'],
  pattern: [
    'Value does not match the required pattern.',
    'Correct the format or update the reviewed pattern.',
  ],
  minimum: [
    'Value is below the allowed minimum.',
    'Increase the value to the minimum or quarantine the row.',
  ],
  maximum: [
    'Value exceeds the allowed maximum.',
    'Reduce the value to the maximum or quarantine the row.',
  ],
  length: ['Value length is outside the allowed range.', 'Adjust the value length.'],
  unique: ['Value is duplicated.', 'Remove or reconcile the duplicate identifier.'],
  cross_field: ['Cross-field condition failed.', 'Review the related field values.'],
  row_predicate: ['Row condition failed.', 'Correct the row or update the reviewed predicate.'],
  allowed_null_rate: [
    'Null rate exceeds the allowed threshold.',
    'Supply missing values or revise the approved threshold.',
  ],
  date_ordering: ['Dates are in an invalid order.', 'Correct the date ordering.'],
  decimal_precision: [
    'Decimal precision exceeds the allowed scale.',
    'Round using an explicit reviewed transformation.',
  ],
  prohibited_value: ['Value is explicitly prohibited.', 'Replace the prohibited value.'],
};

export function validateRows(
  contract: Contract,
  rows: Row[],
  options: ValidationOptions = {},
): ValidationResult {
  const issues: ValidationIssue[] = [];
  const addIssue = (
    rowIndex: number | null,
    validation: Contract['validations'][number],
    value?: JsonValue,
  ) => {
    const [defaultMessage, remediation] = messages[validation.rule.op];
    const canShow =
      options.rawDataPermission ||
      !validation.target ||
      !options.sensitiveFields?.has(validation.target);
    issues.push({
      row: rowIndex === null ? null : rowIndex + 1,
      field: validation.target ?? null,
      ruleId: validation.id,
      code: `VALIDATION_${validation.rule.op.toUpperCase()}`,
      severity: validation.severity,
      ...(value !== undefined ? { rawValue: canShow ? value : '[MASKED]' } : {}),
      message: validation.message ?? defaultMessage,
      remediation,
    });
  };

  for (const validation of contract.validations) {
    if (validation.rule.op === 'unique' && validation.target) {
      const seen = new Map<string, number>();
      rows.forEach((row, index) => {
        const value = valueAt(row, validation.target);
        if (isNull(value)) return;
        const key = serialized(value);
        const first = seen.get(key);
        if (first === undefined) seen.set(key, index);
        else addIssue(index, validation, value);
      });
      continue;
    }
    if (validation.rule.op === 'allowed_null_rate' && validation.target) {
      const nullCount = rows.filter((row) => isNull(valueAt(row, validation.target))).length;
      const rate = rows.length === 0 ? 0 : nullCount / rows.length;
      if (rate > validation.rule.maximum) addIssue(null, validation);
      continue;
    }
    rows.forEach((row, index) => {
      if (!passes(validation.rule, validation.target, row))
        addIssue(index, validation, valueAt(row, validation.target));
    });
  }

  const invalidRows = [
    ...new Set(
      issues
        .filter((issue) => issue.severity === 'error' && issue.row !== null)
        .map((issue) => issue.row! - 1),
    ),
  ].sort((a, b) => a - b);
  const warningRows = [
    ...new Set(
      issues
        .filter((issue) => issue.severity === 'warning' && issue.row !== null)
        .map((issue) => issue.row! - 1),
    ),
  ].sort((a, b) => a - b);
  return {
    valid: !issues.some((issue) => issue.severity === 'error'),
    issues,
    invalidRows,
    warningRows,
  };
}

export function partitionRows<T>(
  rows: T[],
  invalidRows: number[],
): { accepted: T[]; rejected: Array<{ row: number; value: T }> } {
  const invalid = new Set(invalidRows);
  return {
    accepted: rows.filter((_, index) => !invalid.has(index)),
    rejected: rows.flatMap((value, index) =>
      invalid.has(index) ? [{ row: index + 1, value }] : [],
    ),
  };
}
