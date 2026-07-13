import {
  integrationCreationDraftSchema,
  integrationDetailSchema,
  type IntegrationCreationDraft,
  type IntegrationEndpointSummary,
  type DraftRule,
} from '@morphism/domain';

import { apiRequest } from '@/features/shared/api/client';

function provisionalName(goal: string) {
  const normalized = goal.trim().replace(/\s+/g, ' ');
  if (!normalized) return 'New integration';
  return normalized.length > 54 ? `${normalized.slice(0, 51).trimEnd()}…` : normalized;
}

export const creationDraftApi = {
  async create(goal: string): Promise<{ integrationId: string }> {
    const integration = await apiRequest('/integrations', {
      method: 'POST',
      body: { name: provisionalName(goal), purpose: goal, goal },
      parse: (value) => integrationDetailSchema.parse(value),
    });
    return { integrationId: integration.id };
  },
  interpret(integrationId: string, goal: string): Promise<IntegrationCreationDraft> {
    return apiRequest(`/integrations/${encodeURIComponent(integrationId)}/interpret-intent`, {
      method: 'POST',
      body: { goal },
      parse: (value) => integrationCreationDraftSchema.parse(value),
    });
  },
  get(integrationId: string): Promise<IntegrationCreationDraft> {
    return apiRequest(`/integrations/${encodeURIComponent(integrationId)}/creation-draft`, {
      parse: (value) => integrationCreationDraftSchema.parse(value),
    });
  },
  update(
    integrationId: string,
    input: {
      sourceDescriptor?: IntegrationEndpointSummary | null;
      destinationDescriptor?: IntegrationEndpointSummary | null;
      sourceArtifactId?: string | null;
      targetSchemaId?: string | null;
      contextRules?: DraftRule[];
      currentStep?: IntegrationCreationDraft['currentStep'];
      completed?: boolean;
    },
  ): Promise<IntegrationCreationDraft> {
    return apiRequest(`/integrations/${encodeURIComponent(integrationId)}/creation-draft`, {
      method: 'PATCH',
      body: input,
      parse: (value) => integrationCreationDraftSchema.parse(value),
    });
  },
};
