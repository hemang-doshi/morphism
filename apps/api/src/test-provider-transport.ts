import { createHash } from 'node:crypto';

import type { AIResponse, IntegrationRuleInterpretation } from '@morphism/provider-sdk';

import type { RouteDependencies } from './routes.js';

type TestTransportDependencies = Pick<
  RouteDependencies,
  | 'testProviderConnection'
  | 'resolveModelCapabilities'
  | 'runMappingAI'
  | 'interpretIntegrationIntent'
  | 'interpretIntegrationRule'
>;

function fingerprint(value: unknown): string {
  return `sha256:${createHash('sha256').update(JSON.stringify(value)).digest('hex')}`;
}

function fieldReference(text: string): string {
  const direct = text.match(
    /\b(?:require|requires|required|uppercase|lowercase|trim|blank)\s+(?:the\s+)?(?:field\s+)?[`"']?([A-Za-z_][A-Za-z0-9_.-]*)/i,
  )?.[1];
  if (direct && !['every', 'all', 'values', 'value'].includes(direct.toLowerCase())) return direct;
  const quoted = text.match(/[`"]([A-Za-z_][A-Za-z0-9_.-]*)[`"]/)?.[1];
  return quoted ?? 'id';
}

function interpretedRule(text: string): IntegrationRuleInterpretation {
  const field = fieldReference(text);
  const normalized = text.toLowerCase();
  const operation = (['uppercase', 'lowercase', 'trim'] as const).find((candidate) =>
    normalized.includes(candidate),
  );
  if (operation) {
    return {
      status: 'ready',
      structured: {
        kind: 'transform',
        target: field,
        transform: { op: operation, input: { op: 'field', name: field } },
      },
      confidence: 1,
      assumptions: [],
      question: null,
    };
  }
  return {
    status: 'ready',
    structured: {
      kind: 'validation',
      target: field,
      rule: { op: 'required' },
      severity: 'error',
    },
    confidence: 1,
    assumptions: [],
    question: null,
  };
}

/**
 * Deterministic provider behavior for browser/API automation. Shipping this
 * module is safe because neither flag can enable it outside Node's test mode.
 */
export function testProviderTransportDependencies(
  environment: NodeJS.ProcessEnv,
): TestTransportDependencies | undefined {
  if (
    environment.NODE_ENV !== 'test' ||
    environment.MORPHISM_TEST_PROVIDER_TRANSPORT !== '1'
  )
    return undefined;

  return {
    resolveModelCapabilities: async () => ({
      outputTokenLimit: 4_096,
      supportsStructuredOutput: true,
      discoveredAt: '2000-01-01T00:00:00.000Z',
      source: 'fallback',
    }),
    testProviderConnection: async () => ({ ok: true, inputTokens: 4, outputTokens: 2 }),
    runMappingAI: async ({ sourceNames, targetNames }) => {
      const sources = [...sourceNames].sort();
      const targets = [...targetNames].sort();
      const target = targets[0];
      const source = target && sourceNames.has(target) ? target : sources[0];
      const response: AIResponse =
        source && target
          ? {
              proposals: [
                {
                  id: `test_mapping_${target.replaceAll(/[^A-Za-z0-9_]/g, '_')}`,
                  target,
                  sources: [source],
                  transform: { op: 'identity', input: { op: 'field', name: source } },
                  modelConfidence: 0.9,
                  evidence: ['The deterministic test transport used exact supplied field names.'],
                  assumptions: [],
                  risks: ['Human confirmation is required for this test-only semantic proposal.'],
                  clarificationQuestion: `Confirm that ${source} is the intended source for ${target}.`,
                },
              ],
              clarifications: [],
            }
          : { proposals: [], clarifications: [] };
      return {
        response,
        usage: { inputTokens: Math.max(1, sources.length + targets.length), outputTokens: 32 },
        responseFingerprint: fingerprint(response),
      };
    },
    interpretIntegrationIntent: async ({ config, goal }) => {
      const interpretation = {
        name: 'Test Integration',
        purpose: goal.slice(0, 280),
        sourceDescriptor: {
          label: 'Representative source JSON',
          kind: 'sample_json' as const,
          format: 'json',
        },
        destinationDescriptor: {
          label: 'Destination JSON Schema',
          kind: 'json_schema' as const,
          format: 'json_schema',
        },
        confidence: 1,
        assumptions: [],
        clarifications: [],
      };
      return {
        interpretation,
        usage: { inputTokens: Math.max(1, Math.ceil(goal.length / 4)), outputTokens: 48 },
        provenance: {
          provider: config.provider,
          model: config.model,
          promptTemplate: 'integration-intent-v1',
          contextFingerprint: fingerprint({ goal }),
          responseFingerprint: fingerprint(interpretation),
        },
      };
    },
    interpretIntegrationRule: async ({ config, text }) => {
      const interpretation = interpretedRule(text);
      return {
        interpretation,
        usage: { inputTokens: Math.max(1, Math.ceil(text.length / 4)), outputTokens: 24 },
        provenance: {
          provider: config.provider,
          model: config.model,
          promptTemplate: 'integration-rule-v1',
          contextFingerprint: fingerprint({ rule: text }),
          responseFingerprint: fingerprint(interpretation),
        },
      };
    },
  };
}
