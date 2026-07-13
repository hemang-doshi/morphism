'use client';

import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

import { workspaceClient, workspaceQueryKeys } from '../api/workspace';
import { IntegrationHeader } from './integration-header';
import { IntegrationLocalNav } from './integration-local-nav';
import styles from './workspace.module.css';

export function WorkspaceFrame({
  integrationId,
  children,
}: {
  integrationId: string;
  children: ReactNode;
}) {
  const detail = useQuery({
    queryKey: workspaceQueryKeys.detail(integrationId),
    queryFn: ({ signal }) => workspaceClient.detail(integrationId, signal),
  });

  return (
    <div className={styles.workspaceFrame}>
      {detail.isPending ? (
        <header className={styles.headerLoading} aria-busy="true">
          <Skeleton className="h-3 w-40" />
          <Skeleton className="h-8 w-96 max-w-full" />
          <Skeleton className="h-4 w-[32rem] max-w-full" />
          <span className="sr-only" role="status">Loading Integration</span>
        </header>
      ) : detail.isError ? (
        <section className={styles.headerError} role="alert">
          <div>
            <strong>This Integration could not be loaded.</strong>
            <p>Your saved Integration remains unchanged. Retry the local API request.</p>
          </div>
          <Button variant="outline" onClick={() => void detail.refetch()}>Try again</Button>
        </section>
      ) : (
        <IntegrationHeader integration={detail.data} />
      )}
      <IntegrationLocalNav integrationId={integrationId} />
      <div className={styles.routeContent}>{children}</div>
    </div>
  );
}
