'use client';

import { useQuery } from '@tanstack/react-query';

import { testingApi } from '../api/testing';
import { LiveVerificationPanel } from './live-verification-panel';
import { TestReadinessSummary } from './test-readiness-summary';
import styles from './testing.module.css';

export function TestsRoute({ integrationId }: { integrationId: string }) {
  const tests = useQuery({
    queryKey: ['integration-tests', integrationId],
    queryFn: ({ signal }) => testingApi.runSafeTests(integrationId, signal),
    retry: 1,
  });
  return (
    <main className={styles.page}>
      <header><div><p>Deterministic verification</p><h1>Tests</h1><span>Safe local tests run automatically against the active draft checksum. No live request starts here.</span></div>{tests.data ? <small>Current draft · {tests.data.length} checks</small> : null}</header>
      {tests.isPending ? <div className={styles.loading} aria-busy="true"><p role="status">Running safe local tests…</p></div> : null}
      {tests.error ? <section className={styles.error} role="alert"><h2>Tests could not run.</h2><p>{tests.error.message}</p><button onClick={() => void tests.refetch()}>Try again</button></section> : null}
      {tests.data ? <TestReadinessSummary tests={tests.data} stale={false} /> : null}
      <LiveVerificationPanel capability={null} />
    </main>
  );
}
