import { z } from 'zod';

const jsonValueSchema = z.json();
const primitiveSchema = z.union([z.string(), z.number(), z.boolean(), z.null()]);

export const transformSchema: z.ZodType = z.lazy(() =>
  z.discriminatedUnion('op', [
    z.object({ op: z.literal('field'), name: z.string().min(1) }).strict(),
    z.object({ op: z.literal('literal'), value: jsonValueSchema }).strict(),
    ...(['identity', 'rename', 'trim', 'uppercase', 'lowercase', 'title_case'] as const).map((op) => z.object({ op: z.literal(op), input: transformSchema }).strict()),
    z.object({ op: z.literal('cast'), input: transformSchema, to: z.enum(['string', 'integer', 'decimal', 'boolean']) }).strict(),
    z.object({ op: z.literal('null_normalize'), input: transformSchema, values: z.array(primitiveSchema).max(100) }).strict(),
    z.object({ op: z.literal('default'), input: transformSchema, value: jsonValueSchema }).strict(),
    z.object({ op: z.literal('conditional_default'), input: transformSchema, when: transformSchema, value: jsonValueSchema }).strict(),
    z.object({ op: z.literal('concatenate'), inputs: z.array(transformSchema).min(1).max(100), separator: z.string().max(1000) }).strict(),
    z.object({ op: z.literal('split'), input: transformSchema, separator: z.string().min(1).max(100), index: z.number().int().min(0).max(10_000) }).strict(),
    z.object({ op: z.literal('substring'), input: transformSchema, start: z.number().int(), length: z.number().int().nonnegative().optional() }).strict(),
    z.object({ op: z.literal('regex_extract'), input: transformSchema, pattern: z.string().max(1000), group: z.number().int().min(0).max(100) }).strict(),
    z.object({ op: z.literal('regex_replace'), input: transformSchema, pattern: z.string().max(1000), replacement: z.string().max(10_000), flags: z.string().regex(/^[gimsuy]*$/).optional() }).strict(),
    z.object({ op: z.literal('lookup'), input: transformSchema, table: z.record(z.string(), primitiveSchema), on_missing: z.enum(['null', 'keep', 'reject']) }).strict(),
    z.object({ op: z.literal('parse_date'), input: transformSchema, formats: z.array(z.string()).min(1).max(20) }).strict(),
    z.object({ op: z.literal('format_date'), input: transformSchema, format: z.string().min(1) }).strict(),
    z.object({ op: z.literal('timezone_convert'), input: transformSchema, from: z.string().min(1), to: z.string().min(1) }).strict(),
    z.object({ op: z.literal('parse_decimal'), input: transformSchema, decimal_separator: z.enum(['.', ',']).optional(), thousands_separator: z.enum([',', '.', ' ']).optional() }).strict(),
    z.object({ op: z.literal('parse_currency'), input: transformSchema, currency: z.string().length(3), locale: z.string().optional() }).strict(),
    z.object({ op: z.literal('currency_to_minor'), input: transformSchema, currency: z.string().length(3), scale: z.number().int().min(0).max(8).optional(), rounding: z.enum(['half_up', 'half_even', 'down']).optional() }).strict(),
    z.object({ op: z.literal('unit_convert'), value: transformSchema, unit: transformSchema, to: z.string().min(1) }).strict(),
    z.object({ op: z.literal('arithmetic'), operator: z.enum(['add', 'subtract', 'multiply', 'divide']), left: transformSchema, right: transformSchema }).strict(),
    z.object({ op: z.literal('boolean_normalize'), input: transformSchema, true_values: z.array(primitiveSchema), false_values: z.array(primitiveSchema) }).strict(),
    z.object({ op: z.literal('conditional'), condition: transformSchema, then: transformSchema, else: transformSchema }).strict(),
    z.object({ op: z.literal('coalesce'), inputs: z.array(transformSchema).min(1).max(100) }).strict(),
    z.object({ op: z.literal('nested_object'), fields: z.record(z.string(), transformSchema) }).strict(),
    z.object({ op: z.literal('expression'), operator: z.enum(['eq', 'ne', 'gt', 'gte', 'lt', 'lte', 'and', 'or', 'not', 'add', 'subtract', 'multiply', 'divide']), args: z.array(transformSchema).min(1).max(100) }).strict(),
  ]),
);

export const validationRuleSchema = z.discriminatedUnion('op', [
  z.object({ op: z.literal('required') }).strict(),
  z.object({ op: z.literal('type'), type: z.enum(['string', 'integer', 'decimal', 'boolean', 'date', 'object']) }).strict(),
  z.object({ op: z.literal('enum'), values: z.array(primitiveSchema).min(1) }).strict(),
  z.object({ op: z.literal('pattern'), pattern: z.string().max(1000) }).strict(),
  z.object({ op: z.enum(['minimum', 'maximum']), value: z.union([z.string(), z.number()]) }).strict(),
  z.object({ op: z.literal('length'), minimum: z.number().int().nonnegative().optional(), maximum: z.number().int().nonnegative().optional() }).strict(),
  z.object({ op: z.literal('unique') }).strict(),
  z.object({ op: z.literal('cross_field'), left: z.string(), operator: z.enum(['eq', 'ne', 'gt', 'gte', 'lt', 'lte']), right: z.string() }).strict(),
  z.object({ op: z.literal('row_predicate'), expression: transformSchema }).strict(),
  z.object({ op: z.literal('allowed_null_rate'), maximum: z.number().min(0).max(1) }).strict(),
  z.object({ op: z.literal('date_ordering'), before: z.string(), after: z.string() }).strict(),
  z.object({ op: z.literal('decimal_precision'), maximum: z.number().int().nonnegative() }).strict(),
  z.object({ op: z.literal('prohibited_value'), values: z.array(primitiveSchema).min(1) }).strict(),
]);

const fingerprintSchema = z.string().regex(/^sha256:[A-Za-z0-9_-]+$/);

export const mappingSchema = z.object({ id: z.string().min(1), target: z.string().min(1), sources: z.array(z.string()), transform: transformSchema, assumptions: z.array(z.object({ id: z.string(), text: z.string(), evidence_ref: z.string().optional() }).strict()).optional(), aliases: z.array(z.string().min(1)).max(100).optional(), status: z.enum(['unresolved', 'unmapped', 'suggested', 'reviewed', 'approved', 'rejected', 'needs_clarification', 'invalid', 'intentionally_ignored', 'deprecated']), locked: z.boolean().optional(), reversible: z.union([z.boolean(), z.enum(['full', 'partial', 'none'])]), lossy: z.boolean().optional(), suggestion: z.object({ mapping_type: z.enum(['direct','transformed','composite']), deterministic_score: z.number().min(0).max(1), model_score: z.number().min(0).max(1).optional(), combined_confidence: z.number().min(0).max(1), evidence: z.array(z.string()), assumptions: z.array(z.string()), risks: z.array(z.string()), human_approval_required: z.boolean() }).strict().optional() }).strict();

export const contractSchema = z.object({
  spec: z.literal('morphism.contract.v1'),
  metadata: z.object({ name: z.string().min(1), version: z.string().regex(/^\d+\.\d+\.\d+$/), status: z.enum(['draft', 'in_review', 'published']), description: z.string().optional() }).strict(),
  source: z.object({ format: z.enum(['csv', 'tsv', 'xlsx', 'json', 'ndjson']), sheet: z.string().optional(), fingerprint: fingerprintSchema, fields: z.record(z.string(), z.object({ type: z.string().min(1), required: z.boolean().optional(), semantic_hint: z.string().optional(), observed_values: z.array(primitiveSchema).optional() }).strict()) }).strict(),
  target: z.object({ schema_ref: z.string().optional(), fingerprint: fingerprintSchema, required_fields: z.array(z.string()).optional() }).strict(),
  mappings: z.array(mappingSchema),
  validations: z.array(z.object({ id: z.string(), target: z.string().optional(), rule: validationRuleSchema, severity: z.enum(['error', 'warning']), message: z.string().optional() }).strict()),
  reconciliation: z.array(z.object({ id: z.string(), op: z.enum(['row_count', 'null_count', 'unique_count', 'sum', 'minimum', 'maximum', 'identifier_hash']), field: z.string().optional(), expectation: z.string().optional(), expected: z.union([z.string(), z.number()]).optional(), tolerance: z.object({ type: z.enum(['absolute', 'percentage']), value: z.union([z.string(), z.number()]) }).strict().optional(), severity: z.enum(['error', 'info']) }).strict()),
  tests: z.object({ fixtures: z.array(z.object({ input: z.string(), expected: z.string() }).strict()), requirements: z.object({ deterministic_rerun: z.boolean(), mapping_completeness: z.boolean(), target_schema: z.boolean().optional() }).strict() }).strict(),
  quality: z.object({ failure_policy: z.enum(['quarantine', 'reject', 'fail_job']), fixtures: z.array(z.object({ id: z.string().min(1), name: z.string().min(1), input: z.array(z.record(z.string(), jsonValueSchema)), expected: z.array(z.record(z.string(), jsonValueSchema)).optional(), origin: z.enum(['golden', 'generated', 'manual']), accepted: z.boolean(), rationale: z.string().optional() }).strict()), reconciliation_exceptions: z.array(z.object({ id: z.string().min(1), reconciliation_id: z.string().min(1), reason: z.string().min(1), status: z.enum(['requested', 'approved', 'rejected']), requested_by: z.string().min(1), requested_at: z.iso.datetime(), approved_by: z.string().optional(), approved_at: z.iso.datetime().optional() }).strict()) }).strict().optional(),
  approvals: z.object({ policy: z.enum(['self', 'one_reviewer', 'four_eyes']), records: z.array(z.object({ actor: z.string(), role: z.string(), decision: z.enum(['approved', 'rejected']), timestamp: z.iso.datetime() }).strict()) }).strict(),
  compatibility: z.object({ recommended_change: z.enum(['patch', 'minor', 'major']).optional(), confirmed_change: z.enum(['patch', 'minor', 'major']).optional(), runtime_major: z.number().int().positive().optional() }).strict(),
  provenance: z.object({ generated_by: z.string(), application_version: z.string(), ai: z.object({ suggestions_used: z.boolean(), calls: z.array(z.object({ provider: z.string(), model: z.string(), prompt_template: z.string(), context_fingerprint: fingerprintSchema, response_fingerprint: fingerprintSchema }).strict()) }).strict().optional() }).strict(),
}).strict();
