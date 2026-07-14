'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, RotateCcw, Square, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';

import { executionDetailApi } from '../api/activity';
import type { BrowserExecution } from '../model/activity';
import styles from './execution-detail.module.css';

export type ExecutionDetailClient = typeof executionDetailApi;

const terminal = new Set<BrowserExecution['status']>(['completed', 'failed', 'cancelled']);
const artifactLabels: Record<keyof BrowserExecution['artifacts'], string> = {
  output: 'Download output',
  report: 'Download JSON report',
  html: 'Open HTML report',
  lineage: 'Download lineage',
  rejected: 'Download rejected rows',
};

function executionError(value: unknown): string | null {
  if (!value || typeof value !== 'object') return null;
  const message = (value as { message?: unknown }).message;
  return typeof message === 'string' ? message : null;
}

export function ExecutionDetailView({
  executionId,
  client = executionDetailApi,
}: {
  executionId: string;
  client?: ExecutionDetailClient;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [notice, setNotice] = useState('');
  const queryKey = ['execution', executionId] as const;
  const execution = useQuery({
    queryKey,
    queryFn: ({ signal }) => client.get(executionId, signal),
    retry: 1,
    refetchInterval: (query) => {
      const item = query.state.data;
      return item && terminal.has(item.status) ? false : 1_000;
    },
    refetchIntervalInBackground: false,
  });
  const cancel = useMutation({
    mutationFn: () => client.cancel(executionId),
    onSuccess: async () => {
      setNotice('Cancellation requested. The local worker will stop at the next safe boundary.');
      await queryClient.invalidateQueries({ queryKey });
    },
  });
  const rerun = useMutation({
    mutationFn: (item: BrowserExecution) =>
      client.rerunFailed(executionId, {
        contractVersionId: item.contractVersionId,
        format: item.outputFormat,
        lineage: true,
      }),
    onSuccess: (next) => router.replace(`/activity/executions/${encodeURIComponent(next.id)}`),
  });
  const remove = useMutation({
    mutationFn: () => client.remove(executionId),
    onSuccess: () => router.replace('/activity'),
  });

  if (execution.isPending) {
    return (
      <section className={styles.page} aria-busy="true">
        <span className="sr-only" role="status">Loading run evidence</span>
        <Skeleton className="h-8 w-80 max-w-full" />
        <Skeleton className="h-40 w-full" />
      </section>
    );
  }
  if (execution.error || !execution.data) {
    return (
      <section className={styles.page}>
        <section className={styles.error} role="alert">
          <h1>Run evidence unavailable</h1>
          <p>{execution.error?.message ?? 'This run could not be found.'}</p>
          <Button variant="outline" onClick={() => void execution.refetch()}>Try again</Button>
        </section>
      </section>
    );
  }

  const item = execution.data;
  const totalRows = item.acceptedRows + item.rejectedRows;
  const availableArtifacts = Object.entries(item.artifacts).filter((entry) => entry[1]) as Array<
    [keyof BrowserExecution['artifacts'], true]
  >;
  const mutationError = cancel.error ?? rerun.error ?? remove.error;

  return (
    <section className={styles.page}>
      <header className={styles.header}>
        <div>
          <p><Link href="/activity">Activity</Link> / Local run</p>
          <h1>{item.inputFilename}</h1>
          <span>
            {item.production ? 'Approved production contract' : 'Non-production draft'} · Contract{' '}
            <code>{item.contractVersionId}</code>
          </span>
        </div>
        <div className={styles.status}>
          <Badge
            variant={
              item.status === 'completed'
                ? 'success'
                : item.status === 'failed'
                  ? 'destructive'
                  : item.status === 'cancelled'
                    ? 'warning'
                    : 'secondary'
            }
          >
            {item.status}
          </Badge>
          <strong>{item.progress}%</strong>
        </div>
      </header>

      {notice ? <p className={styles.notice} role="status">{notice}</p> : null}
      {mutationError ? <p className={styles.error} role="alert">{mutationError.message}</p> : null}
      {executionError(item.error) ? (
        <p className={styles.error} role="alert">{executionError(item.error)}</p>
      ) : null}

      <section className={styles.metrics} aria-label="Run outcome">
        <article><span>Input rows</span><strong>{totalRows}</strong></article>
        <article><span>Accepted</span><strong>{item.acceptedRows}</strong></article>
        <article><span>Rejected</span><strong>{item.rejectedRows}</strong></article>
        <article><span>Format</span><strong>{item.outputFormat.toUpperCase()}</strong></article>
      </section>

      <div className={styles.grid}>
        <section className={styles.card}>
          <h2>Integrity &amp; artifacts</h2>
          <dl>
            <div><dt>Input checksum</dt><dd><code>{item.inputChecksum ?? 'Pending'}</code></dd></div>
            <div><dt>Output checksum</dt><dd><code>{item.outputChecksum ?? 'Pending'}</code></dd></div>
            <div><dt>Trace</dt><dd><code>{item.traceId}</code></dd></div>
            <div><dt>Expires</dt><dd>{item.expiresAt ? new Date(item.expiresAt).toLocaleString() : 'Workspace policy'}</dd></div>
          </dl>
          <div className={styles.artifacts}>
            {availableArtifacts.map(([kind]) => (
              <Button key={kind} variant="outline" asChild>
                <a
                  href={client.artifactUrl(item.id, kind)}
                  {...(kind === 'html' ? { target: '_blank', rel: 'noreferrer' } : {})}
                >
                  <Download aria-hidden="true" /> {artifactLabels[kind]}
                </a>
              </Button>
            ))}
            {availableArtifacts.length === 0 ? <p>No retained artifacts are available.</p> : null}
          </div>
          {!terminal.has(item.status) ? (
            <Button variant="outline" disabled={cancel.isPending} onClick={() => cancel.mutate()}>
              <Square aria-hidden="true" /> Cancel execution
            </Button>
          ) : null}
        </section>

        <aside className={styles.card}>
          <h2>Failed-row recovery</h2>
          <p>Only retained rejected rows are queued against the explicitly shown contract version.</p>
          <label htmlFor="rerun-contract">Contract version</label>
          <Input id="rerun-contract" value={item.contractVersionId} readOnly />
          <Button
            disabled={!item.artifacts.rejected || rerun.isPending}
            onClick={() => rerun.mutate(item)}
          >
            <RotateCcw aria-hidden="true" /> Rerun failed rows
          </Button>
        </aside>
      </div>

      <section className={styles.dangerZone}>
        <div>
          <h2>Delete run evidence</h2>
          <p>Removes this run and its retained artifacts. The deletion audit event remains.</p>
        </div>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="destructive"><Trash2 aria-hidden="true" /> Delete run evidence</Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete this run evidence?</AlertDialogTitle>
              <AlertDialogDescription>
                This permanently removes retained output, reports, lineage, and rejected rows for
                this run. The deletion audit event is preserved.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                className="bg-destructive text-white hover:bg-destructive"
                onClick={() => remove.mutate()}
              >
                Delete permanently
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </section>
    </section>
  );
}
