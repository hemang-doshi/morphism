import { createHash } from 'node:crypto';
import type { JsonValue } from '@morphism/contract';
import type { ParsedDataset } from '@morphism/parsers';
import { detectSensitiveValue, maskSensitiveValue, type SensitiveKind } from '@morphism/security';

export type InferredType =
  | 'string'
  | 'integer'
  | 'decimal'
  | 'boolean'
  | 'date'
  | 'object'
  | 'mixed'
  | 'null';
export type FieldProfile = {
  name: string;
  inferredType: InferredType;
  nullCount: number;
  nullPercentage: number;
  uniqueCount: number;
  uniquePercentage: number;
  minimum?: string;
  maximum?: string;
  median?: string;
  commonValues: Array<{ value: JsonValue; count: number }>;
  patterns: string[];
  candidateEnum: boolean;
  candidateIdentifier: boolean;
  sensitiveKinds: SensitiveKind[];
  candidateSecret: boolean;
  parseFailures: number;
  likelyLocale?: string;
  likelyTimezone?: string;
  description?: string;
  neverShareable: boolean;
  maskedSamples: JsonValue[];
};
export type PreviewRow = {
  index: number;
  kinds: Array<
    | 'representative'
    | 'failing'
    | 'outlier'
    | 'missing_identifier'
    | 'duplicate_identifier'
    | 'rare_enum'
  >;
  values: Record<string, JsonValue>;
};
export type DatasetProfile = {
  rowCount: number;
  fieldCount: number;
  fields: FieldProfile[];
  representativeRows: number[];
  failingRows: number[];
  outlierRows: number[];
  previewRows: PreviewRow[];
  issues: ParsedDataset['issues'];
  fingerprint: string;
  profiledAt: string;
};
export type ProfileOverrides = Record<
  string,
  {
    type?: InferredType;
    sensitiveKinds?: SensitiveKind[];
    description?: string;
    neverShareable?: boolean;
  }
>;

const serialized = (value: JsonValue | undefined) => JSON.stringify(value);
const isNull = (value: JsonValue | undefined) =>
  value === undefined || value === null || value === '';

function maskProfileValue(value: JsonValue, fieldName: string, redact: boolean): JsonValue {
  const masked = maskSensitiveValue(value, fieldName).value as JsonValue;
  return redact && serialized(masked) === serialized(value) ? '<REDACTED>' : masked;
}

function valueType(value: JsonValue): Exclude<InferredType, 'mixed' | 'null'> {
  if (typeof value === 'boolean') return 'boolean';
  if (typeof value === 'number') return Number.isInteger(value) ? 'integer' : 'decimal';
  if (typeof value === 'object') return 'object';
  const text = value.trim();
  if (/^[+-]?[₹$€£]/.test(text) && decimalFor(text) !== undefined) return 'decimal';
  if (/^[+-]?\d+$/.test(text)) return 'integer';
  if (
    /^[+-]?(?:(?:\d{1,3}(?:,\d{2})*,\d{3})|(?:\d{1,3}(?:,\d{3})+)|\d+)(?:\.\d+)?$/.test(text) ||
    /^[+-]?\d+(?:,\d+)$/.test(text)
  )
    return 'decimal';
  if (/^(?:true|false|yes|no|y|n)$/i.test(text)) return 'boolean';
  if (/^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(text) || /^\d{2}[/-]\d{2}[/-]\d{4}$/.test(text))
    return 'date';
  return 'string';
}

function validDate(value: JsonValue): boolean {
  if (typeof value !== 'string') return false;
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  const separated = /^(\d{2})[/-](\d{2})[/-](\d{4})$/.exec(value);
  const year = Number(iso?.[1] ?? separated?.[3]);
  const month = Number(iso?.[2] ?? separated?.[2]);
  const day = Number(iso?.[3] ?? separated?.[1]);
  if (!year || !month || !day) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

function matchesType(value: JsonValue, type: InferredType): boolean {
  const observed = valueType(value);
  if (type === 'mixed') return true;
  if (type === 'null') return false;
  if (type === 'decimal') return decimalFor(value) !== undefined;
  if (type === 'date') return observed === 'date' && validDate(value);
  return observed === type;
}

function decimalFor(value: JsonValue): number | undefined {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (typeof value !== 'string') return undefined;
  let text = value.trim().replace(/[^\d.,+-]/g, '');
  if (
    /^[+-]?\d{1,3}(?:,\d{2})*,\d{3}(?:\.\d+)?$/.test(text) ||
    /^[+-]?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(text)
  )
    text = text.replaceAll(',', '');
  else if (/^[+-]?\d+,\d+$/.test(text)) text = text.replace(',', '.');
  const result = Number(text);
  return Number.isFinite(result) ? result : undefined;
}

function patternsFor(value: JsonValue): string[] {
  if (typeof value !== 'string') return [];
  const patterns: string[] = [];
  if (/^[A-Z]{2,10}-\d+$/i.test(value)) patterns.push('PREFIXED_IDENTIFIER');
  if (/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(value)) patterns.push('UUID');
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(value)) patterns.push('DD_MM_YYYY_OR_MM_DD_YYYY');
  if (/^[+-]?[₹$€£]\s?[\d,.]+$/.test(value)) patterns.push('CURRENCY_AMOUNT');
  if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)) patterns.push('EMAIL');
  if (/^(?:\+?91[-\s]?)?[6-9]\d{9}$/.test(value.replace(/[()]/g, '')))
    patterns.push('INDIAN_PHONE_NUMBER');
  return patterns;
}

function percentile(values: number[], ratio: number): number | undefined {
  if (!values.length) return undefined;
  const index = (values.length - 1) * ratio;
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  if (lower === upper) return values[lower];
  return values[lower]! + (values[upper]! - values[lower]!) * (index - lower);
}

export function profileDataset(
  dataset: ParsedDataset,
  overrides: ProfileOverrides = {},
): DatasetProfile {
  const failingRows = new Set<number>();
  const outlierRows = new Set<number>();
  const fields = dataset.headers.map((name): FieldProfile => {
    const values = dataset.rows
      .map((row) => row[name])
      .filter((value): value is JsonValue => !isNull(value));
    const nullCount = dataset.rows.length - values.length;
    const types = new Map<InferredType, number>();
    const frequencies = new Map<string, { value: JsonValue; count: number }>();
    const unique = new Set<string>();
    const patterns = new Set<string>();
    const sensitive = new Set<SensitiveKind>();
    const decimals: Array<{ value: number; row: number }> = [];
    dataset.rows.forEach((row, rowIndex) => {
      const value = row[name];
      if (isNull(value)) return;
      const type = valueType(value!);
      types.set(type, (types.get(type) ?? 0) + 1);
      const key = serialized(value);
      unique.add(key);
      const entry = frequencies.get(key);
      if (entry) entry.count += 1;
      else frequencies.set(key, { value: value!, count: 1 });
      for (const pattern of patternsFor(value!)) patterns.add(pattern);
      for (const detection of detectSensitiveValue(value, name)) sensitive.add(detection.kind);
      const numeric = type === 'integer' || type === 'decimal' ? decimalFor(value!) : undefined;
      if (numeric !== undefined) decimals.push({ value: numeric, row: rowIndex });
    });
    if (types.has('decimal') && types.has('integer')) {
      types.set('decimal', (types.get('decimal') ?? 0) + (types.get('integer') ?? 0));
      types.delete('integer');
    }
    const sortedTypes = [...types.entries()].sort((left, right) => right[1] - left[1]);
    const dominant = sortedTypes[0];
    let inferredType: InferredType =
      values.length === 0
        ? 'null'
        : sortedTypes.length === 1
          ? dominant![0]
          : dominant![1] / values.length >= 0.95
            ? dominant![0]
            : 'mixed';
    if (overrides[name]?.type) inferredType = overrides[name].type!;
    dataset.rows.forEach((row, rowIndex) => {
      const value = row[name];
      if (!isNull(value) && !matchesType(value!, inferredType)) failingRows.add(rowIndex);
    });
    const ordered = decimals.map((item) => item.value).sort((left, right) => left - right);
    const q1 = percentile(ordered, 0.25);
    const q3 = percentile(ordered, 0.75);
    if (q1 !== undefined && q3 !== undefined) {
      const range = q3 - q1;
      const low = q1 - range * 1.5;
      const high = q3 + range * 1.5;
      decimals
        .filter((item) => item.value < low || item.value > high)
        .forEach((item) => outlierRows.add(item.row));
    }
    const likelyLocale = values.some(
      (value) => typeof value === 'string' && /^₹|\d{1,3}(?:,\d{2})+,\d{3}/.test(value),
    )
      ? 'en-IN'
      : values.some((value) => typeof value === 'string' && /^\d+,\d+$/.test(value))
        ? 'decimal-comma'
        : undefined;
    const timezones = values.flatMap((value) =>
      typeof value === 'string'
        ? (value.match(/(?:Z|[+-]\d{2}:\d{2}|\[[A-Za-z_]+\/[A-Za-z_]+\])$/)?.[0] ?? [])
        : [],
    );
    const overriddenSensitive = overrides[name]?.sensitiveKinds;
    if (overriddenSensitive) {
      sensitive.clear();
      overriddenSensitive.forEach((kind) => sensitive.add(kind));
    }
    const neverShareable = overrides[name]?.neverShareable ?? sensitive.has('secret');
    const commonValues = [...frequencies.values()]
      .sort(
        (left, right) =>
          right.count - left.count ||
          serialized(left.value).localeCompare(serialized(right.value), 'en'),
      )
      .slice(0, 10)
      .map((entry) => {
        if (!neverShareable && sensitive.size === 0) return entry;
        return {
          ...entry,
          value: maskProfileValue(entry.value, name, true),
        };
      });
    const maskedSamples = values
      .slice(0, 5)
      .map((value) => maskProfileValue(value, name, neverShareable || sensitive.size > 0));
    const profile: FieldProfile = {
      name,
      inferredType,
      nullCount,
      nullPercentage: dataset.rows.length ? nullCount / dataset.rows.length : 0,
      uniqueCount: unique.size,
      uniquePercentage: values.length ? unique.size / values.length : 0,
      commonValues,
      patterns: [...patterns].sort(),
      candidateEnum:
        unique.size > 0 && unique.size <= 20 && unique.size / Math.max(1, values.length) <= 0.2,
      candidateIdentifier:
        values.length > 0 && unique.size / values.length >= 0.98 && nullCount === 0,
      sensitiveKinds: [...sensitive].sort(),
      candidateSecret: sensitive.has('secret'),
      parseFailures:
        inferredType === 'mixed' || inferredType === 'null'
          ? 0
          : values.filter((value) => !matchesType(value, inferredType)).length,
      ...(likelyLocale ? { likelyLocale } : {}),
      ...(timezones[0] ? { likelyTimezone: timezones[0] } : {}),
      ...(overrides[name]?.description ? { description: overrides[name].description } : {}),
      neverShareable,
      maskedSamples,
    };
    if (ordered.length) {
      profile.minimum = String(ordered[0]!);
      profile.maximum = String(ordered.at(-1)!);
      profile.median = String(percentile(ordered, 0.5)!);
    }
    return profile;
  });
  const previewKinds = new Map<number, Set<PreviewRow['kinds'][number]>>();
  const mark = (rowIndex: number, kind: PreviewRow['kinds'][number]) => {
    const kinds = previewKinds.get(rowIndex) ?? new Set<PreviewRow['kinds'][number]>();
    kinds.add(kind);
    previewKinds.set(rowIndex, kinds);
  };
  dataset.rows.slice(0, 100).forEach((_, rowIndex) => mark(rowIndex, 'representative'));
  failingRows.forEach((rowIndex) => mark(rowIndex, 'failing'));
  outlierRows.forEach((rowIndex) => mark(rowIndex, 'outlier'));
  for (const field of fields) {
    if (
      field.candidateIdentifier ||
      /(?:^|_)(?:id|sku|barcode)(?:$|_)/i.test(field.name) ||
      /^(?:item|product)_code$/i.test(field.name)
    ) {
      const seen = new Set<string>();
      dataset.rows.forEach((row, rowIndex) => {
        const value = row[field.name];
        if (isNull(value)) mark(rowIndex, 'missing_identifier');
        else {
          const key = serialized(value);
          if (seen.has(key)) mark(rowIndex, 'duplicate_identifier');
          else seen.add(key);
        }
      });
    }
    if (field.candidateEnum) {
      const counts = new Map<string, number>();
      dataset.rows.forEach((row) => {
        const value = row[field.name];
        if (!isNull(value)) counts.set(serialized(value), (counts.get(serialized(value)) ?? 0) + 1);
      });
      const rareLimit = Math.max(2, Math.floor(dataset.rows.length * 0.001));
      dataset.rows.forEach((row, rowIndex) => {
        const value = row[field.name];
        if (!isNull(value) && (counts.get(serialized(value)) ?? 0) <= rareLimit)
          mark(rowIndex, 'rare_enum');
      });
    }
  }
  const previewRows: PreviewRow[] = [...previewKinds.entries()]
    .sort(([left], [right]) => left - right)
    .slice(0, 1_000)
    .map(([rowIndex, kinds]) => ({
      index: rowIndex,
      kinds: [...kinds],
      values: Object.fromEntries(
        dataset.headers.map((name) => {
          const field = fields.find((candidate) => candidate.name === name);
          return [
            name,
            maskProfileValue(
              dataset.rows[rowIndex]?.[name] ?? null,
              name,
              Boolean(field?.neverShareable || field?.sensitiveKinds.length),
            ),
          ];
        }),
      ),
    }));
  const fingerprint = createHash('sha256')
    .update(
      JSON.stringify({
        format: dataset.format,
        headers: dataset.headers,
        fields: fields.map((field) => ({
          name: field.name,
          type: field.inferredType,
          nulls: field.nullCount,
          unique: field.uniqueCount,
        })),
      }),
    )
    .digest('hex');
  return {
    rowCount: dataset.rows.length,
    fieldCount: dataset.headers.length,
    fields,
    representativeRows: dataset.rows.slice(0, 100).map((_, index) => index),
    failingRows: [...failingRows].sort((a, b) => a - b).slice(0, 1000),
    outlierRows: [...outlierRows].sort((a, b) => a - b).slice(0, 1000),
    previewRows,
    issues: dataset.issues,
    fingerprint: `sha256:${fingerprint}`,
    profiledAt: new Date().toISOString(),
  };
}
