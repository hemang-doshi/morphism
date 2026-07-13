import {
  integrationSummarySchema,
  onboardingStatusSchema,
  type IntegrationSummary,
  type OnboardingStatus,
} from '@morphism/domain';

import { apiRequest } from '@/features/shared/api/client';

export const integrationQueryKeys = {
  all: ['integrations'] as const,
  onboarding: ['onboarding-status'] as const,
};

export const integrationsApi = {
  list: ({ signal }: { signal?: AbortSignal } = {}): Promise<IntegrationSummary[]> =>
    apiRequest('/integrations', {
      ...(signal ? { signal } : {}),
      parse: (value) => integrationSummarySchema.array().parse(value),
    }),
  onboardingStatus: ({ signal }: { signal?: AbortSignal } = {}): Promise<OnboardingStatus> =>
    apiRequest('/onboarding/status', {
      ...(signal ? { signal } : {}),
      parse: (value) => onboardingStatusSchema.parse(value),
    }),
};
