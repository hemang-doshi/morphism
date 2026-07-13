'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { versionsApi } from '../api/versions';
import { VersionWorkspace } from './version-workspace';
import styles from './versions.module.css';

export function VersionsRoute({ integrationId }: { integrationId: string }) {
  const queryClient = useQueryClient();
  const versions = useQuery({ queryKey: ['integration-versions', integrationId], queryFn: ({ signal }) => versionsApi.get(integrationId, signal), retry: 1 });
  const approval = useMutation({
    mutationFn: versionsApi.approveAndPublish,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['integration-versions', integrationId] }),
        queryClient.invalidateQueries({ queryKey: ['integrations'] }),
      ]);
    },
  });
  return (
    <main className={styles.page}>
      <header><div><p>Immutable delivery history</p><h1>Versions</h1><span>Review business impact, satisfy approval policy, then publish an immutable contract version.</span></div></header>
      {versions.isPending ? <p role="status" className={styles.loading}>Loading version evidence…</p> : null}
      {versions.error ? <section className={styles.error} role="alert"><h2>Versions unavailable</h2><p>{versions.error.message}</p><button onClick={() => void versions.refetch()}>Try again</button></section> : null}
      {versions.data ? (
        <VersionWorkspace
          data={versions.data}
          onApprove={async (request) => {
            await approval.mutateAsync(request);
          }}
        />
      ) : null}
    </main>
  );
}
