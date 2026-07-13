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

type AdapterWorkspace = {
  draft: {
    mappings?: Array<Record<string, unknown>>;
    ignoredSources?: Array<{ name: string; reason?: string }>;
  };
};

function activeProvider(value: unknown): BuildProvider[] {
  return (value as BuildProvider[]).filter((provider) => provider.secretStatus !== 'missing');
}

export const buildApi = {
  providers: () => apiRequest('/ai/providers', { parse: activeProvider }),
  preview: async (integrationId: string, providerConfigId: string): Promise<BuildPrivacyPreview> => {
    const response = await apiRequest<{ preview: BuildPrivacyPreview }>(
      `/adapters/${encodeURIComponent(integrationId)}/suggestions/ai/preview`,
      { method: 'POST', body: { providerConfigId } },
    );
    return response.preview;
  },
  start: (integrationId: string, providerConfigId: string, previewFingerprint: string) =>
    apiRequest<{ taskId: string }>(
      `/adapters/${encodeURIComponent(integrationId)}/suggestions/ai/run`,
      { method: 'POST', body: { providerConfigId, previewFingerprint } },
    ),
  task: (taskId: string) => apiRequest<BuildTask>(`/ai/tasks/${encodeURIComponent(taskId)}`),
  cancel: (taskId: string) =>
    apiRequest<Pick<BuildTask, 'id' | 'status' | 'stage'>>(
      `/ai/tasks/${encodeURIComponent(taskId)}/cancel`,
      { method: 'POST' },
    ),
  async finalize(integrationId: string, task: BuildTask) {
    if (!task.result) throw new Error('The completed build did not include a result.');
    const workspace = await apiRequest<AdapterWorkspace>(`/adapters/${encodeURIComponent(integrationId)}`);
    const current = workspace.draft.mappings ?? [];
    const protectedTargets = new Set(
      current
        .filter((mapping) => mapping.status === 'approved' || mapping.locked === true)
        .map((mapping) => String(mapping.target)),
    );
    const proposals = task.result.proposals
      .filter((proposal) => typeof proposal.target === 'string' && !protectedTargets.has(proposal.target))
      .map((proposal): Record<string, unknown> => ({
        ...proposal,
        status: proposal.status === 'approved' ? 'suggested' : proposal.status,
      }));
    const proposalTargets = new Set(proposals.map((proposal) => String(proposal['target'])));
    await apiRequest(`/adapters/${encodeURIComponent(integrationId)}/mappings`, {
      method: 'PATCH',
      body: {
        mappings: [
          ...current.filter(
            (mapping) => protectedTargets.has(String(mapping.target)) || !proposalTargets.has(String(mapping.target)),
          ),
          ...proposals,
        ],
        ignoredSources: workspace.draft.ignoredSources ?? [],
      },
    });
    await apiRequest(`/integrations/${encodeURIComponent(integrationId)}/creation-draft`, {
      method: 'PATCH',
      body: { currentStep: 'build', completed: true },
    });
    return {
      proposalCount: proposals.length,
      clarificationCount: task.result.clarifications.length,
    };
  },
};
