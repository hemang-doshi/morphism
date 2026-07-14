'use client';

import { useQuery } from '@tanstack/react-query';
import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { decisionQueryKeys, decisionsClient } from '@/features/decisions/api/decisions';
import { workspaceClient, workspaceQueryKeys } from '@/features/workspace/api/workspace';

import {
  buildCanvasModel,
  canvasRouteState,
  type CanvasFilter,
  type CanvasGrouping,
} from '../model/build-canvas-model';
import { CanvasAccessibleList } from './canvas-accessible-list';
import { CanvasToolbar } from './canvas-toolbar';
import styles from './canvas.module.css';

const IntegrationCanvas = dynamic(
  () => import('./integration-canvas').then((module) => module.IntegrationCanvas),
  {
    ssr: false,
    loading: () => (
      <div className={styles.graphLoading} aria-busy="true">
        <Skeleton className="h-full w-full" />
        <span className="sr-only" role="status">Loading visual canvas</span>
      </div>
    ),
  },
);

export function CanvasRoute({ integrationId }: { integrationId: string }) {
  const searchParams = useSearchParams();
  const detail = useQuery({
    queryKey: workspaceQueryKeys.detail(integrationId),
    queryFn: ({ signal }) => workspaceClient.detail(integrationId, signal),
  });
  const decisions = useQuery({
    queryKey: decisionQueryKeys.forIntegration(integrationId),
    queryFn: ({ signal }) => decisionsClient.list(integrationId, signal),
  });
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<CanvasFilter>('all');
  const [grouping, setGrouping] = useState<CanvasGrouping>('comfortable');
  const [selectedDecisionId, setSelectedDecisionId] = useState<string | null>(
    searchParams.get('decision'),
  );
  const [fitRequest, setFitRequest] = useState(0);
  const [resetRequest, setResetRequest] = useState(0);

  useEffect(() => {
    setSelectedDecisionId(searchParams.get('decision'));
  }, [searchParams]);

  const model = useMemo(
    () =>
      detail.data && decisions.data
        ? buildCanvasModel(
            { integration: detail.data, decisions: decisions.data.decisions },
            { filter, grouping, query },
          )
        : null,
    [decisions.data, detail.data, filter, grouping, query],
  );
  const routeState = canvasRouteState({
    pending: detail.isPending || decisions.isPending,
    error: detail.isError || decisions.isError,
    hasModel: Boolean(model),
  });

  if (routeState === 'error') {
    const error = detail.error ?? decisions.error;
    return (
      <section className={styles.routeError} role="alert">
        <p className={styles.eyebrow}>Canvas unavailable</p>
        <h2>The Integration model could not be loaded.</h2>
        <p>
          {error instanceof Error ? error.message : 'The local API request failed.'} No Integration
          state was changed.
        </p>
        <Button
          onClick={() => void Promise.all([detail.refetch(), decisions.refetch()])}
          variant="outline"
        >
          Try again
        </Button>
      </section>
    );
  }

  if (routeState === 'loading' || !model) {
    return (
      <div className={styles.routeLoading} aria-busy="true">
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-[38rem] w-full" />
        <span className="sr-only" role="status">Loading Integration canvas</span>
      </div>
    );
  }

  return (
    <section className={styles.page}>
      <header className={styles.pageHeader}>
        <div>
          <p className={styles.eyebrow}>Optional inspection view</p>
          <h2>Source → Destination canvas</h2>
          <span>
            Inspect grouped contract paths. Decisions remain the only place that changes Integration
            behavior.
          </span>
        </div>
        <dl className={styles.counts}>
          <div><dt>Relationships</dt><dd>{model.counts.relationships}</dd></div>
          <div><dt>Open</dt><dd>{model.counts.open}</dd></div>
          <div><dt>Risks</dt><dd>{model.counts.risks}</dd></div>
        </dl>
      </header>
      <CanvasToolbar
        filter={filter}
        grouping={grouping}
        integrationId={integrationId}
        onFilterChange={setFilter}
        onFitView={() => setFitRequest((value) => value + 1)}
        onGroupingChange={setGrouping}
        onQueryChange={setQuery}
        onResetLayout={() => setResetRequest((value) => value + 1)}
        query={query}
        selectedDecisionId={selectedDecisionId}
      />
      <section className={styles.visualSection} aria-labelledby="visual-canvas-heading">
        <div className={styles.visualHeading}>
          <h3 id="visual-canvas-heading">Visual contract paths</h3>
          <p>
            Drag nodes to rearrange your view. Open decisions and failures use labeled markers;
            color is never the only signal.
          </p>
        </div>
        <IntegrationCanvas
          fitRequest={fitRequest}
          model={model}
          onSelectDecision={setSelectedDecisionId}
          resetRequest={resetRequest}
        />
      </section>
      <CanvasAccessibleList integrationId={integrationId} rows={model.rows} />
    </section>
  );
}
