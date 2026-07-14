'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ExternalCallPreview } from '@morphism/domain';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { workspaceQueryKeys } from '@/features/workspace/api/workspace';

import { testingApi } from '../api/testing';
import { LiveCallGuardDialog } from './live-call-guard-dialog';
import { LiveVerificationPanel } from './live-verification-panel';
import { TestReadinessSummary } from './test-readiness-summary';
import styles from './testing.module.css';

export function TestsRoute({ integrationId }: { integrationId: string }) {
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const [livePreview, setLivePreview] = useState<ExternalCallPreview | null>(null);
  const [livePending, setLivePending] = useState(false);
  const [liveError, setLiveError] = useState('');
  const [liveNotice, setLiveNotice] = useState('');
  const requestedFixture = searchParams.get('capabilityFixture');
  const fixtureEnvironment =
    process.env.NEXT_PUBLIC_MORPHISM_TEST_CAPABILITY_FIXTURE === '1' &&
    (requestedFixture === 'staging' || requestedFixture === 'production')
      ? requestedFixture
      : null;
  const tests = useQuery({
    queryKey: workspaceQueryKeys.tests(integrationId),
    queryFn: ({ signal }) => testingApi.currentSafeTests(integrationId, signal),
    retry: 1,
  });
  const runTests = useMutation({
    mutationFn: () => testingApi.runSafeTests(integrationId),
    retry: false,
    onSuccess: (result) => {
      queryClient.setQueryData(workspaceQueryKeys.tests(integrationId), result);
    },
  });
  const integrationName = useQuery({
    queryKey: ['integration-name', integrationId],
    queryFn: ({ signal }) => testingApi.integrationName(integrationId, signal),
    enabled: fixtureEnvironment !== null,
    retry: 1,
  });

  async function prepareLiveVerification(environment: 'staging' | 'production') {
    setLivePending(true);
    setLiveError('');
    setLiveNotice('');
    try {
      setLivePreview(await testingApi.previewLiveVerification(integrationId, environment));
    } catch (caught) {
      setLiveError(caught instanceof Error ? caught.message : 'Live verification preview unavailable.');
    } finally {
      setLivePending(false);
    }
  }

  async function confirmLiveVerification(confirmationToken: string) {
    setLivePending(true);
    setLiveError('');
    try {
      const run = await testingApi.confirmLiveVerification(integrationId, confirmationToken);
      setLivePreview(null);
      setLiveNotice(
        run.status === 'passed'
          ? `${run.environment} verification passed for the displayed request.`
          : `${run.environment} verification completed with status ${run.status}.`,
      );
    } catch (caught) {
      setLiveError(caught instanceof Error ? caught.message : 'Live verification could not run.');
    } finally {
      setLivePending(false);
    }
  }

  const fixtureCapability = fixtureEnvironment
    ? {
        connectionLabel: 'Test-only business API capability',
        environments: [fixtureEnvironment] as Array<'staging' | 'production'>,
      }
    : null;
  const currentTests = tests.data;
  return (
    <section className={styles.page}>
      <header><div><p>Deterministic verification</p><h1>Tests</h1><span>Safe local tests run automatically after consequential draft changes. Any manual rerun starts only when you request it.</span></div>{currentTests ? <small>Current draft · {currentTests.tests.length} checks</small> : null}</header>
      {tests.isPending ? <div className={styles.loading} aria-busy="true"><p role="status">Loading current safe test results…</p></div> : null}
      {tests.error ? <section className={styles.error} role="alert"><h2>Test results unavailable</h2><p>{tests.error.message}</p><button onClick={() => void tests.refetch()}>Try again</button></section> : null}
      {!tests.isPending && !tests.error && !currentTests ? (
        <section className={styles.empty}>
          <div><h2>No current test run</h2><p>The active draft checksum has no persisted safe-test evidence yet.</p></div>
          <button className={styles.primaryAction} disabled={runTests.isPending} onClick={() => runTests.mutate()}>{runTests.isPending ? 'Running safe tests…' : 'Run safe tests'}</button>
        </section>
      ) : null}
      {currentTests ? (
        <>
          <TestReadinessSummary tests={currentTests.tests} stale={false} />
          <div className={styles.testActions}>
            <button className={styles.primaryAction} disabled={runTests.isPending} onClick={() => runTests.mutate()}>{runTests.isPending ? 'Running safe tests…' : 'Run safe tests again'}</button>
          </div>
        </>
      ) : null}
      {runTests.error ? <section className={styles.error} role="alert"><h2>Safe tests could not run</h2><p>{runTests.error.message}</p><button disabled={runTests.isPending} onClick={() => runTests.mutate()}>Try running again</button></section> : null}
      {liveError ? <section className={styles.error} role="alert"><h2>Live verification unavailable</h2><p>{liveError}</p></section> : null}
      {liveNotice ? <p className={styles.liveNotice} role="status">{liveNotice}</p> : null}
      <LiveVerificationPanel
        capability={fixtureCapability}
        {...(fixtureCapability
          ? { onPrepare: (environment: 'staging' | 'production') => void prepareLiveVerification(environment) }
          : {})}
      />
      {livePreview ? (
        <LiveCallGuardDialog
          integrationName={integrationName.data ?? 'Integration'}
          preview={livePreview}
          pending={livePending}
          onCancel={() => setLivePreview(null)}
          onConfirm={(confirmationToken) => void confirmLiveVerification(confirmationToken)}
        />
      ) : null}
    </section>
  );
}
