import type { IntegrationDecision } from '@morphism/domain';

export type DecisionSet = {
  decisions: IntegrationDecision[];
  draftChecksum: string | null;
};

export type DecisionResolutionAttempt = {
  decisionId: string;
  optionId: string;
  promoteToRule: boolean;
  expectedDraftChecksum: string;
  answer?: unknown;
};

export type DecisionMutationResult = {
  applied: boolean;
  decision: IntegrationDecision | null;
  draftChecksum: string;
};
