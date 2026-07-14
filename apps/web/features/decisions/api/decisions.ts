import {
  decisionResolutionResultSchema,
  integrationDecisionSchema,
  integrationDecisionStateSchema,
} from '@morphism/domain';

import { apiRequest } from '@/features/shared/api/client';
import { workspaceQueryKeys } from '@/features/workspace/api/workspace';

import type {
  DecisionMutationResult,
  DecisionResolutionAttempt,
  DecisionSet,
} from '../model/types';

export const decisionQueryKeys = {
  forIntegration: workspaceQueryKeys.decisions,
};

function parseDecisionSet(value: unknown): DecisionSet {
  const current = integrationDecisionStateSchema.safeParse(value);
  if (current.success) {
    return { decisions: current.data.items, draftChecksum: current.data.draftChecksum };
  }
  const legacy = integrationDecisionSchema.array().safeParse(value);
  if (legacy.success) return { decisions: legacy.data, draftChecksum: null };
  if (!value || typeof value !== 'object') throw legacy.error;
  const candidate = value as Record<string, unknown>;
  return {
    decisions: integrationDecisionSchema.array().parse(candidate.decisions),
    draftChecksum:
      typeof candidate.draftChecksum === 'string' && candidate.draftChecksum.length > 0
        ? candidate.draftChecksum
        : null,
  };
}

function parseMutationResult(value: unknown): DecisionMutationResult {
  return decisionResolutionResultSchema.parse(value);
}

export interface DecisionsClient {
  list(integrationId: string, signal?: AbortSignal): Promise<DecisionSet>;
  resolve(integrationId: string, attempt: DecisionResolutionAttempt): Promise<DecisionMutationResult>;
}

export const decisionsClient: DecisionsClient = {
  list: (integrationId, signal) =>
    apiRequest(`/integrations/${encodeURIComponent(integrationId)}/decisions`, {
      ...(signal ? { signal } : {}),
      parse: parseDecisionSet,
    }),
  resolve: (integrationId, attempt) =>
    apiRequest(
      `/integrations/${encodeURIComponent(integrationId)}/decisions/${encodeURIComponent(attempt.decisionId)}`,
      {
        method: 'PATCH',
        body: {
          optionId: attempt.optionId,
          promoteToRule: attempt.promoteToRule,
          expectedDraftChecksum: attempt.expectedDraftChecksum,
          ...('answer' in attempt ? { answer: attempt.answer } : {}),
        },
        parse: parseMutationResult,
      },
    ),
};
