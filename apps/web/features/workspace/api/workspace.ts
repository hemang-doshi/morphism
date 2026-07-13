import {
  integrationActivityItemSchema,
  integrationDetailSchema,
  type IntegrationActivityItem,
  type IntegrationDetail,
} from '@morphism/domain';

import { apiRequest } from '@/features/shared/api/client';

export const workspaceQueryKeys = {
  detail: (integrationId: string) => ['integration', integrationId, 'detail'] as const,
  activity: (integrationId: string) => ['integration', integrationId, 'activity'] as const,
};

export interface WorkspaceClient {
  detail(integrationId: string, signal?: AbortSignal): Promise<IntegrationDetail>;
  activity(integrationId: string, signal?: AbortSignal): Promise<IntegrationActivityItem[]>;
}

export const workspaceClient: WorkspaceClient = {
  detail: (integrationId, signal) =>
    apiRequest(`/integrations/${encodeURIComponent(integrationId)}`, {
      ...(signal ? { signal } : {}),
      parse: (value) => integrationDetailSchema.parse(value),
    }),
  activity: (integrationId, signal) =>
    apiRequest(`/integrations/${encodeURIComponent(integrationId)}/activity`, {
      ...(signal ? { signal } : {}),
      parse: (value) => integrationActivityItemSchema.array().parse(value),
    }),
};
