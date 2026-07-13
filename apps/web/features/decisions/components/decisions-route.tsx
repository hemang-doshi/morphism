'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { workspaceQueryKeys } from '@/features/workspace/api/workspace';

import { decisionQueryKeys, decisionsClient } from '../api/decisions';
import type { DecisionMutationResult, DecisionSet } from '../model/types';
import { DecisionWorkspace } from './decision-workspace';
import styles from './decisions.module.css';

function updateDecisionSet(
  current: DecisionSet | undefined,
  decisionId: string,
  result: DecisionMutationResult,
) {
  if (!current) return current;
  return {
    draftChecksum: result.draftChecksum,
    decisions: current.decisions.map((decision) =>
      decision.id === decisionId
        ? result.decision ?? (result.applied ? { ...decision, status: 'resolved' as const } : decision)
        : decision,
    ),
  } satisfies DecisionSet;
}

export function DecisionsRoute({ integrationId }: { integrationId: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const key = decisionQueryKeys.forIntegration(integrationId);
  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => decisionsClient.list(integrationId, signal),
  });

  const refreshRelated = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: workspaceQueryKeys.detail(integrationId) }),
      queryClient.invalidateQueries({ queryKey: workspaceQueryKeys.activity(integrationId) }),
      queryClient.invalidateQueries({ queryKey: ['integration', integrationId, 'canvas'] }),
      queryClient.invalidateQueries({ queryKey: ['integration', integrationId, 'tests'] }),
      queryClient.invalidateQueries({ queryKey: ['integration', integrationId, 'rules'] }),
    ]);
  };

  if (query.isPending) {
    return (
      <div className={styles.routeLoading} aria-busy="true">
        <Skeleton className="h-14 w-full" />
        <div><Skeleton className="h-[38rem] w-full" /><Skeleton className="h-[38rem] w-full" /></div>
        <span className="sr-only" role="status">Loading decisions</span>
      </div>
    );
  }

  if (query.isError) {
    return (
      <section className={styles.routeError} role="alert">
        <p className={styles.eyebrow}>Decisions unavailable</p>
        <h2>The decision queue could not be loaded.</h2>
        <p>
          {query.error instanceof Error ? query.error.message : 'The local API request failed.'}
          {' '}Your active draft remains unchanged.
        </p>
        <Button onClick={() => void query.refetch()} variant="outline">Try again</Button>
      </section>
    );
  }

  return (
    <DecisionWorkspace
      decisions={query.data.decisions}
      draftChecksum={query.data.draftChecksum}
      initialDecisionId={searchParams.get('decision')}
      onOpenCanvas={(decisionId) =>
        router.push(
          `/integrations/${encodeURIComponent(integrationId)}/canvas?decision=${encodeURIComponent(decisionId)}`,
        )
      }
      onRefresh={() => void query.refetch()}
      onResolve={async (attempt) => {
        const result = await decisionsClient.resolve(integrationId, attempt);
        queryClient.setQueryData<DecisionSet>(key, (current) =>
          updateDecisionSet(current, attempt.decisionId, result),
        );
        await refreshRelated();
        return result;
      }}
    />
  );
}
