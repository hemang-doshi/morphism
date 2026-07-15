import {
  integrationSummarySchema,
  integrationDetailSchema,
  onboardingStatusSchema,
  type IntegrationSummary,
  type OnboardingStatus,
} from '@morphism/domain';

import { apiRequest } from '@/features/shared/api/client';

export const integrationQueryKeys = {
  all: ['integrations'] as const,
  list: (collection: string) => ['integrations', { collection }] as const,
  onboarding: ['onboarding-status'] as const,
};

export const integrationsApi = {
  list: ({ signal, collection = '' }: { signal?: AbortSignal; collection?: string } = {}): Promise<IntegrationSummary[]> =>
    apiRequest(`/integrations${collection ? `?collection=${encodeURIComponent(collection)}` : ''}`, {
      ...(signal ? { signal } : {}),
      parse: (value) => integrationSummarySchema.array().parse(value),
    }),
  onboardingStatus: ({ signal }: { signal?: AbortSignal } = {}): Promise<OnboardingStatus> =>
    apiRequest('/onboarding/status', {
      ...(signal ? { signal } : {}),
      parse: (value) => onboardingStatusSchema.parse(value),
    }),
  setArchived: (integrationId: string, archived: boolean) =>
    apiRequest(`/integrations/${encodeURIComponent(integrationId)}`, {
      method: 'PATCH',
      body: { action: archived ? 'archive' : 'restore' },
      parse: (value) => integrationDetailSchema.parse(value),
    }),
};
