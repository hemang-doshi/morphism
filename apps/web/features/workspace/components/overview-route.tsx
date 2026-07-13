'use client';

import { useQuery } from '@tanstack/react-query';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

import { workspaceClient, workspaceQueryKeys } from '../api/workspace';
import { IntegrationOverview } from './integration-overview';
import styles from './workspace.module.css';

export function OverviewRoute({ integrationId }: { integrationId: string }) {
  const detail = useQuery({
    queryKey: workspaceQueryKeys.detail(integrationId),
    queryFn: ({ signal }) => workspaceClient.detail(integrationId, signal),
  });
  const activity = useQuery({
    queryKey: workspaceQueryKeys.activity(integrationId),
    queryFn: ({ signal }) => workspaceClient.activity(integrationId, signal),
  });

  if (detail.isPending || activity.isPending) {
    return (
      <div className={styles.overviewLoading} aria-busy="true">
        <Skeleton className="h-36 w-full" />
        <div><Skeleton className="h-48 w-full" /><Skeleton className="h-48 w-full" /></div>
        <span className="sr-only" role="status">Loading Integration overview</span>
      </div>
    );
  }

  if (detail.isError || activity.isError) {
    const error = detail.error ?? activity.error;
    return (
      <section className={styles.routeError} role="alert">
        <p className={styles.eyebrow}>Integration overview unavailable</p>
        <h2>The overview could not be loaded.</h2>
        <p>
          {error instanceof Error ? error.message : 'The local API request failed.'} Your saved
          Integration was not changed.
        </p>
        <Button
          onClick={() => void Promise.all([detail.refetch(), activity.refetch()])}
          variant="outline"
        >
          Try again
        </Button>
      </section>
    );
  }

  return <IntegrationOverview integration={detail.data} activity={activity.data} />;
}
