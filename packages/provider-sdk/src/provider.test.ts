import { describe, expect, it } from 'vitest';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { MockLanguageModelV3 } from 'ai/test';
import {
  aiResponseSchema,
  assertSafeCustomEndpoint,
  preparePrivacyPreview,
  runMappingAI,
  testProviderConnection,
  validateAIResponse,
  type ProviderConfig,
} from './index.js';

const config: ProviderConfig = {
  id: 'cfg_test',
  provider: 'openai',
  model: 'mock',
  maxTokens: 500,
  timeoutMs: 2000,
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
describe('BYOK provider control plane', () => {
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
    });
    expect(preview.fields.map((field) => field.name)).toEqual(['sku']);
    expect(preview.excluded).toEqual([
      { name: 'token', reason: 'Detected secret' },
      { name: 'private_note', reason: 'Marked never shareable' },
    ]);
    expect(JSON.stringify(preview.outboundPayload)).not.toContain('sk_live');
    expect(JSON.stringify(preview.outboundPayload)).not.toContain('SKU-1');
    expect(preview.fields[0]?.samples).toEqual(['<STRING>']);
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
  it('validates structured output from a mocked provider without a paid call', async () => {
    const payload = {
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
    expect(result.response).toEqual(payload);
    expect(result.usage).toEqual({ inputTokens: 10, outputTokens: 20 });
  });
  it('blocks unsafe custom endpoints before any provider request', async () => {
    await expect(assertSafeCustomEndpoint('file:///etc/passwd')).rejects.toThrow(/HTTP/);
    await expect(assertSafeCustomEndpoint('http://169.254.169.254/latest')).rejects.toThrow(
      /HTTPS/,
    );
    await expect(assertSafeCustomEndpoint('http://localhost:11434/v1')).resolves.toBeUndefined();
  });
  it('uses a fixed structured ping for explicit connection tests', async () => {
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
    })('gemini-2.5-flash');

    await expect(testProviderConnection({ config: { ...config, provider: 'gemini' }, secret: 'mock', model })).resolves.toEqual({
      ok: true,
      inputTokens: 4,
      outputTokens: 3,
    });
    expect(requestBody).toMatchObject({
      generationConfig: {
        responseSchema: {
          properties: { connected: { type: 'boolean' } },
        },
        thinkingConfig: { thinkingBudget: 0 },
      },
    });
  });
});
