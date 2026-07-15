import { MockLanguageModelV3 } from 'ai/test';
import { describe, expect, it } from 'vitest';

import {
  integrationIntentResponseSchema,
  integrationRuleCandidateSchema,
  interpretationProvenanceSchema,
  interpretIntegrationRule,
  interpretIntegrationIntent,
  ruleInterpretationResponseSchema,
  type ProviderConfig,
} from './index.js';

const config: ProviderConfig = {
  id: 'cfg_test',
  provider: 'openai',
  model: 'mock-model',
  privacyAcknowledged: true,
  retentionWarning: 'Mock provider retains nothing.',
};

function mockModel(output: unknown, inspect?: (options: unknown) => void) {
  return new MockLanguageModelV3({
    doGenerate: async (options) => {
      inspect?.(options);
      return {
        finishReason: { unified: 'stop' as const, raw: 'stop' },
        usage: {
          inputTokens: { total: 12, noCache: 12, cacheRead: 0, cacheWrite: 0 },
          outputTokens: { total: 18, text: 18, reasoning: 0 },
        },
        content: [{ type: 'text' as const, text: JSON.stringify(output) }],
        warnings: [],
      };
    },
  });
}

describe('Integration intent interpretation', () => {
  it('sends only the bounded plain-language goal and returns persistable fingerprints', async () => {
    const goal = 'Import supplier catalogue CSV files into our product JSON Schema.';
    let providerRequest: { prompt?: unknown; maxOutputTokens?: unknown } | undefined;
    const output = {
      name: 'Supplier catalogue',
      purpose: 'Transform supplier catalogue files into the product contract.',
      sourceDescriptor: { label: 'Supplier catalogue CSV', kind: 'file', format: 'csv' },
      destinationDescriptor: { label: 'Product contract', kind: 'json_schema' },
      confidence: 0.94,
      assumptions: ['The supplier sends one catalogue file at a time.'],
      clarifications: [],
    };

    const result = await interpretIntegrationIntent({
      config,
      secret: 'provider-secret-never-in-prompt',
      goal,
      model: mockModel(output, (options) => {
        providerRequest = options as typeof providerRequest;
      }),
    });

    expect(result.interpretation).toEqual(output);
    const prompt = providerRequest?.prompt as
      | Array<{ role: string; content: unknown }>
      | undefined;
    expect(prompt?.find((message) => message.role === 'user')?.content).toEqual([
      { type: 'text', text: JSON.stringify({ goal }) },
    ]);
    expect(JSON.stringify(providerRequest)).not.toContain('provider-secret-never-in-prompt');
    expect(providerRequest?.maxOutputTokens).toBe(700);
    expect(result.usage).toEqual({ inputTokens: 12, outputTokens: 18 });
    expect(result.provenance).toEqual({
      provider: 'openai',
      model: 'mock-model',
      promptTemplate: 'integration-intent-v1',
      contextFingerprint: expect.stringMatching(/^sha256:/),
      responseFingerprint: expect.stringMatching(/^sha256:/),
    });
    expect(result.provenance).not.toHaveProperty('prompt');
    expect(result.provenance).not.toHaveProperty('response');
    expect(interpretationProvenanceSchema.parse(result.provenance)).toEqual(result.provenance);
  });

  it('rejects invented endpoint kinds and unbounded copy', () => {
    expect(() =>
      integrationIntentResponseSchema.parse({
        name: 'A'.repeat(81),
        purpose: 'Purpose',
        sourceDescriptor: { label: 'Source', kind: 'invented_connector' },
        destinationDescriptor: { label: 'Destination', kind: 'json_schema' },
        confidence: 0.9,
        assumptions: [],
        clarifications: [],
      }),
    ).toThrow();
  });

  it('blocks credentials before invoking the model', async () => {
    let called = false;
    const model = mockModel({}, () => {
      called = true;
    });

    await expect(
      interpretIntegrationIntent({
        config,
        secret: 'provider-secret',
        goal: 'Import products with api_key=sk_live_12345678901234567890',
        model,
      }),
    ).rejects.toThrow(/credential or secret/);
    expect(called).toBe(false);
  });
});

describe('Integration rule interpretation', () => {
  it('materializes a provider recipe into the existing validation schema', async () => {
    const result = await interpretIntegrationRule({
      config,
      secret: 'mock-secret',
      text: 'Reject rows where supplier SKU is blank.',
      model: mockModel({
        status: 'ready',
        candidate: {
          kind: 'validation',
          target: 'supplier_sku',
          operation: 'required',
          severity: 'error',
        },
        confidence: 0.98,
        assumptions: [],
        question: null,
      }),
    });

    expect(result.interpretation).toEqual({
      status: 'ready',
      structured: {
        kind: 'validation',
        target: 'supplier_sku',
        rule: { op: 'required' },
        severity: 'error',
      },
      confidence: 0.98,
      assumptions: [],
      question: null,
    });
    expect(result.provenance).toEqual({
      provider: 'openai',
      model: 'mock-model',
      promptTemplate: 'integration-rule-v1',
      contextFingerprint: expect.stringMatching(/^sha256:/),
      responseFingerprint: expect.stringMatching(/^sha256:/),
    });
  });

  it('keeps an ambiguous but closed transform inactive behind one confirmation', async () => {
    let providerRequest: { maxOutputTokens?: unknown } | undefined;
    const result = await interpretIntegrationRule({
      config,
      secret: 'mock-secret',
      text: 'Convert order timestamps to local time.',
      runtime: { maxOutputTokens: 50_000 },
      model: mockModel(
        {
          status: 'needs_confirmation',
          candidate: {
            kind: 'transform',
            target: 'order_timestamp',
            operation: 'timezone_convert',
            source: 'order_timestamp',
            from: 'UTC',
            to: 'America/New_York',
          },
          confidence: 0.62,
          assumptions: ['The source timestamps are UTC.'],
          question: 'Should local time mean America/New_York?',
        },
        (options) => {
          providerRequest = options as typeof providerRequest;
        },
      ),
    });

    expect(result.interpretation).toEqual({
      status: 'needs_confirmation',
      structured: {
        kind: 'transform',
        target: 'order_timestamp',
        transform: {
          op: 'timezone_convert',
          input: { op: 'field', name: 'order_timestamp' },
          from: 'UTC',
          to: 'America/New_York',
        },
      },
      confidence: 0.62,
      assumptions: ['The source timestamps are UTC.'],
      question: 'Should local time mean America/New_York?',
    });
    expect(providerRequest?.maxOutputTokens).toBe(1_200);
  });

  it('rejects arbitrary code, unsupported operations, extra fields, and missing questions', () => {
    expect(() =>
      integrationRuleCandidateSchema.parse({
        kind: 'transform',
        target: 'sku',
        operation: 'javascript',
        source: 'sku',
        code: 'return process.env',
      }),
    ).toThrow();
    expect(() =>
      ruleInterpretationResponseSchema.parse({
        status: 'needs_confirmation',
        candidate: {
          kind: 'validation',
          target: 'sku',
          operation: 'required',
          severity: 'error',
        },
        confidence: 0.5,
        assumptions: [],
        question: null,
      }),
    ).toThrow();
  });
});
