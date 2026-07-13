import { apiRequest } from '@/features/shared/api/client';

import type { ApprovalRequest, VersionWorkspaceData } from '../components/version-workspace';

export const versionsApi = {
  get: (integrationId: string, signal?: AbortSignal) =>
    apiRequest<VersionWorkspaceData>(`/adapters/${encodeURIComponent(integrationId)}/versions`, { ...(signal ? { signal } : {}) }),
  async approveAndPublish(request: ApprovalRequest) {
    await apiRequest(`/contracts/${encodeURIComponent(request.draftId)}/request-approval`, { method: 'POST' });
    await apiRequest(`/contracts/${encodeURIComponent(request.draftId)}/approve`, {
      method: 'POST',
      body: { decision: 'approved', comment: 'Approved from the Integration version workspace.' },
    });
    return apiRequest(`/contracts/${encodeURIComponent(request.draftId)}/publish`, {
      method: 'POST',
      body: { semanticVersion: request.semanticVersion, confirmedChange: request.change },
    });
  },
};
