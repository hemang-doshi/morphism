export type TargetField = { path: string; type: 'string' | 'integer' | 'decimal' | 'boolean' | 'date' | 'timestamp' | 'object' | 'enum'; required: boolean; nullable: boolean; enum?: Array<string | number | boolean | null>; default?: unknown; pattern?: string; minimum?: number; maximum?: number; description?: string; examples?: unknown[]; privacy?: 'public' | 'internal' | 'personal' | 'financial' | 'restricted' };
export type NormalizedTargetSchema = { schema: Record<string, unknown>; fields: TargetField[] };
export class TargetSchemaError extends Error { constructor(public readonly code: string, message: string, public readonly path?: string) { super(message); this.name = 'TargetSchemaError'; } }

const forbiddenKeys = new Set(['__proto__', 'prototype', 'constructor']);
const asRecord = (value: unknown, path: string): Record<string, unknown> => { if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new TargetSchemaError('TARGET_SCHEMA_INVALID', 'Expected an object schema.', path); return value as Record<string, unknown>; };

function resolveRef(root: Record<string, unknown>, schema: Record<string, unknown>, path: string): Record<string, unknown> {
  if (typeof schema.$ref !== 'string') return schema;
  if (!schema.$ref.startsWith('#/')) throw new TargetSchemaError('EXTERNAL_REF_UNSUPPORTED', 'Only local JSON Schema references are supported in V1.', path);
  let value: unknown = root; for (const part of schema.$ref.slice(2).split('/').map((item) => item.replaceAll('~1', '/').replaceAll('~0', '~'))) value = asRecord(value, path)[part];
  return { ...asRecord(value, path), ...Object.fromEntries(Object.entries(schema).filter(([key]) => key !== '$ref')) };
}

function walk(root: Record<string, unknown>, raw: Record<string, unknown>, prefix: string, parentRequired: Set<string>, fields: TargetField[], seen: Set<Record<string, unknown>>, activeRefs = new Set<string>()): void {
  const ref = typeof raw.$ref === 'string' ? raw.$ref : undefined;
  if (ref && activeRefs.has(ref)) throw new TargetSchemaError('CYCLIC_SCHEMA_UNSUPPORTED', 'Recursive target schemas are not supported in V1.', prefix);
  const nextRefs = new Set(activeRefs); if (ref) nextRefs.add(ref);
  const schema = resolveRef(root, raw, prefix || '$'); if (seen.has(schema)) throw new TargetSchemaError('CYCLIC_SCHEMA_UNSUPPORTED', 'Recursive target schemas are not supported in V1.', prefix); seen.add(schema);
  const rawType = schema.type; const types = Array.isArray(rawType) ? rawType : [rawType ?? (schema.properties ? 'object' : 'string')]; const nullable = types.includes('null'); const type = types.find((candidate) => candidate !== 'null');
  if (type === 'array' || schema.items) throw new TargetSchemaError('TARGET_ARRAY_UNSUPPORTED', 'Target arrays are not supported in V1.', prefix);
  if (type === 'object' || schema.properties) {
    if (prefix) fields.push({ path: prefix, type: 'object', required: parentRequired.has(prefix.split('.').at(-1)!), nullable, ...(typeof schema.description === 'string' ? { description: schema.description } : {}) });
    const properties = asRecord(schema.properties ?? {}, prefix || '$'); const required = new Set(Array.isArray(schema.required) ? schema.required.filter((item): item is string => typeof item === 'string') : []);
    for (const [name, child] of Object.entries(properties)) { if (forbiddenKeys.has(name)) throw new TargetSchemaError('TARGET_KEY_UNSAFE', 'Unsafe target field name.', name); walk(root, asRecord(child, `${prefix}.${name}`), prefix ? `${prefix}.${name}` : name, required, fields, new Set(seen), nextRefs); }
    return;
  }
  const enumValues = Array.isArray(schema.enum) ? schema.enum.filter((value): value is string | number | boolean | null => value === null || ['string', 'number', 'boolean'].includes(typeof value)) : undefined;
  const format = schema.format; const targetType: TargetField['type'] = enumValues ? 'enum' : type === 'number' ? 'decimal' : type === 'integer' ? 'integer' : type === 'boolean' ? 'boolean' : format === 'date' ? 'date' : format === 'date-time' ? 'timestamp' : 'string';
  const rawPrivacy = schema['x-morphism-privacy']; const privacy = typeof rawPrivacy === 'string' && ['public', 'internal', 'personal', 'financial', 'restricted'].includes(rawPrivacy) ? rawPrivacy as NonNullable<TargetField['privacy']> : undefined;
  fields.push({ path: prefix, type: targetType, required: parentRequired.has(prefix.split('.').at(-1)!), nullable, ...(enumValues ? { enum: enumValues } : {}), ...(schema.default !== undefined ? { default: schema.default } : {}), ...(typeof schema.pattern === 'string' ? { pattern: schema.pattern } : {}), ...(typeof schema.minimum === 'number' ? { minimum: schema.minimum } : {}), ...(typeof schema.maximum === 'number' ? { maximum: schema.maximum } : {}), ...(typeof schema.description === 'string' ? { description: schema.description } : {}), ...(Array.isArray(schema.examples) ? { examples: schema.examples } : {}), ...(privacy ? { privacy } : {}) });
}

export function importJsonSchema(value: unknown): NormalizedTargetSchema {
  const schema = asRecord(value, '$'); const fields: TargetField[] = []; walk(schema, schema, '', new Set(), fields, new Set()); return { schema, fields };
}

function inferNode(value: unknown): Record<string, unknown> {
  if (Array.isArray(value)) throw new TargetSchemaError('TARGET_ARRAY_UNSUPPORTED', 'Target arrays are not supported in V1.');
  if (value === null) return { type: ['string', 'null'] };
  if (typeof value === 'object') return { type: 'object', properties: Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([key, child]) => { if (forbiddenKeys.has(key)) throw new TargetSchemaError('TARGET_KEY_UNSAFE', 'Unsafe target field name.', key); return [key, inferNode(child)]; })), required: Object.entries(value as Record<string, unknown>).filter(([, child]) => child !== null).map(([key]) => key), additionalProperties: false };
  if (typeof value === 'number') return { type: Number.isInteger(value) ? 'integer' : 'number', examples: [value] };
  if (typeof value === 'boolean') return { type: 'boolean', examples: [value] };
  const text = String(value); const format = /^\d{4}-\d{2}-\d{2}$/.test(text) ? 'date' : /^\d{4}-\d{2}-\d{2}T/.test(text) ? 'date-time' : undefined; return { type: 'string', ...(format ? { format } : {}), examples: [text] };
}

export function inferTargetFromSample(value: unknown): NormalizedTargetSchema { const schema = { $schema: 'https://json-schema.org/draft/2020-12/schema', ...inferNode(value) }; return importJsonSchema(schema); }

export function buildTargetFromFields(fields: TargetField[]): NormalizedTargetSchema {
  const root: Record<string, unknown> = { $schema: 'https://json-schema.org/draft/2020-12/schema', type: 'object', properties: {}, required: [], additionalProperties: false };
  for (const field of fields.filter((item) => item.type !== 'object').sort((left, right) => left.path.localeCompare(right.path, 'en'))) {
    const parts = field.path.split('.'); if (!parts.length || parts.some((part) => !part || forbiddenKeys.has(part))) throw new TargetSchemaError('TARGET_PATH_INVALID', 'Target field path is invalid.', field.path);
    let cursor = root;
    for (const part of parts.slice(0, -1)) { const properties = cursor.properties as Record<string, unknown>; if (!properties[part]) properties[part] = { type: 'object', properties: {}, required: [], additionalProperties: false }; cursor = properties[part] as Record<string, unknown>; }
    const leaf = parts.at(-1)!; const properties = cursor.properties as Record<string, unknown>; const jsonType = field.type === 'decimal' ? 'number' : field.type === 'date' || field.type === 'timestamp' || field.type === 'enum' ? 'string' : field.type;
    properties[leaf] = { type: field.nullable ? [jsonType, 'null'] : jsonType, ...(field.type === 'date' ? { format: 'date' } : {}), ...(field.type === 'timestamp' ? { format: 'date-time' } : {}), ...(field.enum ? { enum: field.enum } : {}), ...(field.default !== undefined ? { default: field.default } : {}), ...(field.pattern ? { pattern: field.pattern } : {}), ...(field.minimum !== undefined ? { minimum: field.minimum } : {}), ...(field.maximum !== undefined ? { maximum: field.maximum } : {}), ...(field.description ? { description: field.description } : {}), ...(field.examples ? { examples: field.examples } : {}), ...(field.privacy ? { 'x-morphism-privacy': field.privacy } : {}) };
    if (field.required) (cursor.required as string[]).push(leaf);
  }
  return importJsonSchema(root);
}
