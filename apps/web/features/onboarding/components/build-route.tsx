'use client';

import { ArrowRight, LockKeyhole, ShieldCheck } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

import { BackgroundTaskDisclosure } from '@/features/activity/components/background-task-disclosure';
import { startVisibleTaskPolling } from '@/features/providers/hooks/use-ai-analysis-task';

import { buildApi, type BuildPrivacyPreview, type BuildProvider } from '../api/build';
import { CreationShell } from './creation-shell';
import { BuildProgress, type BuildTask } from './build-progress';
import { VerifiedProviderGate } from './provider-gate';
import styles from './build.module.css';

const activeBuildStatuses = new Set<BuildTask['status']>([
  'queued',
  'preparing_context',
  'analyzing',
  'retrying',
]);

export function BuildRoute() {
  const router = useRouter();
  const integrationId = useSearchParams().get('integrationId');
  const [provider, setProvider] = useState<BuildProvider | null>(null);
  const [preview, setPreview] = useState<BuildPrivacyPreview | null>(null);
  const [task, setTask] = useState<BuildTask | null>(null);
  const [result, setResult] = useState<{ proposalCount: number; clarificationCount: number } | null>(null);
  const [busy, setBusy] = useState(true);
  const [cancelPending, setCancelPending] = useState(false);
  const [error, setError] = useState('');
  const [recoveryRevision, setRecoveryRevision] = useState(0);
  const stopPolling = useRef<(() => void) | null>(null);
  const needsProviderRecovery = error.startsWith('No usable verified provider');

  useEffect(() => {
    if (!integrationId) return;
    let active = true;
    setBusy(true);
    setError('');
    const preparePreview = async () => {
      const providers = await buildApi.providers();
      const selected = providers[0];
      if (!selected)
        throw new Error(
          'No usable verified provider is available. Add its key again in Settings.',
        );
      const nextPreview = await buildApi.preview(integrationId, selected.id);
      if (active) {
        setProvider(selected);
        setPreview(nextPreview);
      }
    };
    const finish = async (completed: BuildTask) => {
      const finalized = await buildApi.finalize(completed);
      if (active) setResult(finalized);
    };
    const watch = (taskId: string) => {
      stopPolling.current?.();
      stopPolling.current = startVisibleTaskPolling({
        load: () => buildApi.task(taskId),
        onUpdate: (next) => {
          if (!active) return;
          setTask(next);
          if (next.status === 'completed') {
            void finish(next).catch((reason) => {
              if (active)
                setError(
                  reason instanceof Error
                    ? reason.message
                    : 'The completed result could not be loaded.',
                );
            });
          } else if (!activeBuildStatuses.has(next.status)) {
            void preparePreview().catch((reason) => {
              if (active)
                setError(
                  reason instanceof Error ? reason.message : 'Build preview unavailable.',
                );
            });
          }
        },
        onError: (reason) => {
          if (active)
            setError(reason instanceof Error ? reason.message : 'Build status unavailable.');
        },
      });
    };
    void (async () => {
      try {
        const current = await buildApi.current(integrationId);
        if (!active) return;
        if (!current) {
          await preparePreview();
          return;
        }
        setTask(current);
        if (current.status === 'completed') await finish(current);
        else if (activeBuildStatuses.has(current.status)) watch(current.id);
        else await preparePreview();
      } catch (reason) {
        if (active)
          setError(
            reason instanceof Error ? reason.message : 'Build recovery is unavailable.',
          );
      } finally {
        if (active) setBusy(false);
      }
    })();
    return () => { active = false; stopPolling.current?.(); };
  }, [integrationId, recoveryRevision]);

  async function finalize(completed: BuildTask) {
    if (!integrationId) return;
    setBusy(true);
    try {
      const finalized = await buildApi.finalize(completed);
      setResult(finalized);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The completed result could not be saved.');
    } finally {
      setBusy(false);
    }
  }

  async function start() {
    if (!integrationId || !provider || !preview) return;
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const created = await buildApi.start(integrationId, provider.id, preview.contextFingerprint);
      const queued: BuildTask = {
        id: created.taskId,
        status: 'queued',
        stage: 'queued',
        attemptCount: 0,
        retryAt: null,
        failure: null,
        result: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        completedAt: null,
      };
      setTask(queued);
      stopPolling.current?.();
      stopPolling.current = startVisibleTaskPolling({
        load: () => buildApi.task(created.taskId),
        onUpdate: (next) => {
          setTask(next);
          if (next.status === 'completed') void finalize(next);
        },
        onError: (reason) => setError(reason instanceof Error ? reason.message : 'Build status unavailable.'),
      });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The build could not be started.');
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    if (!task || cancelPending) return;
    setCancelPending(true);
    setError('');
    try {
      const cancelled = await buildApi.cancel(task.id);
      stopPolling.current?.();
      setTask((current) =>
        current ? { ...current, status: cancelled.status, stage: cancelled.stage } : current,
      );
      const providers = await buildApi.providers();
      const selected = providers[0];
      if (selected && integrationId) {
        setProvider(selected);
        setPreview(await buildApi.preview(integrationId, selected.id));
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Cancellation could not be confirmed.');
    } finally {
      setCancelPending(false);
    }
  }

  if (!integrationId) return <section className={styles.routeError} role="alert"><h1>No recoverable Integration was selected.</h1><a href="/integrations/new">Start an Integration</a></section>;
  return (
    <VerifiedProviderGate>
      <CreationShell active="Build">
        <section className={styles.buildPage}>
          <header><p>Compiler build</p><h1>Build the first draft</h1><span>Morphism resolves routine structure, then creates decisions only where assumptions can change behavior.</span></header>
          {busy && !task ? <p className={styles.loading} role="status">Preparing the exact Privacy Preview…</p> : null}
          {error ? (
            <section className={styles.failure} role="alert">
              <p>{error}</p>
              {needsProviderRecovery ? <a href="/settings">Open provider settings</a> : null}
              {!needsProviderRecovery && !task ? (
                <button type="button" onClick={() => setRecoveryRevision((value) => value + 1)}>
                  Retry build recovery
                </button>
              ) : null}
            </section>
          ) : null}
          {!task && preview && provider ? (
            <section className={styles.preview} aria-labelledby="build-confirmation-title">
              <header><ShieldCheck aria-hidden="true" /><div><p>Explicit provider call confirmation</p><h2 id="build-confirmation-title">Review the exact outbound boundary</h2></div></header>
              <dl>
                <div><dt>Environment</dt><dd>Configured AI provider</dd></div>
                <div><dt>Method</dt><dd><code>POST</code></dd></div>
                <div><dt>Endpoint</dt><dd>{preview.endpointHost}</dd></div>
                <div><dt>Credential</dt><dd>{provider.provider} · {provider.secretStatus}</dd></div>
                <div><dt>Payload</dt><dd>{preview.fields.length} minimized source fields · {preview.targetFields.length} destination fields · no raw values</dd></div>
                <div><dt>Side effect</dt><dd>Provider usage may be billed; suggested mappings are saved to this draft.</dd></div>
              </dl>
              <div className={styles.previewFacts}><span><LockKeyhole aria-hidden="true" size={14} />Fingerprint <code>{preview.contextFingerprint.slice(0, 22)}…</code></span><span>~{preview.estimatedInputTokens.toLocaleString()} input tokens</span><span>{preview.estimatedCost === undefined ? 'Pricing not configured' : `$${preview.estimatedCost.toFixed(6)} estimated`}</span></div>
              <p>{preview.retentionWarning}</p>
              <button type="button" disabled={busy} onClick={() => void start()}>Approve preview and build <ArrowRight aria-hidden="true" size={15} /></button>
            </section>
          ) : null}
          {task ? <><BuildProgress task={task} onCancel={() => void cancel()} cancelPending={cancelPending} /><BackgroundTaskDisclosure task={task} /></> : null}
          {task && !activeBuildStatuses.has(task.status) && task.status !== 'completed' && preview && provider ? (
            <button
              className={styles.retry}
              type="button"
              onClick={() => {
                setTask(null);
                setError('');
              }}
            >
              Review current Privacy Preview and retry
            </button>
          ) : null}
          {result ? <section className={styles.complete} role="status"><p>Draft persisted</p><h2>Your Integration is ready for focused review.</h2><span>{result.proposalCount} proposed mappings · {result.clarificationCount} clarification decisions. Automatic safe tests will run from the workspace.</span><button type="button" onClick={() => router.push(`/integrations/${encodeURIComponent(integrationId)}/decisions`)}>Review consequential decisions <ArrowRight aria-hidden="true" size={15} /></button></section> : null}
        </section>
      </CreationShell>
    </VerifiedProviderGate>
  );
}
