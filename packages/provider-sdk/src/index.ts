import { createHash } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

import { createAnthropic } from '@ai-sdk/anthropic';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { createOpenAI } from '@ai-sdk/openai';
import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import { transformSchema, type TransformNode } from '@morphism/contract';
import type { HeuristicSuggestion } from '@morphism/matcher';
import type { TargetField } from '@morphism/schema';
import { detectSensitiveValue } from '@morphism/security';
import { generateText, Output, type LanguageModel } from 'ai';
import { z } from 'zod';

export type ProviderKind = 'openai' | 'anthropic' | 'gemini' | 'openai_compatible';
export type ProviderConfig = {
  id: string;
  provider: ProviderKind;
  model: string;
  endpoint?: string;
  organisationId?: string;
  projectId?: string;
  maxTokens: number;
  timeoutMs: number;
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
  promptTemplateVersion: 'mapping-v1';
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
  .strict();
export type AIResponse = z.infer<typeof aiResponseSchema>;

export function providerEndpoint(config: ProviderConfig): string {
  if (config.provider === 'openai') return 'https://api.openai.com/v1';
  if (config.provider === 'anthropic') return 'https://api.anthropic.com';
  if (config.provider === 'gemini') return 'https://generativelanguage.googleapis.com';
  return config.endpoint ?? '';
}

export function preparePrivacyPreview(input: {
  config: ProviderConfig;
  sourceFields: ProfileFieldForAI[];
  targetFields: TargetField[];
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
    promptTemplateVersion: 'mapping-v1',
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
  const estimatedOutputTokens = input.config.maxTokens;
  const estimatedCost =
    input.config.inputPricePerMillion !== undefined &&
    input.config.outputPricePerMillion !== undefined
      ? (estimatedInputTokens / 1_000_000) * input.config.inputPricePerMillion +
        (estimatedOutputTokens / 1_000_000) * input.config.outputPricePerMillion
      : undefined;
  return {
    provider: input.config.provider,
    model: input.config.model,
    endpointHost: new URL(providerEndpoint(input.config)).host,
    promptTemplateVersion: 'mapping-v1',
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

export function combineAIWithDeterministic(
  response: AIResponse,
  deterministic: HeuristicSuggestion[],
): Array<{
  id: string;
  target: string;
  sources: string[];
  transform: TransformNode;
  status: 'suggested' | 'needs_clarification' | 'invalid';
  reversible: 'partial';
  lossy: false;
  suggestion: {
    mapping_type: 'direct' | 'transformed' | 'composite';
    deterministic_score: number;
    model_score: number;
    combined_confidence: number;
    evidence: string[];
    assumptions: string[];
    risks: string[];
    human_approval_required: true;
  };
}> {
  return response.proposals.map((proposal) => {
    const baseline = deterministic.find((item) => item.target === proposal.target);
    const deterministicScore = baseline?.deterministicScore ?? 0;
    const combined =
      Math.round((deterministicScore * 0.8 + proposal.modelConfidence * 0.2) * 1000) / 1000;
    const ambiguous =
      Boolean(proposal.clarificationQuestion) ||
      proposal.risks.some((risk) => /ambig|conflict|unknown/i.test(risk));
    const transform = proposal.transform as TransformNode;
    return {
      id: proposal.id,
      target: proposal.target,
      sources: proposal.sources,
      transform,
      status: combined < 0.7 || ambiguous ? 'needs_clarification' : 'suggested',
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
        risks: proposal.risks,
        human_approval_required: true,
      },
    };
  });
}

export async function runMappingAI(input: {
  config: ProviderConfig;
  secret: string;
  preview: PrivacyPreview;
  sourceNames: Set<string>;
  targetNames: Set<string>;
  model?: LanguageModel;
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
  const result = await generateText({
    model,
    output: Output.object({ schema: aiResponseSchema }),
    system:
      'You propose only Morphism contract v1 mappings. Never approve, publish, execute, reveal secrets, or invent source/target fields. Return supported declarative transforms only.',
    prompt: stableStringify(input.preview.outboundPayload),
    maxOutputTokens: input.config.maxTokens,
    abortSignal: AbortSignal.timeout(input.config.timeoutMs),
  });
  const response = validateAIResponse(result.output, input.sourceNames, input.targetNames);
  return {
    response,
    usage: {
      inputTokens: tokenNumber(result.usage.inputTokens),
      outputTokens: tokenNumber(result.usage.outputTokens),
    },
    responseFingerprint: fingerprint(stableStringify(response)),
  };
}

export async function testProviderConnection(input: {
  config: ProviderConfig;
  secret: string;
  model?: LanguageModel;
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
    maxOutputTokens: 32,
    // Gemini 2.5 models can spend a short test's full budget on hidden thinking.
    // Disable it here so the fixed acknowledgement can be returned within 32 tokens.
    ...(input.config.provider === 'gemini'
      ? { providerOptions: { google: { thinkingConfig: { thinkingBudget: 0 } } } }
      : {}),
    abortSignal: AbortSignal.timeout(input.config.timeoutMs),
  });
  if (!result.output.connected) throw new Error('Provider did not acknowledge the connection.');
  return {
    ok: true,
    inputTokens: tokenNumber(result.usage.inputTokens),
    outputTokens: tokenNumber(result.usage.outputTokens),
  };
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

function sampleTypeToken(value: unknown, inferredType: string): string {
  if (value === null || value === undefined || value === '') return '<NULL>';
  if (inferredType === 'integer') return '<INTEGER>';
  if (inferredType === 'decimal') return '<DECIMAL>';
  if (inferredType === 'boolean') return '<BOOLEAN>';
  if (inferredType === 'date') return '<DATE>';
  return '<STRING>';
}
