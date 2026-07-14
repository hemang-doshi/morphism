import { apiRequest } from '@/features/shared/api/client';

import type { BuildTask } from '../components/build-progress';

export type BuildProvider = {
  id: string;
  provider: string;
  model: string;
  endpointHost: string;
  secretStatus: 'session' | 'environment' | 'encrypted' | 'missing';
};

export type BuildPrivacyPreview = {
  provider: string;
  model: string;
  endpointHost: string;
  fields: Array<{ name: string; type: string; masked: boolean }>;
  excluded: Array<{ name: string; reason: string }>;
  targetFields: Array<{ path: string; type: string; required: boolean }>;
  outboundPayload: Record<string, unknown>;
  estimatedInputTokens: number;
  estimatedOutputTokens: number;
  estimatedCost?: number;
  contextFingerprint: string;
  retentionWarning: string;
  rawValuesIncluded: false;
};

function activeProvider(value: unknown): BuildProvider[] {
  return (value as BuildProvider[]).filter((provider) => provider.secretStatus !== 'missing');
}

export const buildApi = {
  providers: () => apiRequest('/ai/providers', { parse: activeProvider }),
  current: async (integrationId: string): Promise<BuildTask | null> => {
    const response = await apiRequest<{ task: BuildTask | null }>(
      `/integrations/${encodeURIComponent(integrationId)}/build`,
    );
    return response.task;
  },
  preview: async (integrationId: string, providerConfigId: string): Promise<BuildPrivacyPreview> => {
    const response = await apiRequest<{ preview: BuildPrivacyPreview }>(
      `/adapters/${encodeURIComponent(integrationId)}/suggestions/ai/preview`,
      { method: 'POST', body: { providerConfigId } },
    );
    return response.preview;
  },
  start: (integrationId: string, providerConfigId: string, previewFingerprint: string) =>
    apiRequest<{ taskId: string }>(
      `/integrations/${encodeURIComponent(integrationId)}/build`,
      { method: 'POST', body: { providerConfigId, previewFingerprint } },
    ),
  task: (taskId: string) => apiRequest<BuildTask>(`/ai/tasks/${encodeURIComponent(taskId)}`),
  cancel: (taskId: string) =>
    apiRequest<Pick<BuildTask, 'id' | 'status' | 'stage'>>(
      `/ai/tasks/${encodeURIComponent(taskId)}/cancel`,
      { method: 'POST' },
    ),
  async finalize(task: BuildTask) {
    if (!task.result) throw new Error('The completed build did not include a result.');
    if (!task.result.application)
      throw new Error('The completed build was not applied to the Integration draft.');
    return {
      proposalCount: task.result.application.proposalCount,
      clarificationCount: task.result.application.clarificationCount,
    };
  },
};
