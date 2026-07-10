import { Decimal } from 'decimal.js';

import type { Contract, JsonValue, Row, TransformNode } from '@morphism/contract';

Decimal.set({ precision: 40, rounding: Decimal.ROUND_HALF_UP, toExpNeg: -30, toExpPos: 40 });

export class TransformError extends Error {
  constructor(public readonly code: string, message: string) {
    super(message);
    this.name = 'TransformError';
  }
}

type Budget = { remaining: number; depth: number };
type RuntimeOptions = { maxOperations?: number; maxDepth?: number; maxStringLength?: number };

const nullish = (value: JsonValue | undefined) => value === null || value === undefined || value === '';
const comparable = (value: JsonValue | undefined) => JSON.stringify(value);

function stringValue(value: JsonValue | undefined): string {
  if (value === undefined || value === null) return '';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

function decimalValue(value: JsonValue | undefined): Decimal {
  if (typeof value !== 'string' && typeof value !== 'number') throw new TransformError('DECIMAL_INVALID', 'Expected a decimal-compatible value.');
  try {
    const result = new Decimal(value);
    if (!result.isFinite()) throw new Error('non-finite');
    return result;
  } catch {
    throw new TransformError('DECIMAL_INVALID', 'Value could not be parsed as a finite decimal.');
  }
}

function safeRegex(pattern: string, flags = ''): RegExp {
  if (pattern.length > 1000 || /\([^)]*[+*][^)]*\)[+*{]/.test(pattern) || /\\\d/.test(pattern)) {
    throw new TransformError('REGEX_UNSAFE', 'The regular expression exceeds the safe deterministic subset.');
  }
  try {
    return new RegExp(pattern, flags);
  } catch {
    throw new TransformError('REGEX_INVALID', 'The regular expression is invalid.');
  }
}

function parseDecimalText(value: JsonValue | undefined, decimalSeparator = '.', thousandsSeparator?: string): Decimal {
  let text = stringValue(value).trim().replace(/[\u00a0\s]/g, thousandsSeparator === ' ' ? '' : '');
  if (thousandsSeparator && thousandsSeparator !== ' ') text = text.replaceAll(thousandsSeparator, '');
  if (decimalSeparator === ',') text = text.replace(',', '.');
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) throw new TransformError('DECIMAL_INVALID', 'The localized decimal is malformed.');
  return decimalValue(text);
}

function parseCurrencyText(value: JsonValue | undefined, locale?: string): Decimal {
  let text = stringValue(value).trim();
  const negative = /^\(.*\)$/.test(text);
  text = text.replace(/[()]/g, '').replace(/[^0-9.,+-]/g, '');
  const lastComma = text.lastIndexOf(',');
  const lastDot = text.lastIndexOf('.');
  let decimalSeparator: '.' | ',' = '.';
  if (lastComma > lastDot && text.length - lastComma - 1 <= 2) decimalSeparator = ',';
  if (locale?.toLowerCase().startsWith('de') || locale?.toLowerCase().startsWith('fr')) decimalSeparator = ',';
  const groupSeparator = decimalSeparator === '.' ? ',' : '.';
  text = text.replaceAll(groupSeparator, '').replace(decimalSeparator, '.');
  if (negative) text = `-${text.replace(/^[-+]/, '')}`;
  return decimalValue(text);
}

const currencyScale: Record<string, number> = { BHD: 3, CLP: 0, INR: 2, JPY: 0, KWD: 3, USD: 2, EUR: 2, GBP: 2 };
const units: Record<string, { family: string; factor: string }> = {
  mg: { family: 'mass', factor: '0.001' }, g: { family: 'mass', factor: '1' }, kg: { family: 'mass', factor: '1000' },
  mm: { family: 'length', factor: '0.001' }, cm: { family: 'length', factor: '0.01' }, m: { family: 'length', factor: '1' }, km: { family: 'length', factor: '1000' },
  ml: { family: 'volume', factor: '0.001' }, l: { family: 'volume', factor: '1' },
};

function parseDate(value: JsonValue | undefined, formats: string[]): string {
  const text = stringValue(value).trim();
  for (const format of formats) {
    let year: number | undefined;
    let month: number | undefined;
    let day: number | undefined;
    if (format === 'DD/MM/YYYY') [day, month, year] = text.split('/').map(Number);
    else if (format === 'MM/DD/YYYY') [month, day, year] = text.split('/').map(Number);
    else if (format === 'YYYY-MM-DD') [year, month, day] = text.split('-').map(Number);
    else if (format === 'ISO_8601') {
      const parsed = new Date(text);
      if (!Number.isNaN(parsed.valueOf())) return parsed.toISOString();
    }
    if (year !== undefined && month !== undefined && day !== undefined) {
      const date = new Date(Date.UTC(year, month - 1, day));
      if (date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day) return date.toISOString().slice(0, 10);
    }
  }
  throw new TransformError('DATE_INVALID', 'Value does not match any configured date format.');
}

function formatDate(value: JsonValue | undefined, format: string): string {
  const date = new Date(stringValue(value));
  if (Number.isNaN(date.valueOf())) throw new TransformError('DATE_INVALID', 'Value is not a valid date.');
  const yyyy = String(date.getUTCFullYear()).padStart(4, '0');
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(date.getUTCDate()).padStart(2, '0');
  if (format === 'YYYY-MM-DD') return `${yyyy}-${mm}-${dd}`;
  if (format === 'DD/MM/YYYY') return `${dd}/${mm}/${yyyy}`;
  if (format === 'MM/DD/YYYY') return `${mm}/${dd}/${yyyy}`;
  if (format === 'ISO_8601') return date.toISOString();
  throw new TransformError('DATE_FORMAT_UNSUPPORTED', `Unsupported date format: ${format}`);
}

function datePartsInZone(date: Date, timeZone: string): Record<string, string> {
  try {
    return Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(date).map((part) => [part.type, part.value]));
  } catch {
    throw new TransformError('TIMEZONE_INVALID', `Unknown timezone: ${timeZone}`);
  }
}

function parseDateTimeInZone(text: string, timeZone: string): Date {
  if (/(?:Z|[+-]\d{2}:?\d{2})$/i.test(text)) return new Date(text);
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(text);
  if (!match) return new Date(Number.NaN);
  const desired = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), Number(match[4]), Number(match[5]), Number(match[6] ?? 0));
  let guess = desired;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const parts = datePartsInZone(new Date(guess), timeZone);
    const represented = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute), Number(parts.second));
    guess += desired - represented;
  }
  return new Date(guess);
}

function compare(left: JsonValue | undefined, right: JsonValue | undefined, operator: string): boolean {
  let comparison: number;
  try { comparison = decimalValue(left).comparedTo(decimalValue(right)); }
  catch { comparison = stringValue(left).localeCompare(stringValue(right), 'en'); }
  if (operator === 'eq') return comparable(left) === comparable(right);
  if (operator === 'ne') return comparable(left) !== comparable(right);
  if (operator === 'gt') return comparison > 0;
  if (operator === 'gte') return comparison >= 0;
  if (operator === 'lt') return comparison < 0;
  return comparison <= 0;
}

function decimalArithmetic(operator: string, left: JsonValue | undefined, right: JsonValue | undefined): string {
  const a = decimalValue(left);
  const b = decimalValue(right);
  if (operator === 'divide' && b.isZero()) throw new TransformError('DIVISION_BY_ZERO', 'Division by zero is not allowed.');
  if (operator === 'add') return a.plus(b).toString();
  if (operator === 'subtract') return a.minus(b).toString();
  if (operator === 'multiply') return a.times(b).toString();
  return a.dividedBy(b).toString();
}

function evaluate(node: TransformNode, row: Row, budget: Budget, options: Required<RuntimeOptions>): JsonValue | undefined {
  budget.remaining -= 1;
  budget.depth += 1;
  if (budget.remaining < 0) throw new TransformError('RESOURCE_LIMIT', 'Transformation operation budget exceeded.');
  if (budget.depth > options.maxDepth) throw new TransformError('RESOURCE_LIMIT', 'Transformation nesting limit exceeded.');
  const child = (input: TransformNode) => evaluate(input, row, budget, options);
  try {
    switch (node.op) {
      case 'field': return row[node.name];
      case 'literal': return node.value;
      case 'identity': case 'rename': return child(node.input);
      case 'trim': return stringValue(child(node.input)).trim();
      case 'uppercase': return stringValue(child(node.input)).toLocaleUpperCase('en');
      case 'lowercase': return stringValue(child(node.input)).toLocaleLowerCase('en');
      case 'title_case': return stringValue(child(node.input)).toLocaleLowerCase('en').replace(/\b\p{L}/gu, (value) => value.toLocaleUpperCase('en'));
      case 'cast': {
        const value = child(node.input);
        if (node.to === 'string') return stringValue(value);
        if (node.to === 'decimal') return decimalValue(value).toString();
        if (node.to === 'integer') {
          const decimal = decimalValue(value);
          if (!decimal.isInteger()) throw new TransformError('CAST_INVALID', 'Decimal value is not an integer.');
          const number = decimal.toNumber();
          return Number.isSafeInteger(number) ? number : decimal.toFixed(0);
        }
        if (typeof value === 'boolean') return value;
        if (value === 'true' || value === 1 || value === '1') return true;
        if (value === 'false' || value === 0 || value === '0') return false;
        throw new TransformError('CAST_INVALID', 'Value cannot be cast to boolean.');
      }
      case 'null_normalize': { const value = child(node.input); return node.values.some((candidate) => comparable(candidate) === comparable(value)) ? null : value; }
      case 'default': { const value = child(node.input); return nullish(value) ? node.value : value; }
      case 'conditional_default': { const value = child(node.input); return nullish(value) && Boolean(child(node.when)) ? node.value : value; }
      case 'concatenate': return node.inputs.map((input) => stringValue(child(input))).join(node.separator);
      case 'split': return stringValue(child(node.input)).split(node.separator)[node.index] ?? null;
      case 'substring': return stringValue(child(node.input)).slice(node.start, node.length === undefined ? undefined : node.start + node.length);
      case 'regex_extract': return safeRegex(node.pattern).exec(stringValue(child(node.input)).slice(0, options.maxStringLength))?.[node.group] ?? null;
      case 'regex_replace': return stringValue(child(node.input)).slice(0, options.maxStringLength).replace(safeRegex(node.pattern, node.flags), node.replacement);
      case 'lookup': {
        const value = child(node.input); const key = stringValue(value);
        if (Object.hasOwn(node.table, key)) return node.table[key];
        if (node.on_missing === 'keep') return value;
        if (node.on_missing === 'null') return null;
        throw new TransformError('LOOKUP_MISSING', 'Lookup table does not contain the source value.');
      }
      case 'parse_date': return parseDate(child(node.input), node.formats);
      case 'format_date': return formatDate(child(node.input), node.format);
      case 'timezone_convert': {
        const date = parseDateTimeInZone(stringValue(child(node.input)), node.from);
        if (Number.isNaN(date.valueOf())) throw new TransformError('DATE_INVALID', 'Timezone conversion requires an ISO date-time.');
        const parts = datePartsInZone(date, node.to);
        const get = (type: string) => parts[type] ?? '';
        return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}:${get('second')}[${node.to}]`;
      }
      case 'parse_decimal': return parseDecimalText(child(node.input), node.decimal_separator, node.thousands_separator).toString();
      case 'parse_currency': return parseCurrencyText(child(node.input), node.locale).toString();
      case 'currency_to_minor': {
        const decimal = parseCurrencyText(child(node.input));
        const scale = node.scale ?? currencyScale[node.currency.toUpperCase()] ?? 2;
        const rounding = node.rounding === 'half_even' ? Decimal.ROUND_HALF_EVEN : node.rounding === 'down' ? Decimal.ROUND_DOWN : Decimal.ROUND_HALF_UP;
        const minor = decimal.times(new Decimal(10).pow(scale)).toDecimalPlaces(0, rounding);
        const number = minor.toNumber();
        return Number.isSafeInteger(number) ? number : minor.toFixed(0);
      }
      case 'unit_convert': {
        const fromName = stringValue(child(node.unit)).toLowerCase(); const toName = node.to.toLowerCase();
        const from = units[fromName]; const to = units[toName];
        if (!from || !to || from.family !== to.family) throw new TransformError('UNIT_INCOMPATIBLE', 'Units are missing or incompatible.');
        return decimalValue(child(node.value)).times(from.factor).dividedBy(to.factor).toString();
      }
      case 'arithmetic': return decimalArithmetic(node.operator, child(node.left), child(node.right));
      case 'boolean_normalize': {
        const value = child(node.input);
        if (node.true_values.some((candidate) => comparable(candidate) === comparable(value))) return true;
        if (node.false_values.some((candidate) => comparable(candidate) === comparable(value))) return false;
        throw new TransformError('BOOLEAN_UNKNOWN', 'Value is not in either boolean normalization set.');
      }
      case 'conditional': return child(node.condition) ? child(node.then) : child(node.else);
      case 'coalesce': { for (const input of node.inputs) { const value = child(input); if (!nullish(value)) return value; } return null; }
      case 'nested_object': return Object.fromEntries(Object.entries(node.fields).map(([key, input]) => [key, child(input) ?? null]));
      case 'expression': {
        const values = node.args.map(child);
        if (['eq', 'ne', 'gt', 'gte', 'lt', 'lte'].includes(node.operator)) return compare(values[0], values[1], node.operator);
        if (node.operator === 'not') return !values[0];
        if (node.operator === 'and') return values.every(Boolean);
        if (node.operator === 'or') return values.some(Boolean);
        if (values.length < 2) throw new TransformError('EXPRESSION_ARITY', 'Arithmetic expressions require two operands.');
        return decimalArithmetic(node.operator, values[0], values[1]);
      }
    }
  } finally { budget.depth -= 1; }
}

export function executeTransform(node: TransformNode, row: Row, runtimeOptions: RuntimeOptions = {}): JsonValue | undefined {
  const options: Required<RuntimeOptions> = { maxOperations: runtimeOptions.maxOperations ?? 1_000, maxDepth: runtimeOptions.maxDepth ?? 50, maxStringLength: runtimeOptions.maxStringLength ?? 100_000 };
  return evaluate(node, row, { remaining: options.maxOperations, depth: 0 }, options);
}

export type Lineage = { mappingId: string; target: string; sources: string[]; operations: string[] };
export type TransformRecordResult = { output: Record<string, JsonValue>; lineage: Lineage[] };

function assignPath(target: Record<string, JsonValue>, path: string, value: JsonValue): void {
  const parts = path.split('.');
  let cursor: Record<string, JsonValue> = target;
  for (const part of parts.slice(0, -1)) {
    const existing = cursor[part];
    if (existing === undefined) cursor[part] = {};
    if (typeof cursor[part] !== 'object' || cursor[part] === null || Array.isArray(cursor[part])) throw new TransformError('TARGET_PATH_CONFLICT', `Target path conflicts at ${part}.`);
    cursor = cursor[part] as Record<string, JsonValue>;
  }
  const leaf = parts.at(-1);
  if (!leaf) throw new TransformError('TARGET_PATH_INVALID', 'Target path is empty.');
  cursor[leaf] = value;
}

function operations(node: TransformNode): string[] {
  const children: TransformNode[] = [];
  if ('input' in node) children.push(node.input);
  if ('inputs' in node) children.push(...node.inputs);
  if ('left' in node) children.push(node.left, node.right);
  if ('value' in node && typeof node.value === 'object' && node.value !== null && 'op' in node.value) children.push(node.value as TransformNode);
  if ('unit' in node) children.push(node.unit);
  if ('condition' in node) children.push(node.condition, node.then, node.else);
  if ('fields' in node) children.push(...Object.values(node.fields));
  if ('args' in node) children.push(...node.args);
  return [node.op, ...children.flatMap(operations)];
}

export function transformRecord(contract: Contract, row: Row): TransformRecordResult {
  const output: Record<string, JsonValue> = {};
  const lineage: Lineage[] = [];
  for (const mapping of contract.mappings) {
    if (mapping.status === 'rejected' || mapping.status === 'unresolved') continue;
    const value = executeTransform(mapping.transform, row);
    assignPath(output, mapping.target, value ?? null);
    lineage.push({ mappingId: mapping.id, target: mapping.target, sources: mapping.sources, operations: operations(mapping.transform) });
  }
  return { output, lineage };
}
