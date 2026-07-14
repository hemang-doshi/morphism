import { createHash } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

import { createAnthropic } from '@ai-sdk/anthropic';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
// AI SDK 6 consumes provider specification v3. Keep @ai-sdk/mistral on 3.x;
// Mistral 4.x emits specification v4 models that this core cannot execute.
import { createMistral } from '@ai-sdk/mistral';
import { createOpenAI } from '@ai-sdk/openai';
import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import { transformSchema, type TransformNode } from '@morphism/contract';
import type { HeuristicSuggestion } from '@morphism/matcher';
import type { TargetField } from '@morphism/schema';
import { detectSensitiveValue } from '@morphism/security';
import { generateText, Output, type LanguageModel } from 'ai';
import { z } from 'zod';

import {
  integrationIntentInputSchema,
  integrationIntentResponseSchema,
  integrationRuleInputSchema,
  materializeIntegrationRuleCandidate,
  ruleInterpretationResponseSchema,
  type IntegrationIntentInterpretation,
  type IntegrationRuleInterpretation,
} from './interpretation.js';

export {
  integrationEndpointKindSchema,
  integrationIntentInputSchema,
  integrationIntentResponseSchema,
  integrationRuleCandidateSchema,
  integrationRuleInputSchema,
  interpretedEndpointDescriptorSchema,
  materializeIntegrationRuleCandidate,
  materializedIntegrationRuleSchema,
  ruleInterpretationResponseSchema,
} from './interpretation.js';
export type {
  IntegrationIntentInterpretation,
  IntegrationRuleCandidate,
  IntegrationRuleInterpretation,
  MaterializedIntegrationRule,
} from './interpretation.js';

export type ProviderKind =
  | 'openai'
  | 'anthropic'
  | 'gemini'
  | 'mistral'
  | 'openai_compatible';
export type ProviderConfig = {
  id: string;
  provider: ProviderKind;
  model: string;
  endpoint?: string;
  organisationId?: string;
  projectId?: string;
  inputPricePerMillion?: number;
  outputPricePerMillion?: number;
  privacyAcknowledged: boolean;
  customEndpointAcknowledged?: boolean;
  retentionWarning: string;
};
export type PrivacyField = {
  name: string;
  type: string;
  description?: string;
  nullRate: number;
  uniqueRate: number;
  patterns: string[];
  samples: unknown[];
  masked: boolean;
};
export type PrivacyPreview = {
  provider: ProviderKind;
  model: string;
  endpointHost: string;
  promptTemplateVersion: 'mapping-v2';
  fields: PrivacyField[];
  excluded: Array<{ name: string; reason: string }>;
  targetFields: Array<{ path: string; type: string; required: boolean; description?: string }>;
  outboundPayload: Record<string, unknown>;
  estimatedInputTokens: number;
  estimatedOutputTokens: number;
  estimatedCost?: number;
  contextFingerprint: string;
  retentionWarning: string;
  rawValuesIncluded: false;
};
export type ProfileFieldForAI = {
  name: string;
  inferredType: string;
  description?: string;
  nullPercentage: number;
  uniquePercentage: number;
  patterns: string[];
  maskedSamples: unknown[];
  sensitiveKinds: string[];
  candidateSecret: boolean;
  neverShareable: boolean;
};
export type ModelCapabilities = {
  inputTokenLimit?: number;
  outputTokenLimit?: number;
  supportsStructuredOutput: boolean;
  discoveredAt: string;
  source: 'provider' | 'fallback';
};
export type ProviderRuntimeOptions = {
  maxOutputTokens?: number;
  abortSignal?: AbortSignal;
};

export const interpretationProvenanceSchema = z
  .object({
    provider: z.enum(['openai', 'anthropic', 'gemini', 'mistral', 'openai_compatible']),
    model: z.string().min(1).max(240),
    promptTemplate: z.enum(['integration-intent-v1', 'integration-rule-v1']),
    contextFingerprint: z.string().regex(/^sha256:[a-f0-9]{64}$/),
    responseFingerprint: z.string().regex(/^sha256:[a-f0-9]{64}$/),
  })
  .strict();
export type InterpretationProvenance = z.infer<typeof interpretationProvenanceSchema>;

export class ProviderCapabilityError extends Error {
  constructor(
    message: string,
    public readonly statusCode?: number,
  ) {
    super(message);
    this.name = 'ProviderCapabilityError';
  }
}

const capabilityCache = new Map<string, { value: ModelCapabilities; expiresAt: number }>();
const CAPABILITY_CACHE_MS = 60 * 60 * 1000;
export const PROVIDER_ATTEMPT_TIMEOUT_MS = 120_000;

export const aiProposalSchema = z
  .object({
    id: z.string().min(1),
    target: z.string().min(1),
    sources: z.array(z.string().min(1)).min(1).max(20),
    transform: transformSchema,
    modelConfidence: z.number().min(0).max(1),
    evidence: z.array(z.string()).max(20),
    assumptions: z.array(z.string()).max(20),
    risks: z.array(z.string()).max(20),
    clarificationQuestion: z.string().max(500).optional(),
  })
  .strict();
export const aiResponseSchema = z
  .object({
    proposals: z.array(aiProposalSchema).max(500),
    clarifications: z
      .array(
        z
          .object({
            id: z.string(),
            question: z.string().min(1).max(500),
            targets: z.array(z.string()),
            sources: z.array(z.string()),
          })
          .strict(),
      )
      .max(100),
  })
  .strict()
  .superRefine((value, context) => {
    for (const duplicate of duplicates(value.proposals, (proposal) => proposal.id))
      context.addIssue({
        code: 'custom',
        path: ['proposals', duplicate.index, 'id'],
        message: `Duplicate AI proposal id "${duplicate.value}".`,
      });
    for (const duplicate of duplicates(value.proposals, (proposal) => proposal.target))
      context.addIssue({
        code: 'custom',
        path: ['proposals', duplicate.index, 'target'],
        message: `Duplicate AI proposal target "${duplicate.value}".`,
      });
    for (const duplicate of duplicates(
      value.clarifications,
      (clarification) => clarification.id,
    ))
      context.addIssue({
        code: 'custom',
        path: ['clarifications', duplicate.index, 'id'],
        message: `Duplicate AI clarification id "${duplicate.value}".`,
      });
  });
export type AIResponse = z.infer<typeof aiResponseSchema>;

// Every provider receives the same bounded semantic recipe. The recursive
// Morphism transform AST is materialized and validated locally so provider
// schema dialects never need to represent it.
const geminiIntentSchema = z.enum([
  'direct',
  'normalize_text',
  'cast',
  'parse_date',
  'arithmetic',
  'currency_amount',
]);
const geminiOperationSchema = z.enum([
  'none',
  'trim',
  'uppercase',
  'lowercase',
  'title_case',
  'cast_string',
  'cast_integer',
  'cast_decimal',
  'cast_boolean',
]);
const geminiArithmeticOperatorSchema = z.enum(['none', 'add', 'subtract', 'multiply', 'divide']);
const geminiSourceRoleSchema = z.enum(['primary', 'tax', 'rate', 'component']);
const mappingRecipeResponseSchema = z
  .object({
    proposals: z
      .array(
        z
          .object({
            id: z.string(),
            target: z.string(),
            intent: geminiIntentSchema,
            sources: z
              .array(
                z
                  .object({
                    field: z.string(),
                    role: geminiSourceRoleSchema,
                    semantic: z.string(),
                  })
                  .strict(),
              )
              .min(1)
              .max(3),
            operation: geminiOperationSchema,
            arithmeticOperator: geminiArithmeticOperatorSchema,
            dateFormats: z.array(z.string()).max(5),
            modelConfidence: z.number(),
            evidence: z.array(z.string()),
            assumptions: z.array(z.string()),
            risks: z.array(z.string()),
          })
          .strict(),
      )
      .max(500),
    clarifications: z
      .array(
        z
          .object({
            id: z.string(),
            question: z.string(),
            targets: z.array(z.string()),
            sources: z.array(z.string()),
          })
          .strict(),
      )
      .max(100),
  })
  .strict()
  .superRefine((value, context) => {
    for (const duplicate of duplicates(value.proposals, (proposal) => proposal.id))
      context.addIssue({
        code: 'custom',
        path: ['proposals', duplicate.index, 'id'],
        message: `Duplicate AI proposal id "${duplicate.value}".`,
      });
    for (const duplicate of duplicates(value.proposals, (proposal) => proposal.target))
      context.addIssue({
        code: 'custom',
        path: ['proposals', duplicate.index, 'target'],
        message: `Duplicate AI proposal target "${duplicate.value}".`,
      });
    for (const duplicate of duplicates(
      value.clarifications,
      (clarification) => clarification.id,
    ))
      context.addIssue({
        code: 'custom',
        path: ['clarifications', duplicate.index, 'id'],
        message: `Duplicate AI clarification id "${duplicate.value}".`,
      });
  });
type MappingRecipeResponse = z.infer<typeof mappingRecipeResponseSchema>;

export async function resolveModelCapabilities(
  config: ProviderConfig,
  secret: string,
  input: { fetch?: typeof fetch; now?: () => number; signal?: AbortSignal } = {},
): Promise<ModelCapabilities> {
  if (config.provider !== 'gemini')
    return {
      supportsStructuredOutput: config.provider !== 'openai_compatible',
      discoveredAt: new Date().toISOString(),
      source: 'fallback',
    };
  const now = input.now?.() ?? Date.now();
  const key = `${config.provider}:${config.model.replace(/^models\//, '')}`;
  const cached = capabilityCache.get(key);
  if (cached && cached.expiresAt > now) return cached.value;
  const model = config.model.replace(/^models\//, '');
  const response = await (input.fetch ?? fetch)(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}`,
    {
      headers: { 'x-goog-api-key': secret },
      ...(input.signal ? { signal: input.signal } : {}),
    },
  );
  if (!response.ok) {
    const message = await providerErrorMessage(response);
    throw new ProviderCapabilityError(
      `Gemini model capabilities could not be loaded${message ? `: ${message}` : '.'}`,
      response.status,
    );
  }
  const payload = (await response.json()) as {
    inputTokenLimit?: unknown;
    outputTokenLimit?: unknown;
  };
  const outputTokenLimit = positiveInteger(payload.outputTokenLimit);
  if (!outputTokenLimit)
    throw new ProviderCapabilityError('Gemini model did not report an output token limit.');
  const inputTokenLimit = positiveInteger(payload.inputTokenLimit);
  const value: ModelCapabilities = {
    ...(inputTokenLimit ? { inputTokenLimit } : {}),
    outputTokenLimit,
    supportsStructuredOutput: true,
    discoveredAt: new Date(now).toISOString(),
    source: 'provider',
  };
  capabilityCache.set(key, { value, expiresAt: now + CAPABILITY_CACHE_MS });
  return value;
}

export function clearModelCapabilityCache(): void {
  capabilityCache.clear();
}

export function providerEndpoint(config: ProviderConfig): string {
  if (config.provider === 'openai') return 'https://api.openai.com/v1';
  if (config.provider === 'anthropic') return 'https://api.anthropic.com';
  if (config.provider === 'gemini') return 'https://generativelanguage.googleapis.com';
  if (config.provider === 'mistral') return 'https://api.mistral.ai/v1';
  return config.endpoint ?? '';
}

export function preparePrivacyPreview(input: {
  config: ProviderConfig;
  sourceFields: ProfileFieldForAI[];
  targetFields: TargetField[];
  businessContext?: { goal?: string; rules?: string[] } | undefined;
  excludedFields?: string[];
  excludedSamples?: Record<string, number[]>;
}): PrivacyPreview {
  const excludedNames = new Set(input.excludedFields ?? []);
  const fields: PrivacyField[] = [];
  const excluded: Array<{ name: string; reason: string }> = [];
  for (const field of input.sourceFields) {
    const reason = field.neverShareable
      ? 'Marked never shareable'
      : field.candidateSecret || field.sensitiveKinds.includes('secret')
        ? 'Detected secret'
        : field.sensitiveKinds.some((kind) => kind === 'restricted')
          ? 'Restricted classification'
          : excludedNames.has(field.name)
            ? 'Removed by user'
            : undefined;
    if (reason) {
      excluded.push({ name: field.name, reason });
      continue;
    }
    const removed = new Set(input.excludedSamples?.[field.name] ?? []);
    const samples = field.maskedSamples
      .filter((_, index) => !removed.has(index))
      .slice(0, 5)
      .map((value) => {
        if (typeof value === 'string' && /^<[A-Z][A-Z_]*>$/.test(value)) return value;
        const scan = detectSensitiveValue(value, field.name);
        if (scan.some((item) => item.blocksExternalTransmission)) return '<SECRET>';
        return scan[0]?.token ?? sampleTypeToken(value, field.inferredType);
      });
    fields.push({
      name: field.name,
      type: field.inferredType,
      ...(field.description ? { description: field.description } : {}),
      nullRate: field.nullPercentage,
      uniqueRate: field.uniquePercentage,
      patterns: field.patterns.slice(0, 5),
      samples,
      masked: samples.length > 0,
    });
  }
  const targetFields = input.targetFields
    .filter((field) => field.type !== 'object')
    .map((field) => ({
      path: field.path,
      type: field.type,
      required: field.required,
      ...(field.description ? { description: field.description } : {}),
    }));
  const outboundPayload = {
    task: 'mapping_suggestions',
    promptTemplateVersion: 'mapping-v2',
    ...(input.businessContext?.goal || input.businessContext?.rules?.length
      ? {
          context: {
            ...(input.businessContext.goal ? { goal: input.businessContext.goal } : {}),
            ...(input.businessContext.rules?.length
              ? { rules: input.businessContext.rules }
              : {}),
          },
        }
      : {}),
    source: { fields },
    target: { fields: targetFields },
    rules: {
      supportedTransforms: 'morphism.contract.v1',
      neverApprove: true,
      rawValuesIncluded: false,
    },
  };
  const serialized = stableStringify(outboundPayload);
  const estimatedInputTokens = Math.ceil(serialized.length / 4);
  const estimatedOutputTokens = 0;
  const estimatedCost =
    input.config.inputPricePerMillion !== undefined &&
    input.config.outputPricePerMillion !== undefined &&
    estimatedOutputTokens > 0
      ? (estimatedInputTokens / 1_000_000) * input.config.inputPricePerMillion +
        (estimatedOutputTokens / 1_000_000) * input.config.outputPricePerMillion
      : undefined;
  return {
    provider: input.config.provider,
    model: input.config.model,
    endpointHost: new URL(providerEndpoint(input.config)).host,
    promptTemplateVersion: 'mapping-v2',
    fields,
    excluded,
    targetFields,
    outboundPayload,
    estimatedInputTokens,
    estimatedOutputTokens,
    ...(estimatedCost !== undefined
      ? { estimatedCost: Math.round(estimatedCost * 1e6) / 1e6 }
      : {}),
    contextFingerprint: fingerprint(serialized),
    retentionWarning: input.config.retentionWarning,
    rawValuesIncluded: false,
  };
}

export function validateAIResponse(
  value: unknown,
  sourceNames: Set<string>,
  targetNames: Set<string>,
): AIResponse {
  const parsed = aiResponseSchema.parse(value);
  for (const proposal of parsed.proposals) {
    if (!targetNames.has(proposal.target))
      throw new Error(`AI proposal references unknown target ${proposal.target}.`);
    if (proposal.sources.some((source) => !sourceNames.has(source)))
      throw new Error(`AI proposal for ${proposal.target} references an unknown source.`);
    const fields = collectTransformFields(proposal.transform as TransformNode);
    if (fields.some((field) => !sourceNames.has(field)))
      throw new Error(`AI transformation for ${proposal.target} references an unknown source.`);
  }
  return parsed;
}

export type CombinedMappingProposal = {
  id: string;
  target: string;
  sources: string[];
  transform: TransformNode;
  status: 'approved' | 'suggested' | 'needs_clarification' | 'invalid';
  locked?: true;
  reversible: 'full' | 'partial' | 'none';
  lossy: boolean;
  suggestion: {
    mapping_type: 'direct' | 'transformed' | 'composite';
    deterministic_score: number;
    model_score?: number;
    combined_confidence: number;
    evidence: string[];
    assumptions: string[];
    risks: string[];
    human_approval_required: boolean;
  };
};

function isSafeAutomaticTransform(transform: TransformNode): boolean {
  return (
    transform.op === 'identity' ||
    transform.op === 'trim' ||
    (transform.op === 'cast' && transform.to === 'string')
  );
}

export function combineAIWithDeterministic(
  response: AIResponse,
  deterministic: HeuristicSuggestion[],
): CombinedMappingProposal[] {
  const providerByTarget = new Map(
    response.proposals.map((proposal) => [proposal.target, proposal] as const),
  );
  const clarificationTargets = new Set(
    response.clarifications.flatMap((clarification) => clarification.targets),
  );

  const combineProviderProposal = (
    proposal: AIResponse['proposals'][number],
    baseline: HeuristicSuggestion | undefined,
  ): CombinedMappingProposal => {
    const transform = proposal.transform as TransformNode;
    const deterministicScore = baseline?.deterministicScore ?? 0;
    const deterministicDisagrees =
      Boolean(baseline) &&
      (baseline!.sources.length !== proposal.sources.length ||
        baseline!.sources.some((source) => !proposal.sources.includes(source)));
    const aiResolvesDeterministicAmbiguity =
      proposal.modelConfidence >= 0.9 &&
      !proposal.clarificationQuestion &&
      proposal.assumptions.length === 0 &&
      isSafeAutomaticTransform(transform) &&
      !proposal.risks.some((risk) => /ambig|conflict|unknown|disagree/i.test(risk));
    const disagreementRequiresReview =
      deterministicDisagrees && !aiResolvesDeterministicAmbiguity;
    const risks = [
      ...proposal.risks,
      ...(disagreementRequiresReview
        ? ['AI source selection disagrees with the deterministic candidate; human review is required.']
        : []),
    ];
    const combinedWeight = baseline
      ? baseline.confidenceState === 'clarification'
        ? deterministicScore * 0.35 + proposal.modelConfidence * 0.65
        : deterministicScore * 0.8 + proposal.modelConfidence * 0.2
      : proposal.modelConfidence;
    const combined = Math.round(combinedWeight * 1000) / 1000;
    const ambiguous =
      Boolean(proposal.clarificationQuestion) ||
      disagreementRequiresReview ||
      risks.some((risk) => /ambig|conflict|unknown|disagree/i.test(risk));
    const autoResolved =
      !ambiguous &&
      (combined >= 0.8 || proposal.modelConfidence >= 0.95) &&
      proposal.modelConfidence >= 0.9 &&
      proposal.assumptions.length === 0 &&
      risks.length === 0 &&
      isSafeAutomaticTransform(transform);
    return {
      id: proposal.id,
      target: proposal.target,
      sources: proposal.sources,
      transform,
      status: autoResolved
        ? 'approved'
        : combined < 0.7 || ambiguous
          ? 'needs_clarification'
          : 'suggested',
      ...(autoResolved ? { locked: true as const } : {}),
      reversible: 'partial',
      lossy: false,
      suggestion: {
        mapping_type:
          proposal.sources.length > 1
            ? 'composite'
            : transform.op === 'identity'
              ? 'direct'
              : 'transformed',
        deterministic_score: deterministicScore,
        model_score: proposal.modelConfidence,
        combined_confidence: combined,
        evidence: proposal.evidence,
        assumptions: proposal.assumptions,
        risks,
        human_approval_required: !autoResolved,
      },
    };
  };

  const combined: CombinedMappingProposal[] = deterministic.map((baseline) => {
    const providerProposal = providerByTarget.get(baseline.target);
    if (providerProposal) return combineProviderProposal(providerProposal, baseline);

    const providerRequestedClarification = clarificationTargets.has(baseline.target);
    const risks = [
      ...baseline.risks,
      ...(providerRequestedClarification
        ? ['AI requested clarification for this target; human review is required.']
        : []),
    ];
    const approved = baseline.autoApprovable && !providerRequestedClarification;
    const status = approved
      ? ('approved' as const)
      : baseline.confidenceState === 'invalid'
        ? ('invalid' as const)
        : providerRequestedClarification ||
            baseline.confidenceState === 'clarification' ||
            baseline.confidenceState === 'unmapped'
          ? ('needs_clarification' as const)
          : ('suggested' as const);
    return {
      id: baseline.id,
      target: baseline.target,
      sources: baseline.sources,
      transform: baseline.transform,
      status,
      ...(approved ? { locked: true as const } : {}),
      reversible: baseline.reversible,
      lossy: baseline.lossy,
      suggestion: {
        mapping_type: baseline.mappingType,
        deterministic_score: baseline.deterministicScore,
        combined_confidence: baseline.combinedConfidence,
        evidence: baseline.evidence,
        assumptions: baseline.assumptions,
        risks,
        human_approval_required: !approved,
      },
    };
  });

  for (const proposal of response.proposals) {
    if (!deterministic.some((baseline) => baseline.target === proposal.target))
      combined.push(combineProviderProposal(proposal, undefined));
  }
  return combined;
}

export async function runMappingAI(input: {
  config: ProviderConfig;
  secret: string;
  preview: PrivacyPreview;
  sourceNames: Set<string>;
  targetNames: Set<string>;
  model?: LanguageModel;
  runtime?: ProviderRuntimeOptions;
}): Promise<{
  response: AIResponse;
  usage: { inputTokens: number; outputTokens: number };
  responseFingerprint: string;
}> {
  if (
    input.preview.contextFingerprint !== fingerprint(stableStringify(input.preview.outboundPayload))
  )
    throw new Error('Privacy Preview fingerprint no longer matches the outbound payload.');
  const model = input.model ?? (await createProviderModel(input.config, input.secret));
  const system =
    'You propose only safe Morphism semantic mapping recipes. Never approve, publish, execute, reveal secrets, or invent source/target fields. Return one JSON object with exactly `proposals` and `clarifications`, with no Markdown. Evaluate every target path exactly once: return either one proposal or one clarification for it. Ask a human only when the supplied field metadata and business context are genuinely insufficient or conflicting; do not ask merely because deterministic name matching could be ambiguous. Every proposal must use exact source field names and target paths from the context. `sources` contains one to three candidates with a role of primary, tax, rate, or component and a short semantic explanation. Use intent direct, normalize_text, cast, parse_date, arithmetic, or currency_amount. Use operation none, trim, uppercase, lowercase, title_case, cast_string, cast_integer, cast_decimal, or cast_boolean. An explicit source whose semantic meaning matches the target always wins over a derivation: map an available subtotal, tax, total, net, gross, billing, shipping, pickup, or delivery field directly. Business context rules override weaker name similarity when they explicitly identify canonical or historical fields. Use arithmetic only when no explicitly matching source exists. For currency_amount, choose an already semantically matching net or gross source; when an explicit matching NET or GROSS field exists, use that direct field instead of deriving it from other monetary fields. If tax treatment is uncertain, omit the proposal and add a clarification. Use empty dateFormats except parse_date. Never invent an unsupported conversion.';
  const result = await generateText({
    model,
    output: Output.object({ schema: mappingRecipeResponseSchema }),
    system,
    prompt: stableStringify(input.preview.outboundPayload),
    temperature: 0,
    ...(input.runtime?.maxOutputTokens
      ? { maxOutputTokens: input.runtime.maxOutputTokens }
      : {}),
    ...mappingProviderOptions(input.config),
    // AI analysis owns its retry policy so one task means at most three
    // provider attempts, rather than three nested SDK retries per task.
    maxRetries: 0,
    abortSignal: input.runtime?.abortSignal ?? AbortSignal.timeout(PROVIDER_ATTEMPT_TIMEOUT_MS),
  });
  const response = validateAIResponse(
    materializeMappingRecipeResponse(
      mappingRecipeResponseSchema.parse(result.output),
      input.sourceNames,
      input.targetNames,
    ),
    input.sourceNames,
    input.targetNames,
  );
  return {
    response,
    usage: {
      inputTokens: tokenNumber(result.usage.inputTokens),
      outputTokens: tokenNumber(result.usage.outputTokens),
    },
    responseFingerprint: fingerprint(stableStringify(response)),
  };
}

export async function interpretIntegrationIntent(input: {
  config: ProviderConfig;
  secret: string;
  goal: string;
  model?: LanguageModel;
  runtime?: ProviderRuntimeOptions;
}): Promise<{
  interpretation: IntegrationIntentInterpretation;
  usage: { inputTokens: number; outputTokens: number };
  provenance: InterpretationProvenance;
}> {
  const request = integrationIntentInputSchema.parse({ goal: input.goal });
  if (
    detectSensitiveValue(request.goal, 'integration goal').some(
      (detection) => detection.blocksExternalTransmission,
    )
  )
    throw new Error('Integration goal contains a credential or secret and cannot be sent.');

  const context = { goal: request.goal };
  const serializedContext = stableStringify(context);
  const model = input.model ?? (await createProviderModel(input.config, input.secret));
  const result = await generateText({
    model,
    output: Output.object({
      schema: integrationIntentResponseSchema,
      name: 'morphism_integration_intent',
      description: 'A bounded Integration name, purpose, and source/destination description.',
    }),
    system:
      'Describe one Morphism Integration from the supplied goal. Return conclusions only, never hidden reasoning, chain-of-thought, credentials, contract contents, or invented connector capability. Use only the allowed endpoint kinds. Keep assumptions explicit and ask a clarification when the goal does not establish a consequential detail.',
    prompt: serializedContext,
    temperature: 0,
    maxOutputTokens: boundedOutputTokens(input.runtime?.maxOutputTokens, 700, 900),
    ...mappingProviderOptions(input.config),
    maxRetries: 0,
    abortSignal: input.runtime?.abortSignal ?? AbortSignal.timeout(PROVIDER_ATTEMPT_TIMEOUT_MS),
  });
  const interpretation = integrationIntentResponseSchema.parse(result.output);
  return {
    interpretation,
    usage: {
      inputTokens: tokenNumber(result.usage.inputTokens),
      outputTokens: tokenNumber(result.usage.outputTokens),
    },
    provenance: interpretationProvenanceSchema.parse({
      provider: input.config.provider,
      model: input.config.model,
      promptTemplate: 'integration-intent-v1',
      contextFingerprint: fingerprint(serializedContext),
      responseFingerprint: fingerprint(stableStringify(interpretation)),
    }),
  };
}

export async function interpretIntegrationRule(input: {
  config: ProviderConfig;
  secret: string;
  text: string;
  model?: LanguageModel;
  runtime?: ProviderRuntimeOptions;
}): Promise<{
  interpretation: IntegrationRuleInterpretation;
  usage: { inputTokens: number; outputTokens: number };
  provenance: InterpretationProvenance;
}> {
  const request = integrationRuleInputSchema.parse({ text: input.text });
  if (
    detectSensitiveValue(request.text, 'integration rule').some(
      (detection) => detection.blocksExternalTransmission,
    )
  )
    throw new Error('Integration rule contains a credential or secret and cannot be sent.');

  const context = { rule: request.text };
  const serializedContext = stableStringify(context);
  const model = input.model ?? (await createProviderModel(input.config, input.secret));
  const result = await generateText({
    model,
    output: Output.object({
      schema: ruleInterpretationResponseSchema,
      name: 'morphism_integration_rule',
      description: 'A closed Morphism transform or validation recipe with confirmation state.',
    }),
    system:
      'Interpret one natural-language Morphism rule. Return conclusions only, never hidden reasoning, chain-of-thought, executable code, regex, provider data, or unsupported operations. Use exactly one allowed candidate. If any field, timezone, format, threshold, enum, or business meaning is consequentially ambiguous, return needs_confirmation with the safest valid closed candidate and one concrete question. Never activate or approve the rule.',
    prompt: serializedContext,
    temperature: 0,
    maxOutputTokens: boundedOutputTokens(input.runtime?.maxOutputTokens, 900, 1_200),
    ...mappingProviderOptions(input.config),
    maxRetries: 0,
    abortSignal: input.runtime?.abortSignal ?? AbortSignal.timeout(PROVIDER_ATTEMPT_TIMEOUT_MS),
  });
  const response = ruleInterpretationResponseSchema.parse(result.output);
  const structured = materializeIntegrationRuleCandidate(response.candidate);
  const interpretation: IntegrationRuleInterpretation =
    response.status === 'ready'
      ? {
          status: 'ready',
          structured,
          confidence: response.confidence,
          assumptions: response.assumptions,
          question: null,
        }
      : {
          status: 'needs_confirmation',
          structured,
          confidence: response.confidence,
          assumptions: response.assumptions,
          question: response.question,
        };
  return {
    interpretation,
    usage: {
      inputTokens: tokenNumber(result.usage.inputTokens),
      outputTokens: tokenNumber(result.usage.outputTokens),
    },
    provenance: interpretationProvenanceSchema.parse({
      provider: input.config.provider,
      model: input.config.model,
      promptTemplate: 'integration-rule-v1',
      contextFingerprint: fingerprint(serializedContext),
      responseFingerprint: fingerprint(stableStringify(interpretation)),
    }),
  };
}

export async function testProviderConnection(input: {
  config: ProviderConfig;
  secret: string;
  model?: LanguageModel;
  runtime?: ProviderRuntimeOptions;
}): Promise<{ ok: true; inputTokens: number; outputTokens: number }> {
  const model = input.model ?? (await createProviderModel(input.config, input.secret));
  const result = await generateText({
    model,
    output: Output.object({
      // Gemini rejects boolean literals in response schemas. Keep the runtime
      // acknowledgement check below, but describe this field as a boolean to
      // every provider.
      schema: z.object({ connected: z.boolean() }).strict(),
    }),
    system: 'Return only the requested structured connection acknowledgement.',
    prompt: 'Confirm this provider connection. Do not process user or project data.',
    ...(input.runtime?.maxOutputTokens
      ? { maxOutputTokens: input.runtime.maxOutputTokens }
      : {}),
    // A fixed acknowledgement needs enough budget for the response itself.
    // Gemini 3 controls its dynamic thinking with a level; 2.5 uses a token budget.
    ...geminiThinkingOptions(input.config),
    maxRetries: 0,
    abortSignal: input.runtime?.abortSignal ?? AbortSignal.timeout(PROVIDER_ATTEMPT_TIMEOUT_MS),
  });
  if (!result.output.connected) throw new Error('Provider did not acknowledge the connection.');
  return {
    ok: true,
    inputTokens: tokenNumber(result.usage.inputTokens),
    outputTokens: tokenNumber(result.usage.outputTokens),
  };
}

function geminiThinkingOptions(config: ProviderConfig) {
  if (config.provider !== 'gemini') return {};
  const isGemini3 = /^(?:models\/)?gemini-3(?:\.|-)/.test(config.model);
  return {
    providerOptions: {
      google: {
        thinkingConfig: isGemini3 ? { thinkingLevel: 'minimal' as const } : { thinkingBudget: 0 },
      },
    },
  };
}

function geminiMappingOptions(config: ProviderConfig) {
  const thinking = geminiThinkingOptions(config);
  const google =
    'providerOptions' in thinking && thinking.providerOptions
      ? thinking.providerOptions.google
      : undefined;
  return { providerOptions: { google: { ...google, structuredOutputs: true } } };
}

function mappingProviderOptions(config: ProviderConfig) {
  if (config.provider === 'openai')
    return { providerOptions: { openai: { strictJsonSchema: true } } };
  if (config.provider === 'anthropic')
    return { providerOptions: { anthropic: { structuredOutputMode: 'outputFormat' } } };
  if (config.provider === 'gemini') return geminiMappingOptions(config);
  if (config.provider === 'mistral')
    return { providerOptions: { mistral: { strictJsonSchema: true } } };
  // The compatible adapter uses strict JSON Schema by default when the target
  // implements the OpenAI response_format contract.
  return {};
}

export function materializeMappingRecipeResponse(
  response: MappingRecipeResponse,
  sourceNames: Set<string>,
  targetNames: Set<string>,
): AIResponse {
  const parsed = mappingRecipeResponseSchema.parse(response);
  const clarifications = [...parsed.clarifications];
  return {
    proposals: parsed.proposals.flatMap((proposal) => {
      try {
        const sources = proposal.sources.map((source) => source.field);
        if (!targetNames.has(proposal.target))
          throw new Error('the target is not in the approved preview');
        if (sources.some((source) => !sourceNames.has(source)))
          throw new Error('a source is not in the approved preview');
        return [
          {
            id: proposal.id,
            target: proposal.target,
            sources,
            transform: mappingRecipeTransform(proposal),
            modelConfidence: proposal.modelConfidence,
            evidence: proposal.evidence,
            assumptions: proposal.assumptions,
            risks: proposal.risks,
          },
        ];
      } catch (error) {
        clarifications.push({
          id: `clarify_${proposal.id}`,
          question:
            error instanceof Error
              ? `Confirm the mapping for ${proposal.target}: ${error.message}`
              : `Confirm the mapping for ${proposal.target}.`,
          targets: [proposal.target],
          sources: proposal.sources.map((source) => source.field),
        });
        return [];
      }
    }),
    clarifications,
  };
}

function duplicates<T>(
  items: T[],
  valueOf: (item: T) => string,
): Array<{ index: number; value: string }> {
  const seen = new Set<string>();
  const repeated: Array<{ index: number; value: string }> = [];
  items.forEach((item, index) => {
    const value = valueOf(item);
    if (seen.has(value)) repeated.push({ index, value });
    else seen.add(value);
  });
  return repeated;
}

function mappingRecipeTransform(
  proposal: MappingRecipeResponse['proposals'][number],
): TransformNode {
  const primary = proposal.sources.find((source) => source.role === 'primary')?.field;
  if (!primary) throw new Error('a primary source is required');
  const field: TransformNode = { op: 'field', name: primary };
  if (proposal.intent === 'direct' || proposal.intent === 'currency_amount') {
    if (proposal.intent === 'currency_amount') {
      if (proposal.operation !== 'none')
        throw new Error('the selected semantic intent is inconsistent');
      if (proposal.sources.length !== 1)
        throw new Error('currency mapping must use one semantically matching source');
      const expected = currencyTreatment(proposal.target);
      const described = `${primary} ${proposal.sources[0]?.semantic ?? ''}`.toLowerCase();
      if (expected && !described.includes(expected))
        throw new Error(`the source does not establish that it is ${expected}`);
      return { op: 'identity', input: field };
    }
    if (proposal.operation === 'none') return { op: 'identity', input: field };
    if (['trim', 'uppercase', 'lowercase', 'title_case'].includes(proposal.operation))
      return {
        op: proposal.operation as 'trim' | 'uppercase' | 'lowercase' | 'title_case',
        input: field,
      };
    const directCast = proposal.operation.replace(/^cast_/, '');
    if (['string', 'integer', 'decimal', 'boolean'].includes(directCast))
      return {
        op: 'cast',
        input: field,
        to: directCast as 'string' | 'integer' | 'decimal' | 'boolean',
      };
    throw new Error('the selected semantic intent is inconsistent');
  }
  if (proposal.intent === 'normalize_text') {
    if (!['trim', 'uppercase', 'lowercase', 'title_case'].includes(proposal.operation))
      throw new Error('text normalization requires a supported operation');
    return { op: proposal.operation as 'trim' | 'uppercase' | 'lowercase' | 'title_case', input: field };
  }
  if (proposal.intent === 'cast') {
    const target = proposal.operation.replace(/^cast_/, '');
    if (!['string', 'integer', 'decimal', 'boolean'].includes(target))
      throw new Error('cast requires an explicit target type');
    return { op: 'cast', input: field, to: target as 'string' | 'integer' | 'decimal' | 'boolean' };
  }
  if (proposal.intent === 'parse_date') {
    if (!proposal.dateFormats.length) throw new Error('date parsing requires at least one format');
    return { op: 'parse_date', input: field, formats: proposal.dateFormats };
  }
  const component = proposal.sources.find((source) => source.role === 'component')?.field;
  if (!component || proposal.arithmeticOperator === 'none')
    throw new Error('arithmetic requires a component source and operator');
  if (proposal.sources.length !== 2)
    throw new Error('arithmetic requires exactly a primary source and one component source');
  return {
    op: 'arithmetic',
    operator: proposal.arithmeticOperator,
    left: field,
    right: { op: 'field', name: component },
  };
}

function currencyTreatment(target: string): 'net' | 'gross' | undefined {
  const normalized = target.toLowerCase();
  if (/net|pre_?tax|subtotal/.test(normalized)) return 'net';
  if (/gross|post_?tax|total/.test(normalized)) return 'gross';
  return undefined;
}

function positiveInteger(value: unknown): number | undefined {
  const number = typeof value === 'number' ? value : Number(value);
  return Number.isInteger(number) && number > 0 ? number : undefined;
}

async function providerErrorMessage(response: Response): Promise<string | undefined> {
  try {
    const body = (await response.json()) as { error?: { message?: unknown }; message?: unknown };
    const message = body.error?.message ?? body.message;
    return typeof message === 'string' ? message.slice(0, 500) : undefined;
  } catch {
    return undefined;
  }
}

export async function createProviderModel(
  config: ProviderConfig,
  secret: string,
): Promise<LanguageModel> {
  if (!secret) throw new Error('Provider API key is unavailable.');
  if (config.provider === 'openai')
    return createOpenAI({
      apiKey: secret,
      ...(config.organisationId ? { organization: config.organisationId } : {}),
      ...(config.projectId ? { project: config.projectId } : {}),
    })(config.model);
  if (config.provider === 'anthropic') return createAnthropic({ apiKey: secret })(config.model);
  if (config.provider === 'gemini')
    return createGoogleGenerativeAI({ apiKey: secret })(config.model);
  if (config.provider === 'mistral') return createMistral({ apiKey: secret })(config.model);
  if (!config.endpoint || !config.customEndpointAcknowledged)
    throw new Error('Custom endpoint requires explicit acknowledgement.');
  await assertSafeCustomEndpoint(config.endpoint);
  const provider = createOpenAICompatible({
    name: 'morphism-compatible',
    apiKey: secret,
    baseURL: config.endpoint,
    includeUsage: true,
    fetch: secureFetch,
  });
  return provider(config.model);
}

export async function assertSafeCustomEndpoint(value: string): Promise<void> {
  const url = new URL(value);
  if (url.username || url.password)
    throw new Error('Provider endpoint must not contain credentials.');
  if (url.protocol !== 'https:' && url.protocol !== 'http:')
    throw new Error('Provider endpoint must use HTTP or HTTPS.');
  const loopback = ['localhost', '127.0.0.1', '::1'].includes(url.hostname);
  if (url.protocol === 'http:' && !loopback)
    throw new Error('Non-local provider endpoints must use HTTPS.');
  if (loopback) return;
  const addresses = isIP(url.hostname)
    ? [{ address: url.hostname }]
    : await lookup(url.hostname, { all: true });
  if (addresses.some(({ address }) => isPrivateAddress(address)))
    throw new Error('Provider endpoint resolves to a private or link-local address.');
}
async function secureFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = typeof input === 'string' ? input : input instanceof URL ? input : input.url;
  await assertSafeCustomEndpoint(String(url));
  return fetch(input, { ...init, redirect: 'error' });
}
function isPrivateAddress(address: string): boolean {
  return (
    /^(?:10\.|127\.|169\.254\.|192\.168\.|0\.)/.test(address) ||
    /^172\.(?:1[6-9]|2\d|3[01])\./.test(address) ||
    address === '::1' ||
    /^f[cd][0-9a-f]{2}:/i.test(address) ||
    /^fe[89ab][0-9a-f]:/i.test(address)
  );
}
function collectTransformFields(node: TransformNode): string[] {
  if (node.op === 'field') return [node.name];
  const found: string[] = [];
  const visit = (value: unknown) => {
    if (Array.isArray(value)) {
      value.forEach(visit);
      return;
    }
    if (!value || typeof value !== 'object') return;
    if ('op' in value) {
      found.push(...collectTransformFields(value as TransformNode));
      return;
    }
    Object.values(value as Record<string, unknown>).forEach(visit);
  };
  Object.values(node).forEach(visit);
  return found;
}
function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (value && typeof value === 'object')
    return `{${Object.entries(value as Record<string, unknown>)
      .sort(([a], [b]) => a.localeCompare(b, 'en'))
      .map(([key, child]) => `${JSON.stringify(key)}:${stableStringify(child)}`)
      .join(',')}}`;
  return JSON.stringify(value);
}
function fingerprint(value: string): string {
  return `sha256:${createHash('sha256').update(value).digest('hex')}`;
}
function tokenNumber(value: unknown): number {
  if (typeof value === 'number') return value;
  if (value && typeof value === 'object' && 'total' in value && typeof value.total === 'number')
    return value.total;
  return 0;
}

function boundedOutputTokens(requested: number | undefined, fallback: number, maximum: number): number {
  if (requested === undefined) return fallback;
  if (!Number.isFinite(requested)) return fallback;
  return Math.min(maximum, Math.max(64, Math.floor(requested)));
}

function sampleTypeToken(value: unknown, inferredType: string): string {
  if (value === null || value === undefined || value === '') return '<NULL>';
  if (inferredType === 'integer') return '<INTEGER>';
  if (inferredType === 'decimal') return '<DECIMAL>';
  if (inferredType === 'boolean') return '<BOOLEAN>';
  if (inferredType === 'date') return '<DATE>';
  return '<STRING>';
}
