import { integrationRuleSchema, type IntegrationRule } from '@morphism/domain';

import { apiRequest } from '@/features/shared/api/client';

export const rulesApi = {
  create(integrationId: string, text: string): Promise<IntegrationRule> {
    return apiRequest(`/integrations/${encodeURIComponent(integrationId)}/rules`, {
      method: 'POST',
      body: { text },
      parse: (value) => integrationRuleSchema.parse(value),
    });
  },
  confirm(integrationId: string, ruleId: string): Promise<IntegrationRule> {
    return apiRequest(
      `/integrations/${encodeURIComponent(integrationId)}/rules/${encodeURIComponent(ruleId)}`,
      {
        method: 'PATCH',
        body: { action: 'confirm' },
        parse: (value) => integrationRuleSchema.parse(value),
      },
    );
  },
  update(
    integrationId: string,
    ruleId: string,
    input: { text: string; expectedRevision: number },
  ): Promise<IntegrationRule> {
    return apiRequest(
      `/integrations/${encodeURIComponent(integrationId)}/rules/${encodeURIComponent(ruleId)}`,
      {
        method: 'PATCH',
        body: input,
        parse: (value) => integrationRuleSchema.parse(value),
      },
    );
  },
  archive(integrationId: string, ruleId: string, expectedRevision: number): Promise<IntegrationRule> {
    return apiRequest(
      `/integrations/${encodeURIComponent(integrationId)}/rules/${encodeURIComponent(ruleId)}`,
      {
        method: 'PATCH',
        body: { action: 'archive', expectedRevision },
        parse: (value) => integrationRuleSchema.parse(value),
      },
    );
  },
  remove(integrationId: string, ruleId: string): Promise<void> {
    return apiRequest(
      `/integrations/${encodeURIComponent(integrationId)}/rules/${encodeURIComponent(ruleId)}`,
      { method: 'DELETE', parse: () => undefined },
    );
  },
  list(integrationId: string): Promise<IntegrationRule[]> {
    return apiRequest(`/integrations/${encodeURIComponent(integrationId)}/rules`, {
      parse: (value) => integrationRuleSchema.array().parse(value),
    });
  },
};
