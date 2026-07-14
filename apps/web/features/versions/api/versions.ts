import { apiRequest } from '@/features/shared/api/client';

import type {
  ApprovalRequest,
  VersionWorkspaceData,
  WorkspaceSession,
} from '../components/version-workspace';

const versionPath = (integrationId: string) =>
  `/integrations/${encodeURIComponent(integrationId)}/versions`;

function transitionPath(
  integrationId: string,
  action: 'request-approval' | 'approve' | 'publish',
  request: Pick<ApprovalRequest, 'draftId' | 'expectedDraftChecksum'>,
) {
  const query = new URLSearchParams({
    draftId: request.draftId,
    expectedDraftChecksum: request.expectedDraftChecksum,
  });
  return `${versionPath(integrationId)}/${action}?${query.toString()}`;
}

function publish(integrationId: string, request: ApprovalRequest) {
  return apiRequest(transitionPath(integrationId, 'publish', request), {
    method: 'POST',
    body: { semanticVersion: request.semanticVersion, confirmedChange: request.change },
  });
}

export const versionsApi = {
  get: (integrationId: string, signal?: AbortSignal) =>
    apiRequest<VersionWorkspaceData>(`/adapters/${encodeURIComponent(integrationId)}/versions`, { ...(signal ? { signal } : {}) }),
  session: (signal?: AbortSignal) =>
    apiRequest<WorkspaceSession>('/auth/session', { ...(signal ? { signal } : {}) }),
  async approveAndPublish(integrationId: string, request: ApprovalRequest) {
    if (request.draftStatus !== 'in_review') {
      await apiRequest(transitionPath(integrationId, 'request-approval', request), {
        method: 'POST',
      });
    }
    if (!request.actorApproved) {
      await apiRequest(transitionPath(integrationId, 'approve', request), {
        method: 'POST',
        body: {
          decision: 'approved',
          comment: 'Approved from the Integration version workspace.',
        },
      });
    }
    return publish(integrationId, request);
  },
  requestApproval(integrationId: string, request: ApprovalRequest) {
    return apiRequest(transitionPath(integrationId, 'request-approval', request), {
      method: 'POST',
    });
  },
  review(
    integrationId: string,
    decision: 'approved' | 'rejected',
    comment: string,
    request: ApprovalRequest,
  ) {
    return apiRequest(transitionPath(integrationId, 'approve', request), {
      method: 'POST',
      body: { decision, comment },
    });
  },
  publish,
};
