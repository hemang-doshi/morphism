import { apiRequest } from '@/features/shared/api/client';
import { externalCallPreviewSchema, type ExternalCallPreview } from '@morphism/domain';
import type { ProviderConfigurationPayload, ProviderKind } from '../model/provider';

export type SecurityStatus = { mode: string; retentionAvailable: boolean };
export type ConfiguredProvider = {
  id: string;
  provider: ProviderKind;
  model: string;
  endpoint?: string;
  endpointHost: string;
  secretStatus: 'session' | 'environment' | 'encrypted' | 'missing';
};

export type ProviderVerification = { ok?: boolean; structuredAnalysisSupported?: boolean };

export const providerOnboardingApi = {
  getSecurityStatus: () => apiRequest<SecurityStatus>('/security/status'),
  listProviders: () => apiRequest<ConfiguredProvider[]>('/ai/providers'),
  saveProvider: (payload: ProviderConfigurationPayload) =>
    apiRequest<ConfiguredProvider>('/ai/providers', { method: 'POST', body: payload }),
  previewProviderTest: (providerId: string): Promise<ExternalCallPreview> =>
    apiRequest(`/ai/providers/${providerId}/test-preview`, {
      method: 'POST',
      parse: (value) => externalCallPreviewSchema.parse(value),
    }),
  verifyProvider: (providerId: string, confirmationToken: string) =>
    apiRequest<ProviderVerification>(`/ai/providers/${providerId}/test`, {
      method: 'POST',
      body: { confirmationToken },
    }),
};
