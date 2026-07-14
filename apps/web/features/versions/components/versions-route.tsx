'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import {
  invalidateWorkspaceQueries,
  workspaceInvalidationKeys,
  workspaceQueryKeys,
} from '@/features/workspace/api/workspace';

import { versionsApi } from '../api/versions';
import { VersionWorkspace, type ApprovalRequest } from './version-workspace';
import styles from './versions.module.css';

type VersionTransition =
  | { kind: 'personal'; request: ApprovalRequest }
  | { kind: 'request'; request: ApprovalRequest }
  | { kind: 'review'; decision: 'approved' | 'rejected'; comment: string; request: ApprovalRequest }
  | { kind: 'publish'; request: ApprovalRequest };

export function VersionsRoute({ integrationId }: { integrationId: string }) {
  const queryClient = useQueryClient();
  const versions = useQuery({ queryKey: workspaceQueryKeys.versions(integrationId), queryFn: ({ signal }) => versionsApi.get(integrationId, signal), retry: 1 });
  const session = useQuery({
    queryKey: ['workspace-session'],
    queryFn: ({ signal }) => versionsApi.session(signal),
    retry: 1,
  });
  const transition = useMutation({
    mutationFn: (action: VersionTransition) => {
      switch (action.kind) {
        case 'personal':
          return versionsApi.approveAndPublish(integrationId, action.request);
        case 'request':
          return versionsApi.requestApproval(integrationId, action.request);
        case 'review':
          return versionsApi.review(
            integrationId,
            action.decision,
            action.comment,
            action.request,
          );
        case 'publish':
          return versionsApi.publish(integrationId, action.request);
      }
    },
    onSettled: async () => {
      await invalidateWorkspaceQueries(
        queryClient,
        workspaceInvalidationKeys.versionMutation(integrationId),
      );
    },
  });
  return (
    <section className={styles.page}>
      <header><div><p>Immutable delivery history</p><h1>Versions</h1><span>Review business impact, satisfy approval policy, then publish an immutable contract version.</span></div></header>
      {versions.isPending || session.isPending ? <p role="status" className={styles.loading}>Loading version evidence…</p> : null}
      {versions.error || session.error ? <section className={styles.error} role="alert"><h2>Versions unavailable</h2><p>{(versions.error ?? session.error)?.message}</p><button onClick={() => void Promise.all([versions.refetch(), session.refetch()])}>Try again</button></section> : null}
      {versions.data && session.data ? (
        <VersionWorkspace
          data={versions.data}
          integrationId={integrationId}
          session={session.data}
          onApprove={async (request) => {
            await transition.mutateAsync({ kind: 'personal', request });
          }}
          onRequestApproval={async (request) => {
            await transition.mutateAsync({ kind: 'request', request });
          }}
          onReview={async (decision, comment, request) => {
            await transition.mutateAsync({ kind: 'review', decision, comment, request });
          }}
          onPublish={async (request) => {
            await transition.mutateAsync({ kind: 'publish', request });
          }}
        />
      ) : null}
    </section>
  );
}
