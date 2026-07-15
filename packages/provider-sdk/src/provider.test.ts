import { describe, expect, it } from 'vitest';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { createMistral } from '@ai-sdk/mistral';
import { MockLanguageModelV3 } from 'ai/test';
import type { HeuristicSuggestion } from '@morphism/matcher';
import {
  aiResponseSchema,
  assertSafeCustomEndpoint,
  clearModelCapabilityCache,
  combineAIWithDeterministic,
  createProviderModel,
  materializeMappingRecipeResponse,
  preparePrivacyPreview,
  providerEndpoint,
  ProviderCapabilityError,
  resolveModelCapabilities,
  runMappingAI,
  testProviderConnection,
  validateAIResponse,
  type ProviderConfig,
} from './index.js';

const config: ProviderConfig = {
  id: 'cfg_test',
  provider: 'openai',
  model: 'mock',
  privacyAcknowledged: true,
  retentionWarning: 'Mock provider retains nothing.',
};
const source = {
  name: 'sku',
  inferredType: 'string',
  nullPercentage: 0,
  uniquePercentage: 1,
  patterns: [],
  maskedSamples: ['SKU-1'],
  sensitiveKinds: [],
  candidateSecret: false,
  neverShareable: false,
};

function deterministicDirect(
  overrides: Partial<HeuristicSuggestion> = {},
): HeuristicSuggestion {
  return {
    id: 'det_sku',
    target: 'product.sku',
    sources: ['sku'],
    transform: { op: 'identity', input: { op: 'field', name: 'sku' } },
    mappingType: 'direct',
    deterministicScore: 0.99,
    combinedConfidence: 0.99,
    confidenceState: 'safe',
    evidence: ['unique name and type match'],
    assumptions: [],
    risks: [],
    requiresApproval: true,
    reversible: 'full',
    lossy: false,
    autoApprovable: true,
    ...overrides,
  };
}

describe('BYOK provider control plane', () => {
  it('uses the official Mistral API endpoint', () => {
    expect(
      providerEndpoint({
        ...config,
        provider: 'mistral' as ProviderConfig['provider'],
        model: 'mistral-large-latest',
      }),
    ).toBe('https://api.mistral.ai/v1');
  });

  it('creates a native Mistral language model', async () => {
    const model = await createProviderModel(
      {
        ...config,
        provider: 'mistral' as ProviderConfig['provider'],
        model: 'mistral-large-latest',
      },
      'test-key',
    );

    expect(typeof model).toBe('object');
    const nativeModel = model as {
      provider: string;
      modelId: string;
      specificationVersion: string;
    };
    expect(nativeModel.provider).toBe('mistral.chat');
    expect(nativeModel.modelId).toBe('mistral-large-latest');
    expect(nativeModel.specificationVersion).toBe('v3');
  });

  it('enforces the mapping response schema for native Mistral requests', async () => {
    let requestBody: Record<string, unknown> | undefined;
    const payload = {
      proposals: [
        {
          id: 'ai_sku',
          target: 'product.sku',
          intent: 'direct',
          sources: [{ field: 'sku', role: 'primary', semantic: 'catalogue SKU' }],
          operation: 'none',
          arithmeticOperator: 'none',
          dateFormats: [],
          modelConfidence: 0.9,
          evidence: ['name and type'],
          assumptions: [],
          risks: [],
        },
      ],
      clarifications: [],
    };
    const model = createMistral({
      apiKey: 'mock',
      fetch: async (_input, init) => {
        requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
        return new Response(
          JSON.stringify({
            id: 'mistral-response',
            object: 'chat.completion',
            created: 1,
            model: 'mistral-large-latest',
            choices: [
              {
                index: 0,
                message: { role: 'assistant', content: JSON.stringify(payload) },
                finish_reason: 'stop',
              },
            ],
            usage: { prompt_tokens: 10, completion_tokens: 20, total_tokens: 30 },
          }),
          { headers: { 'content-type': 'application/json' } },
        );
      },
    })('mistral-large-latest');
    const mistralConfig = { ...config, provider: 'mistral' as const, model: 'mistral-large-latest' };
    const preview = preparePrivacyPreview({
      config: mistralConfig,
      sourceFields: [source],
      targetFields: [{ path: 'product.sku', type: 'string', required: true, nullable: false }],
    });

    await expect(
      runMappingAI({
        config: mistralConfig,
        secret: 'mock',
        preview,
        sourceNames: new Set(['sku']),
        targetNames: new Set(['product.sku']),
        model,
      }),
    ).resolves.toMatchObject({
      response: {
        proposals: [
          {
            target: 'product.sku',
            sources: ['sku'],
            transform: { op: 'identity', input: { op: 'field', name: 'sku' } },
          },
        ],
      },
    });
    expect(requestBody).toMatchObject({
      response_format: {
        type: 'json_schema',
        json_schema: { strict: true },
      },
    });
  });

  it('builds an exact minimized preview and excludes secrets and never-shareable fields', () => {
    const preview = preparePrivacyPreview({
      config,
      sourceFields: [
        source,
        {
          ...source,
          name: 'token',
          candidateSecret: true,
          maskedSamples: ['fixture_payment_secret_not_real'],
        },
        { ...source, name: 'private_note', neverShareable: true },
      ],
      targetFields: [{ path: 'product.sku', type: 'string', required: true, nullable: false }],
      businessContext: {
        goal: 'Map partner identifiers into the canonical product contract.',
        rules: ['sku_code is canonical; legacy_sku is historical only.'],
      },
    });
    expect(preview.fields.map((field) => field.name)).toEqual(['sku']);
    expect(preview.excluded).toEqual([
      { name: 'token', reason: 'Detected secret' },
      { name: 'private_note', reason: 'Marked never shareable' },
    ]);
    expect(JSON.stringify(preview.outboundPayload)).not.toContain('sk_live');
    expect(JSON.stringify(preview.outboundPayload)).not.toContain('SKU-1');
    expect(preview.fields[0]?.samples).toEqual(['<STRING>']);
    expect(preview.outboundPayload).toMatchObject({
      context: {
        goal: 'Map partner identifiers into the canonical product contract.',
        rules: ['sku_code is canonical; legacy_sku is historical only.'],
      },
    });
    expect(preview.contextFingerprint).toMatch(/^sha256:/);
  });
  it('rejects unsupported transform operations and unknown fields', () => {
    expect(() =>
      aiResponseSchema.parse({
        proposals: [
          {
            id: 'x',
            target: 'product.sku',
            sources: ['sku'],
            transform: { op: 'javascript', code: 'steal()' },
            modelConfidence: 0.9,
            evidence: [],
            assumptions: [],
            risks: [],
          },
        ],
        clarifications: [],
      }),
    ).toThrow();
    expect(() =>
      validateAIResponse(
        {
          proposals: [
            {
              id: 'x',
              target: 'unknown',
              sources: ['sku'],
              transform: { op: 'identity', input: { op: 'field', name: 'sku' } },
              modelConfidence: 0.9,
              evidence: [],
              assumptions: [],
              risks: [],
            },
          ],
          clarifications: [],
        },
        new Set(['sku']),
        new Set(['product.sku']),
      ),
    ).toThrow(/unknown target/);
  });

  it.each([
    {
      name: 'proposal IDs',
      value: {
        proposals: [
          {
            id: 'duplicate',
            target: 'product.sku',
            sources: ['sku'],
            transform: { op: 'identity', input: { op: 'field', name: 'sku' } },
            modelConfidence: 0.9,
            evidence: [],
            assumptions: [],
            risks: [],
          },
          {
            id: 'duplicate',
            target: 'product.name',
            sources: ['sku'],
            transform: { op: 'identity', input: { op: 'field', name: 'sku' } },
            modelConfidence: 0.9,
            evidence: [],
            assumptions: [],
            risks: [],
          },
        ],
        clarifications: [],
      },
      message: /duplicate AI proposal id/i,
    },
    {
      name: 'proposal targets',
      value: {
        proposals: [
          {
            id: 'first',
            target: 'product.sku',
            sources: ['sku'],
            transform: { op: 'identity', input: { op: 'field', name: 'sku' } },
            modelConfidence: 0.9,
            evidence: [],
            assumptions: [],
            risks: [],
          },
          {
            id: 'second',
            target: 'product.sku',
            sources: ['sku'],
            transform: { op: 'identity', input: { op: 'field', name: 'sku' } },
            modelConfidence: 0.9,
            evidence: [],
            assumptions: [],
            risks: [],
          },
        ],
        clarifications: [],
      },
      message: /duplicate AI proposal target/i,
    },
    {
      name: 'clarification IDs',
      value: {
        proposals: [],
        clarifications: [
          { id: 'duplicate', question: 'First?', targets: [], sources: [] },
          { id: 'duplicate', question: 'Second?', targets: [], sources: [] },
        ],
      },
      message: /duplicate AI clarification id/i,
    },
  ])('rejects duplicate provider $name', ({ value, message }) => {
    expect(() =>
      validateAIResponse(
        value,
        new Set(['sku']),
        new Set(['product.sku', 'product.name']),
      ),
    ).toThrow(message);
  });
  it('validates structured output from a mocked provider without a paid call', async () => {
    const payload = {
      proposals: [
        {
          id: 'ai_sku',
          target: 'product.sku',
          intent: 'normalize_text',
          sources: [{ field: 'sku', role: 'primary', semantic: 'catalogue SKU' }],
          operation: 'trim',
          arithmeticOperator: 'none',
          dateFormats: [],
          modelConfidence: 0.9,
          evidence: ['name and type'],
          assumptions: [],
          risks: [],
        },
      ],
      clarifications: [],
    };
    const model = new MockLanguageModelV3({
      doGenerate: async () => ({
        finishReason: { unified: 'stop' as const, raw: 'stop' },
        usage: {
          inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
          outputTokens: { total: 20, text: 20, reasoning: 0 },
        },
        content: [{ type: 'text', text: JSON.stringify(payload) }],
        warnings: [],
      }),
    });
    const preview = preparePrivacyPreview({
      config,
      sourceFields: [source],
      targetFields: [{ path: 'product.sku', type: 'string', required: true, nullable: false }],
    });
    const result = await runMappingAI({
      config,
      secret: 'mock-secret',
      preview,
      sourceNames: new Set(['sku']),
      targetNames: new Set(['product.sku']),
      model,
    });
    expect(result.response).toEqual({
      proposals: [
        {
          id: 'ai_sku',
          target: 'product.sku',
          sources: ['sku'],
          transform: { op: 'trim', input: { op: 'field', name: 'sku' } },
          modelConfidence: 0.9,
          evidence: ['name and type'],
          assumptions: [],
          risks: [],
        },
      ],
      clarifications: [],
    });
    expect(result.usage).toEqual({ inputTokens: 10, outputTokens: 20 });
  });

  it.each<ProviderConfig['provider']>([
    'openai',
    'anthropic',
    'gemini',
    'mistral',
    'openai_compatible',
  ])('uses the same shallow semantic recipe contract for %s', async (provider) => {
    const recipe = {
      proposals: [
        {
          id: 'ai_sku',
          target: 'product.sku',
          intent: 'normalize_text',
          sources: [{ field: 'sku', role: 'primary', semantic: 'catalogue SKU' }],
          operation: 'trim',
          arithmeticOperator: 'none',
          dateFormats: [],
          modelConfidence: 0.9,
          evidence: ['name and type'],
          assumptions: [],
          risks: [],
        },
      ],
      clarifications: [],
    };
    let providerOptions: unknown;
    const model = new MockLanguageModelV3({
      doGenerate: async (options) => {
        providerOptions = options.providerOptions;
        return {
          finishReason: { unified: 'stop' as const, raw: 'stop' },
          usage: {
            inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
            outputTokens: { total: 20, text: 20, reasoning: 0 },
          },
          content: [{ type: 'text', text: JSON.stringify(recipe) }],
          warnings: [],
        };
      },
    });
    const providerConfig: ProviderConfig = {
      ...config,
      provider,
      model: provider === 'gemini' ? 'gemini-3.5-flash' : 'mock',
      ...(provider === 'openai_compatible'
        ? { endpoint: 'http://localhost:11434/v1', customEndpointAcknowledged: true }
        : {}),
    };
    const preview = preparePrivacyPreview({
      config: providerConfig,
      sourceFields: [source],
      targetFields: [{ path: 'product.sku', type: 'string', required: true, nullable: false }],
    });

    await expect(
      runMappingAI({
        config: providerConfig,
        secret: 'mock',
        preview,
        sourceNames: new Set(['sku']),
        targetNames: new Set(['product.sku']),
        model,
      }),
    ).resolves.toMatchObject({
      response: {
        proposals: [
          {
            target: 'product.sku',
            sources: ['sku'],
            transform: { op: 'trim', input: { op: 'field', name: 'sku' } },
          },
        ],
      },
    });
    if (provider === 'openai')
      expect(providerOptions).toMatchObject({ openai: { strictJsonSchema: true } });
    if (provider === 'anthropic')
      expect(providerOptions).toMatchObject({
        anthropic: { structuredOutputMode: 'outputFormat' },
      });
    if (provider === 'gemini')
      expect(providerOptions).toMatchObject({ google: { structuredOutputs: true } });
    if (provider === 'mistral')
      expect(providerOptions).toMatchObject({ mistral: { strictJsonSchema: true } });
  });
  it('blocks unsafe custom endpoints before any provider request', async () => {
    await expect(assertSafeCustomEndpoint('file:///etc/passwd')).rejects.toThrow(/HTTP/);
    await expect(assertSafeCustomEndpoint('http://169.254.169.254/latest')).rejects.toThrow(
      /HTTPS/,
    );
    await expect(assertSafeCustomEndpoint('http://localhost:11434/v1')).resolves.toBeUndefined();
  });
  it('uses a structured ping without imposing a fixed output budget', async () => {
    const model = new MockLanguageModelV3({
      doGenerate: async () => ({
        finishReason: { unified: 'stop' as const, raw: 'stop' },
        usage: {
          inputTokens: { total: 4, noCache: 4, cacheRead: 0, cacheWrite: 0 },
          outputTokens: { total: 3, text: 3, reasoning: 0 },
        },
        content: [{ type: 'text', text: JSON.stringify({ connected: true }) }],
        warnings: [],
      }),
    });
    await expect(testProviderConnection({ config, secret: 'mock', model })).resolves.toEqual({
      ok: true,
      inputTokens: 4,
      outputTokens: 3,
    });
  });
  it('uses a Gemini-compatible boolean acknowledgement schema', async () => {
    let requestBody: Record<string, unknown> | undefined;
    const model = createGoogleGenerativeAI({
      apiKey: 'mock',
      fetch: async (_input, init) => {
        requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
        return new Response(
          JSON.stringify({
            candidates: [
              {
                content: { role: 'model', parts: [{ text: JSON.stringify({ connected: true }) }] },
                finishReason: 'STOP',
              },
            ],
            usageMetadata: {
              promptTokenCount: 4,
              candidatesTokenCount: 3,
              totalTokenCount: 7,
            },
          }),
          { headers: { 'content-type': 'application/json' } },
        );
      },
    })('gemini-3.5-flash');

    await expect(
      testProviderConnection({
        config: { ...config, provider: 'gemini', model: 'gemini-3.5-flash' },
        secret: 'mock',
        model,
      }),
    ).resolves.toEqual({ ok: true, inputTokens: 4, outputTokens: 3 });
    expect(requestBody).toMatchObject({
      generationConfig: {
        responseSchema: {
          properties: { connected: { type: 'boolean' } },
        },
        thinkingConfig: { thinkingLevel: 'minimal' },
      },
    });
    expect(JSON.stringify(requestBody)).not.toContain('"transform"');
  });

  it('uses a shallow native Gemini schema and materializes its mapping intent safely', async () => {
    let requestBody: Record<string, unknown> | undefined;
    const payload = {
      proposals: [
        {
          id: 'ai_sku',
          target: 'product.sku',
          intent: 'normalize_text',
          sources: [{ field: 'sku', role: 'primary', semantic: 'catalogue SKU' }],
          operation: 'trim',
          arithmeticOperator: 'none',
          dateFormats: [],
          modelConfidence: 0.9,
          evidence: ['name and type'],
          assumptions: [],
          risks: [],
        },
      ],
      clarifications: [],
    };
    const model = createGoogleGenerativeAI({
      apiKey: 'mock',
      fetch: async (_input, init) => {
        requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
        return new Response(
          JSON.stringify({
            candidates: [
              {
                content: { role: 'model', parts: [{ text: JSON.stringify(payload) }] },
                finishReason: 'STOP',
              },
            ],
            usageMetadata: {
              promptTokenCount: 10,
              candidatesTokenCount: 5,
              totalTokenCount: 15,
            },
          }),
          { headers: { 'content-type': 'application/json' } },
        );
      },
    })('gemini-3.5-flash');
    const preview = preparePrivacyPreview({
      config: { ...config, provider: 'gemini', model: 'gemini-3.5-flash' },
      sourceFields: [source],
      targetFields: [{ path: 'product.sku', type: 'string', required: true, nullable: false }],
    });

    await expect(
      runMappingAI({
        config: { ...config, provider: 'gemini', model: 'gemini-3.5-flash' },
        secret: 'mock',
        preview,
        sourceNames: new Set(['sku']),
        targetNames: new Set(['product.sku']),
        model,
        runtime: { maxOutputTokens: 65_536 },
      }),
    ).resolves.toMatchObject({
      response: {
        proposals: [
          {
            id: 'ai_sku',
            target: 'product.sku',
            sources: ['sku'],
            transform: { op: 'trim', input: { op: 'field', name: 'sku' } },
          },
        ],
        clarifications: [],
      },
    });
    expect(requestBody).toMatchObject({
      generationConfig: {
        maxOutputTokens: 65_536,
        responseMimeType: 'application/json',
        responseSchema: {
          properties: {
            proposals: {
              items: {
                properties: {
                  sources: { type: 'array' },
                  intent: { type: 'string' },
                  operation: { type: 'string' },
                },
              },
            },
          },
        },
        thinkingConfig: { thinkingLevel: 'minimal' },
      },
    });
  });

  it('discovers Gemini model limits once without retaining the provider key', async () => {
    clearModelCapabilityCache();
    let calls = 0;
    const fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      calls += 1;
      expect(String(input)).toContain('/v1beta/models/gemini-3.5-flash');
      expect(init?.headers).toEqual({ 'x-goog-api-key': 'secret-that-must-not-be-cached' });
      return new Response(
        JSON.stringify({ inputTokenLimit: 1_048_576, outputTokenLimit: 65_536 }),
        { headers: { 'content-type': 'application/json' } },
      );
    };
    const gemini = { ...config, provider: 'gemini' as const, model: 'gemini-3.5-flash' };

    await expect(
      resolveModelCapabilities(gemini, 'secret-that-must-not-be-cached', { fetch }),
    ).resolves.toMatchObject({
      inputTokenLimit: 1_048_576,
      outputTokenLimit: 65_536,
      source: 'provider',
    });
    await resolveModelCapabilities(gemini, 'a-different-secret', { fetch });
    expect(calls).toBe(1);
  });

  it('surfaces an invalid Gemini model safely', async () => {
    clearModelCapabilityCache();
    await expect(
      resolveModelCapabilities(
        { ...config, provider: 'gemini', model: 'retired-model' },
        'secret-that-must-not-appear',
        {
          fetch: async () =>
            new Response(JSON.stringify({ error: { message: 'model not found' } }), {
              status: 404,
              headers: { 'content-type': 'application/json' },
            }),
        },
      ),
    ).rejects.toThrow(ProviderCapabilityError);
    try {
      await resolveModelCapabilities(
        { ...config, provider: 'gemini', model: 'retired-model' },
        'secret-that-must-not-appear',
        { fetch: async () => new Response(null, { status: 404 }) },
      );
      throw new Error('expected a provider capability failure');
    } catch (error) {
      expect(String(error)).not.toContain('secret-that-must-not-appear');
    }
  });

  it('turns unsafe Gemini recipes into clarifications instead of transforms', () => {
    const result = materializeMappingRecipeResponse(
      {
        proposals: [
          {
            id: 'unsafe',
            target: 'product.sku',
            intent: 'arithmetic',
            sources: [{ field: 'missing', role: 'primary', semantic: 'not approved' }],
            operation: 'none',
            arithmeticOperator: 'divide',
            dateFormats: [],
            modelConfidence: 0.9,
            evidence: [],
            assumptions: [],
            risks: [],
          },
        ],
        clarifications: [],
      },
      new Set(['sku']),
      new Set(['product.sku']),
    );

    expect(result.proposals).toEqual([]);
    expect(result.clarifications[0]?.question).toMatch(/not in the approved preview/i);
  });

  it('materializes only direct, text, cast, date, arithmetic, and unambiguous currency recipes', () => {
    const result = materializeMappingRecipeResponse(
      {
        proposals: [
          {
            id: 'direct',
            target: 'product.sku',
            intent: 'direct',
            sources: [{ field: 'sku', role: 'primary', semantic: 'catalogue identifier' }],
            operation: 'none',
            arithmeticOperator: 'none',
            dateFormats: [],
            modelConfidence: 0.9,
            evidence: [],
            assumptions: [],
            risks: [],
          },
          {
            id: 'normalize',
            target: 'product.name',
            intent: 'normalize_text',
            sources: [{ field: 'name_raw', role: 'primary', semantic: 'display name' }],
            operation: 'trim',
            arithmeticOperator: 'none',
            dateFormats: [],
            modelConfidence: 0.9,
            evidence: [],
            assumptions: [],
            risks: [],
          },
          {
            id: 'cast',
            target: 'product.quantity',
            intent: 'cast',
            sources: [{ field: 'quantity_text', role: 'primary', semantic: 'quantity number' }],
            operation: 'cast_integer',
            arithmeticOperator: 'none',
            dateFormats: [],
            modelConfidence: 0.9,
            evidence: [],
            assumptions: [],
            risks: [],
          },
          {
            id: 'date',
            target: 'shipment.deliveryDate',
            intent: 'parse_date',
            sources: [{ field: 'delivery_on', role: 'primary', semantic: 'delivery date' }],
            operation: 'none',
            arithmeticOperator: 'none',
            dateFormats: ['YYYY-MM-DD'],
            modelConfidence: 0.9,
            evidence: [],
            assumptions: [],
            risks: [],
          },
          {
            id: 'arithmetic',
            target: 'invoice.total',
            intent: 'arithmetic',
            sources: [
              { field: 'subtotal', role: 'primary', semantic: 'pre-tax total' },
              { field: 'tax', role: 'component', semantic: 'tax amount' },
            ],
            operation: 'none',
            arithmeticOperator: 'add',
            dateFormats: [],
            modelConfidence: 0.9,
            evidence: [],
            assumptions: [],
            risks: [],
          },
          {
            id: 'net',
            target: 'invoice.netAmount',
            intent: 'currency_amount',
            sources: [{ field: 'NET_AMT', role: 'primary', semantic: 'net amount before tax' }],
            operation: 'none',
            arithmeticOperator: 'none',
            dateFormats: [],
            modelConfidence: 0.9,
            evidence: [],
            assumptions: [],
            risks: [],
          },
          {
            id: 'missing-tax',
            target: 'invoice.derivedTotal',
            intent: 'arithmetic',
            sources: [
              { field: 'subtotal', role: 'primary', semantic: 'pre-tax total' },
              { field: 'tax', role: 'tax', semantic: 'tax amount' },
            ],
            operation: 'none',
            arithmeticOperator: 'add',
            dateFormats: [],
            modelConfidence: 0.9,
            evidence: [],
            assumptions: [],
            risks: [],
          },
          {
            id: 'gross-for-net',
            target: 'invoice.adjustedNetAmount',
            intent: 'currency_amount',
            sources: [{ field: 'AMT', role: 'primary', semantic: 'gross amount including tax' }],
            operation: 'none',
            arithmeticOperator: 'none',
            dateFormats: [],
            modelConfidence: 0.9,
            evidence: [],
            assumptions: [],
            risks: [],
          },
        ],
        clarifications: [],
      },
      new Set(['sku', 'name_raw', 'quantity_text', 'delivery_on', 'subtotal', 'tax', 'NET_AMT', 'AMT']),
      new Set([
        'product.sku',
        'product.name',
        'product.quantity',
        'shipment.deliveryDate',
        'invoice.total',
        'invoice.netAmount',
        'invoice.derivedTotal',
        'invoice.adjustedNetAmount',
      ]),
    );

    expect(result.proposals.map((proposal) => (proposal.transform as { op: string }).op)).toEqual([
      'identity',
      'trim',
      'cast',
      'parse_date',
      'arithmetic',
      'identity',
    ]);
    expect(result.clarifications.map((item) => item.id)).toEqual([
      'clarify_missing-tax',
      'clarify_gross-for-net',
    ]);
  });

  it.each([
    ['trim', 'trim'],
    ['cast_string', 'cast'],
  ] as const)(
    'accepts a direct semantic recipe with the harmless %s operation',
    (operation, expectedOperation) => {
      const result = materializeMappingRecipeResponse(
        {
          proposals: [
            {
              id: 'direct_normalized',
              target: 'supplier.name',
              intent: 'direct',
              sources: [
                { field: 'supplier_name', role: 'primary', semantic: 'supplier name' },
              ],
              operation,
              arithmeticOperator: 'none',
              dateFormats: [],
              modelConfidence: 0.99,
              evidence: ['Exact semantic match'],
              assumptions: [],
              risks: [],
            },
          ],
          clarifications: [],
        },
        new Set(['supplier_name']),
        new Set(['supplier.name']),
      );

      expect(result.clarifications).toEqual([]);
      expect(result.proposals[0]?.transform).toMatchObject({ op: expectedOperation });
    },
  );

  it('flags low-confidence disagreement with deterministic evidence for human review', () => {
    const combined = combineAIWithDeterministic(
      {
        proposals: [
          {
            id: 'ai_choice',
            target: 'product.sku',
            sources: ['supplier_code'],
            transform: { op: 'identity', input: { op: 'field', name: 'supplier_code' } },
            modelConfidence: 0.82,
            evidence: [],
            assumptions: [],
            risks: [],
          },
        ],
        clarifications: [],
      },
      [deterministicDirect({ id: 'det_choice' })],
    );

    expect(combined[0]).toMatchObject({ status: 'needs_clarification' });
    expect(combined[0]?.suggestion.risks[0]).toMatch(/disagrees/i);
  });

  it('lets a high-confidence AI proposal resolve a deterministic ambiguity', () => {
    const [combined] = combineAIWithDeterministic(
      {
        proposals: [
          {
            id: 'ai_sku_code',
            target: 'product.sku',
            sources: ['sku_code'],
            transform: { op: 'identity', input: { op: 'field', name: 'sku_code' } },
            modelConfidence: 0.96,
            evidence: ['The target description identifies sku_code as the canonical SKU.'],
            assumptions: [],
            risks: [],
          },
        ],
        clarifications: [],
      },
      [
        deterministicDirect({
          sources: ['supplier_code'],
          transform: { op: 'identity', input: { op: 'field', name: 'supplier_code' } },
          deterministicScore: 0.71,
          combinedConfidence: 0.71,
          confidenceState: 'clarification',
          autoApprovable: false,
          risks: ['Multiple source fields are plausible; source selection is ambiguous.'],
        }),
      ],
    );

    expect(combined).toMatchObject({
      id: 'ai_sku_code',
      sources: ['sku_code'],
      status: 'approved',
      locked: true,
      suggestion: {
        model_score: 0.96,
        human_approval_required: false,
      },
    });
    expect(combined?.suggestion.risks).not.toEqual(
      expect.arrayContaining([expect.stringMatching(/disagrees/i)]),
    );
  });

  it('auto-applies only a safe deterministic-only mapping', () => {
    const [combined] = combineAIWithDeterministic(
      { proposals: [], clarifications: [] },
      [deterministicDirect()],
    );

    expect(combined).toMatchObject({
      id: 'det_sku',
      target: 'product.sku',
      status: 'approved',
      locked: true,
      reversible: 'full',
      lossy: false,
      suggestion: {
        human_approval_required: false,
      },
    });
    expect(combined).not.toHaveProperty('suggestion.model_score');
  });

  it('auto-resolves a risk-free high-confidence AI mapping that agrees with the safe matcher verdict', () => {
    const [combined] = combineAIWithDeterministic(
      {
        proposals: [
          {
            id: 'ai_sku',
            target: 'product.sku',
            sources: ['sku'],
            transform: { op: 'identity', input: { op: 'field', name: 'sku' } },
            modelConfidence: 0.99,
            evidence: ['model agrees'],
            assumptions: [],
            risks: [],
          },
        ],
        clarifications: [],
      },
      [deterministicDirect()],
    );

    expect(combined).toMatchObject({
      id: 'ai_sku',
      status: 'approved',
      locked: true,
      suggestion: { human_approval_required: false },
    });
  });

  it.each([
    {
      label: 'trimmed semantic text',
      transform: { op: 'trim', input: { op: 'field', name: 'supplier_name' } } as const,
    },
    {
      label: 'a string representation',
      transform: {
        op: 'cast',
        input: { op: 'field', name: 'supplier_name' },
        to: 'string',
      } as const,
    },
  ])('auto-resolves $label when AI confidence is high and evidence is risk-free', ({ transform }) => {
    const [combined] = combineAIWithDeterministic(
      {
        proposals: [
          {
            id: 'ai_supplier_name',
            target: 'supplier.name',
            sources: ['supplier_name'],
            transform,
            modelConfidence: 0.99,
            evidence: ['Direct semantic match for supplier name'],
            assumptions: [],
            risks: [],
          },
        ],
        clarifications: [],
      },
      [
        deterministicDirect({
          target: 'supplier.name',
          sources: ['supplier_name'],
          deterministicScore: 0.58,
          combinedConfidence: 0.58,
          autoApprovable: false,
        }),
      ],
    );

    expect(combined).toMatchObject({
      status: 'approved',
      locked: true,
      suggestion: { human_approval_required: false },
    });
  });

  it('lets a high-confidence safe AI mapping override a weaker deterministic source choice', () => {
    const [combined] = combineAIWithDeterministic(
      {
        proposals: [
          {
            id: 'ai_title',
            target: 'product.title',
            sources: ['product_name'],
            transform: { op: 'trim', input: { op: 'field', name: 'product_name' } },
            modelConfidence: 0.95,
            evidence: ['product_name is the canonical title'],
            assumptions: [],
            risks: [],
          },
        ],
        clarifications: [],
      },
      [
        deterministicDirect({
          target: 'product.title',
          sources: ['alternate_title'],
          transform: { op: 'identity', input: { op: 'field', name: 'alternate_title' } },
          deterministicScore: 0.99,
          combinedConfidence: 0.99,
        }),
      ],
    );

    expect(combined).toMatchObject({
      sources: ['product_name'],
      status: 'approved',
      locked: true,
      suggestion: { risks: [], human_approval_required: false },
    });
  });

  it('keeps sensitive deterministic-only mappings suggested', () => {
    const [combined] = combineAIWithDeterministic(
      { proposals: [], clarifications: [] },
      [deterministicDirect({ autoApprovable: false })],
    );

    expect(combined).toMatchObject({
      status: 'suggested',
      suggestion: { human_approval_required: true },
    });
    expect(combined).not.toHaveProperty('locked', true);
  });

  it('keeps ambiguous deterministic-only mappings in clarification', () => {
    const [combined] = combineAIWithDeterministic(
      { proposals: [], clarifications: [] },
      [
        deterministicDirect({
          autoApprovable: false,
          confidenceState: 'clarification',
          risks: ['Ambiguous source candidate'],
        }),
      ],
    );

    expect(combined).toMatchObject({
      status: 'needs_clarification',
      suggestion: { human_approval_required: true },
    });
  });

  it('does not auto-apply a deterministic mapping when AI requested clarification for its target', () => {
    const [combined] = combineAIWithDeterministic(
      {
        proposals: [],
        clarifications: [
          {
            id: 'clarify_sku',
            question: 'Which SKU is canonical?',
            targets: ['product.sku'],
            sources: ['sku'],
          },
        ],
      },
      [deterministicDirect()],
    );

    expect(combined).toMatchObject({
      status: 'needs_clarification',
      suggestion: {
        human_approval_required: true,
        risks: [expect.stringMatching(/AI requested clarification/i)],
      },
    });
    expect(combined).not.toHaveProperty('locked', true);
  });
});
