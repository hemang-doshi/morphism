import {
  integrationActivityItemSchema,
  integrationDetailSchema,
  type IntegrationActivityItem,
  type IntegrationDetail,
} from '@morphism/domain';
import type { QueryClient } from '@tanstack/react-query';

import { apiRequest } from '@/features/shared/api/client';

export const workspaceQueryKeys = {
  integrations: ['integrations'] as const,
  detail: (integrationId: string) => ['integration', integrationId, 'detail'] as const,
  activity: (integrationId: string) => ['integration', integrationId, 'activity'] as const,
  decisions: (integrationId: string) => ['integration', integrationId, 'decisions'] as const,
  tests: (integrationId: string) => ['integration-tests', integrationId] as const,
  rules: (integrationId: string) => ['integration-rules', integrationId] as const,
  versions: (integrationId: string) => ['integration-versions', integrationId] as const,
  exportManifest: (integrationId: string) =>
    ['integration', integrationId, 'export-manifest'] as const,
};

export const workspaceInvalidationKeys = {
  decisionMutation: (integrationId: string) => [
    workspaceQueryKeys.detail(integrationId),
    workspaceQueryKeys.activity(integrationId),
    workspaceQueryKeys.tests(integrationId),
    workspaceQueryKeys.rules(integrationId),
    workspaceQueryKeys.versions(integrationId),
    workspaceQueryKeys.exportManifest(integrationId),
    workspaceQueryKeys.integrations,
  ],
  draftMutation: (integrationId: string) => [
    workspaceQueryKeys.detail(integrationId),
    workspaceQueryKeys.activity(integrationId),
    workspaceQueryKeys.decisions(integrationId),
    workspaceQueryKeys.tests(integrationId),
    workspaceQueryKeys.rules(integrationId),
    workspaceQueryKeys.versions(integrationId),
    workspaceQueryKeys.exportManifest(integrationId),
    workspaceQueryKeys.integrations,
  ],
  versionMutation: (integrationId: string) => [
    workspaceQueryKeys.detail(integrationId),
    workspaceQueryKeys.activity(integrationId),
    workspaceQueryKeys.versions(integrationId),
    workspaceQueryKeys.exportManifest(integrationId),
    workspaceQueryKeys.integrations,
  ],
};

export async function invalidateWorkspaceQueries(
  queryClient: Pick<QueryClient, 'invalidateQueries'>,
  queryKeys: ReadonlyArray<readonly unknown[]>,
) {
  await Promise.all(queryKeys.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
}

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
