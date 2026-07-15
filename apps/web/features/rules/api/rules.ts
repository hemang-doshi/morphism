import {
  externalCallPreviewSchema,
  integrationRuleSchema,
  type ExternalCallPreview,
  type IntegrationRule,
} from '@morphism/domain';

import { apiRequest } from '@/features/shared/api/client';

export const rulesApi = {
  preview(integrationId: string, text: string, ruleId?: string): Promise<ExternalCallPreview> {
    return apiRequest(`/integrations/${encodeURIComponent(integrationId)}/rules/preview`, {
      method: 'POST',
      body: { text, ...(ruleId ? { ruleId } : {}) },
      parse: (value) => externalCallPreviewSchema.parse(value),
    });
  },
  create(integrationId: string, text: string, confirmationToken: string): Promise<IntegrationRule> {
    return apiRequest(`/integrations/${encodeURIComponent(integrationId)}/rules`, {
      method: 'POST',
      body: { text, confirmationToken },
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
    confirmationToken: string,
  ): Promise<IntegrationRule> {
    return apiRequest(
      `/integrations/${encodeURIComponent(integrationId)}/rules/${encodeURIComponent(ruleId)}`,
      {
        method: 'PATCH',
        body: { ...input, confirmationToken },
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
  list(integrationId: string, signal?: AbortSignal): Promise<IntegrationRule[]> {
    return apiRequest(`/integrations/${encodeURIComponent(integrationId)}/rules`, {
      ...(signal ? { signal } : {}),
      parse: (value) => integrationRuleSchema.array().parse(value),
    });
  },
};
