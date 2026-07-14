'use client';

import { useQuery } from '@tanstack/react-query';

import { Button } from '@/components/ui/button';
import { ApiError } from '@/features/shared/api/client';

import { exportApi, exportQueryKeys } from '../api/export';
import styles from './export.module.css';
import { ExportWorkspace } from './export-workspace';

export function ExportRoute({ integrationId }: { integrationId: string }) {
  const manifest = useQuery({
    queryKey: exportQueryKeys.manifest(integrationId),
    queryFn: ({ signal }) => exportApi.manifest(integrationId, signal),
  });
  const capabilities = useQuery({
    queryKey: exportQueryKeys.capabilities(integrationId),
    queryFn: ({ signal }) => exportApi.capabilities(integrationId, signal),
  });

  const manifestNotReady =
    manifest.error instanceof ApiError && manifest.error.status === 409;
  const blockingError =
    capabilities.error ?? (manifest.error && !manifestNotReady ? manifest.error : null);

  return (
    <section className={styles.page}>
      <header className={styles.pageHeader}>
        <div>
          <p>Approved delivery</p>
          <h1>Export</h1>
          <span>
            Inspect the immutable manifest, then download a production-ready TypeScript package.
          </span>
        </div>
        <small>Git-first · local ownership</small>
      </header>

      {manifest.isPending || capabilities.isPending ? (
        <div className={styles.loading} aria-busy="true">
          <span className={styles.loadingMark} aria-hidden="true" />
          <p role="status">Loading approved package manifest…</p>
        </div>
      ) : null}

      {blockingError ? (
        <section className={styles.routeError} role="alert">
          <div>
            <h2>Export unavailable</h2>
            <p>
              {blockingError instanceof Error
                ? blockingError.message
                : 'The export workspace could not be loaded.'}
            </p>
          </div>
          <Button
            onClick={() => {
              void Promise.all([manifest.refetch(), capabilities.refetch()]);
            }}
            type="button"
            variant="outline"
          >
            Try again
          </Button>
        </section>
      ) : null}

      {capabilities.data && (manifest.data || manifestNotReady) ? (
        <ExportWorkspace
          capabilities={capabilities.data}
          manifest={manifest.data ?? null}
          {...(manifestNotReady
            ? {
                notReadyReason:
                  manifest.error instanceof Error
                    ? manifest.error.message
                    : 'Approve an immutable version before exporting this Integration.',
              }
            : {})}
          onDownload={() => exportApi.download(integrationId)}
        />
      ) : null}
    </section>
  );
}
