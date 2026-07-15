import {
  transformSchema,
  validationRuleSchema,
  type TransformNode,
  type ValidationRule,
} from '@morphism/contract';
import { z } from 'zod';

export const integrationIntentInputSchema = z
  .object({
    goal: z.string().trim().min(10).max(2_000),
  })
  .strict();

export const integrationEndpointKindSchema = z.enum([
  'file',
  'openapi',
  'postman',
  'sample_json',
  'json_schema',
  'documentation',
  'live_api',
  'database_schema',
  'generated_code',
]);

export const interpretedEndpointDescriptorSchema = z
  .object({
    label: z.string().trim().min(1).max(120),
    kind: integrationEndpointKindSchema,
    format: z.string().trim().min(1).max(40).optional(),
    operation: z.string().trim().min(1).max(160).optional(),
    environment: z.enum(['development', 'staging', 'production']).optional(),
  })
  .strict();

export const integrationIntentResponseSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    purpose: z.string().trim().min(1).max(280),
    sourceDescriptor: interpretedEndpointDescriptorSchema,
    destinationDescriptor: interpretedEndpointDescriptorSchema,
    confidence: z.number().min(0).max(1),
    assumptions: z.array(z.string().trim().min(1).max(240)).max(8),
    clarifications: z.array(z.string().trim().min(1).max(300)).max(5),
  })
  .strict();

export type IntegrationIntentInterpretation = z.infer<typeof integrationIntentResponseSchema>;

export const integrationRuleInputSchema = z
  .object({
    text: z.string().trim().min(5).max(2_000),
  })
  .strict();

const ruleFieldSchema = z
  .string()
  .trim()
  .min(1)
  .max(240)
  .refine(
    (value) =>
      [...value].every((character) => {
        const code = character.charCodeAt(0);
        return code >= 32 && code !== 127;
      }),
    'Field references cannot contain control characters.',
  );
const rulePrimitiveSchema = z.union([
  z.string().max(500),
  z.number(),
  z.boolean(),
  z.null(),
]);
const validationSeveritySchema = z.enum(['error', 'warning']);
const comparisonOperatorSchema = z.enum(['eq', 'ne', 'gt', 'gte', 'lt', 'lte']);
const transformUnaryOperationSchema = z.enum([
  'identity',
  'trim',
  'uppercase',
  'lowercase',
  'title_case',
]);
const timezoneSchema = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(/^(?:UTC|[+-]\d{2}:\d{2}|[A-Za-z_+-]+(?:\/[A-Za-z0-9_+.-]+)+)$/);

export const integrationRuleCandidateSchema = z.union([
  z
    .object({
      kind: z.literal('transform'),
      target: ruleFieldSchema,
      operation: transformUnaryOperationSchema,
      source: ruleFieldSchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal('transform'),
      target: ruleFieldSchema,
      operation: z.literal('cast'),
      source: ruleFieldSchema,
      to: z.enum(['string', 'integer', 'decimal', 'boolean']),
    })
    .strict(),
  z
    .object({
      kind: z.literal('transform'),
      target: ruleFieldSchema,
      operation: z.literal('concatenate'),
      sources: z.array(ruleFieldSchema).min(2).max(10),
      separator: z.string().max(40),
    })
    .strict(),
  z
    .object({
      kind: z.literal('transform'),
      target: ruleFieldSchema,
      operation: z.literal('parse_date'),
      source: ruleFieldSchema,
      formats: z.array(z.string().trim().min(1).max(40)).min(1).max(5),
    })
    .strict(),
  z
    .object({
      kind: z.literal('transform'),
      target: ruleFieldSchema,
      operation: z.literal('timezone_convert'),
      source: ruleFieldSchema,
      from: timezoneSchema,
      to: timezoneSchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal('validation'),
      target: ruleFieldSchema,
      operation: z.enum(['required', 'unique']),
      severity: validationSeveritySchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal('validation'),
      target: ruleFieldSchema,
      operation: z.literal('type'),
      expectedType: z.enum(['string', 'integer', 'decimal', 'boolean', 'date', 'object']),
      severity: validationSeveritySchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal('validation'),
      target: ruleFieldSchema,
      operation: z.enum(['enum', 'prohibited_value']),
      values: z.array(rulePrimitiveSchema).min(1).max(50),
      severity: validationSeveritySchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal('validation'),
      target: ruleFieldSchema,
      operation: z.enum(['minimum', 'maximum']),
      threshold: z.union([z.string().trim().min(1).max(120), z.number()]),
      severity: validationSeveritySchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal('validation'),
      target: ruleFieldSchema,
      operation: z.literal('length'),
      minimum: z.number().int().nonnegative().max(1_000_000).nullable(),
      maximum: z.number().int().nonnegative().max(1_000_000).nullable(),
      severity: validationSeveritySchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal('validation'),
      target: ruleFieldSchema,
      operation: z.literal('cross_field'),
      left: ruleFieldSchema,
      operator: comparisonOperatorSchema,
      right: ruleFieldSchema,
      severity: validationSeveritySchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal('validation'),
      target: ruleFieldSchema,
      operation: z.literal('allowed_null_rate'),
      maximum: z.number().min(0).max(1),
      severity: validationSeveritySchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal('validation'),
      target: ruleFieldSchema,
      operation: z.literal('date_ordering'),
      before: ruleFieldSchema,
      after: ruleFieldSchema,
      severity: validationSeveritySchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal('validation'),
      target: ruleFieldSchema,
      operation: z.literal('decimal_precision'),
      maximum: z.number().int().nonnegative().max(100),
      severity: validationSeveritySchema,
    })
    .strict(),
]);

export const ruleInterpretationResponseSchema = z.discriminatedUnion('status', [
  z
    .object({
      status: z.literal('ready'),
      candidate: integrationRuleCandidateSchema,
      confidence: z.number().min(0).max(1),
      assumptions: z.array(z.string().trim().min(1).max(240)).max(8),
      question: z.null(),
    })
    .strict(),
  z
    .object({
      status: z.literal('needs_confirmation'),
      candidate: integrationRuleCandidateSchema,
      confidence: z.number().min(0).max(1),
      assumptions: z.array(z.string().trim().min(1).max(240)).max(8),
      question: z.string().trim().min(1).max(300),
    })
    .strict(),
]);

export type IntegrationRuleCandidate = z.infer<typeof integrationRuleCandidateSchema>;
export type MaterializedIntegrationRule =
  | { kind: 'transform'; target: string; transform: TransformNode }
  | {
      kind: 'validation';
      target: string;
      rule: ValidationRule;
      severity: 'error' | 'warning';
    };
export type IntegrationRuleInterpretation =
  | {
      status: 'ready';
      structured: MaterializedIntegrationRule;
      confidence: number;
      assumptions: string[];
      question: null;
    }
  | {
      status: 'needs_confirmation';
      structured: MaterializedIntegrationRule;
      confidence: number;
      assumptions: string[];
      question: string;
    };

export const materializedIntegrationRuleSchema = z.discriminatedUnion('kind', [
  z
    .object({ kind: z.literal('transform'), target: ruleFieldSchema, transform: transformSchema })
    .strict(),
  z
    .object({
      kind: z.literal('validation'),
      target: ruleFieldSchema,
      rule: validationRuleSchema,
      severity: validationSeveritySchema,
    })
    .strict(),
]);

export function materializeIntegrationRuleCandidate(
  candidate: IntegrationRuleCandidate,
): MaterializedIntegrationRule {
  if (candidate.kind === 'transform') {
    let transform: TransformNode;
    switch (candidate.operation) {
      case 'identity':
        transform = { op: 'identity', input: { op: 'field', name: candidate.source } };
        break;
      case 'trim':
      case 'uppercase':
      case 'lowercase':
      case 'title_case':
        transform = {
          op: candidate.operation,
          input: { op: 'field', name: candidate.source },
        };
        break;
      case 'cast':
        transform = {
          op: 'cast',
          input: { op: 'field', name: candidate.source },
          to: candidate.to,
        };
        break;
      case 'concatenate':
        transform = {
          op: 'concatenate',
          inputs: candidate.sources.map((name) => ({ op: 'field', name })),
          separator: candidate.separator,
        };
        break;
      case 'parse_date':
        transform = {
          op: 'parse_date',
          input: { op: 'field', name: candidate.source },
          formats: candidate.formats,
        };
        break;
      case 'timezone_convert':
        transform = {
          op: 'timezone_convert',
          input: { op: 'field', name: candidate.source },
          from: candidate.from,
          to: candidate.to,
        };
        break;
    }
    return materializedIntegrationRuleSchema.parse({
      kind: 'transform',
      target: candidate.target,
      transform: transformSchema.parse(transform),
    }) as MaterializedIntegrationRule;
  }

  let rule: ValidationRule;
  switch (candidate.operation) {
    case 'required':
    case 'unique':
      rule = { op: candidate.operation };
      break;
    case 'type':
      rule = { op: 'type', type: candidate.expectedType };
      break;
    case 'enum':
    case 'prohibited_value':
      rule = { op: candidate.operation, values: candidate.values };
      break;
    case 'minimum':
    case 'maximum':
      rule = { op: candidate.operation, value: candidate.threshold };
      break;
    case 'length':
      if (candidate.minimum === null && candidate.maximum === null)
        throw new Error('Length validation requires a minimum or maximum.');
      if (
        candidate.minimum !== null &&
        candidate.maximum !== null &&
        candidate.minimum > candidate.maximum
      )
        throw new Error('Length validation minimum cannot exceed its maximum.');
      rule = {
        op: 'length',
        ...(candidate.minimum === null ? {} : { minimum: candidate.minimum }),
        ...(candidate.maximum === null ? {} : { maximum: candidate.maximum }),
      };
      break;
    case 'cross_field':
      rule = {
        op: 'cross_field',
        left: candidate.left,
        operator: candidate.operator,
        right: candidate.right,
      };
      break;
    case 'allowed_null_rate':
      rule = { op: 'allowed_null_rate', maximum: candidate.maximum };
      break;
    case 'date_ordering':
      rule = { op: 'date_ordering', before: candidate.before, after: candidate.after };
      break;
    case 'decimal_precision':
      rule = { op: 'decimal_precision', maximum: candidate.maximum };
      break;
  }
  return materializedIntegrationRuleSchema.parse({
    kind: 'validation',
    target: candidate.target,
    rule: validationRuleSchema.parse(rule),
    severity: candidate.severity,
  }) as MaterializedIntegrationRule;
}
