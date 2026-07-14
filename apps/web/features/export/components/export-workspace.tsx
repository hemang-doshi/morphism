'use client';

import type { ExportManifest, IntegrationCapabilities } from '@morphism/domain';
import {
  CheckCircle2,
  Download,
  FileCode2,
  GitBranch,
  LoaderCircle,
  PackageCheck,
  ShieldCheck,
  TriangleAlert,
} from 'lucide-react';
import { useState } from 'react';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

import type { DownloadedPackage } from '../api/export';
import styles from './export.module.css';

type DownloadState =
  | { status: 'idle' }
  | { status: 'preparing' }
  | { status: 'error'; message: string }
  | { status: 'complete'; filename: string };

function savePackage({ blob, filename }: DownloadedPackage) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.hidden = true;
  document.body.append(anchor);
  try {
    anchor.click();
  } finally {
    anchor.remove();
    URL.revokeObjectURL(url);
  }
}

export function ExportWorkspace({
  manifest,
  capabilities,
  notReadyReason,
  onDownload,
}: {
  manifest: ExportManifest | null;
  capabilities: IntegrationCapabilities;
  notReadyReason?: string;
  onDownload: () => Promise<DownloadedPackage>;
}) {
  const [download, setDownload] = useState<DownloadState>({ status: 'idle' });

  async function downloadPackage() {
    setDownload({ status: 'preparing' });
    try {
      const result = await onDownload();
      savePackage(result);
      setDownload({ status: 'complete', filename: result.filename });
    } catch (reason) {
      setDownload({
        status: 'error',
        message:
          reason instanceof Error
            ? reason.message
            : 'The approved package could not be downloaded.',
      });
    }
  }

  const githubAvailable = capabilities.githubPullRequest as boolean;

  return (
    <div className={styles.workspace}>
      {!manifest ? (
        <Card className={styles.stateCard}>
          <CardHeader>
            <div className={styles.stateIcon} data-tone="warning">
              <TriangleAlert aria-hidden="true" />
            </div>
            <div>
              <CardTitle>Package not ready</CardTitle>
              <CardDescription>
                {notReadyReason ??
                  'Approve an immutable version before exporting this Integration.'}
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <p>
              Your draft remains available in Versions. Export becomes active only after the
              existing approval, clarification, and safe-test gates pass.
            </p>
          </CardContent>
        </Card>
      ) : manifest.files.length === 0 ? (
        <Card className={styles.stateCard}>
          <CardHeader>
            <div className={styles.stateIcon} data-tone="warning">
              <FileCode2 aria-hidden="true" />
            </div>
            <div>
              <CardTitle>Package manifest is empty</CardTitle>
              <CardDescription>
                No generated files were returned for this approved contract version.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <p>Refresh the manifest or review the approved version before trying again.</p>
          </CardContent>
        </Card>
      ) : (
        <>
          <Card className={styles.packageCard}>
            <CardHeader className={styles.packageHeader}>
              <div className={styles.packageMark}>
                <PackageCheck aria-hidden="true" />
              </div>
              <div>
                <p className={styles.eyebrow}>Approved artifact</p>
                <CardTitle>TypeScript package</CardTitle>
                <CardDescription>
                  Compiled from the immutable Integration version and ready for your repository.
                </CardDescription>
              </div>
              <dl className={styles.packageFacts}>
                <div>
                  <dt>Language</dt>
                  <dd>TypeScript</dd>
                </div>
                <div>
                  <dt>Version</dt>
                  <dd>Version {manifest.contractVersion}</dd>
                </div>
                <div>
                  <dt>Files</dt>
                  <dd>{manifest.files.length}</dd>
                </div>
              </dl>
            </CardHeader>
            <CardContent className={styles.packageContent}>
              <div className={styles.integrityLine}>
                <ShieldCheck aria-hidden="true" />
                <div>
                  <span>Contract checksum</span>
                  <code>{manifest.contractChecksum}</code>
                </div>
              </div>

              {download.status === 'error' ? (
                <Alert variant="destructive">
                  <TriangleAlert aria-hidden="true" />
                  <AlertTitle>Package download failed</AlertTitle>
                  <AlertDescription>{download.message}</AlertDescription>
                </Alert>
              ) : null}

              <div className={styles.downloadRow} aria-busy={download.status === 'preparing'}>
                <div>
                  <strong>Download the approved package</strong>
                  <span>
                    A ZIP is compiled on demand. Morphism does not reveal server filesystem paths.
                  </span>
                </div>
                <Button
                  disabled={download.status === 'preparing'}
                  onClick={() => void downloadPackage()}
                  type="button"
                >
                  {download.status === 'preparing' ? (
                    <>
                      <LoaderCircle aria-hidden="true" className={styles.spin} />
                      Preparing package…
                    </>
                  ) : (
                    <>
                      <Download aria-hidden="true" />
                      {download.status === 'error'
                        ? 'Try download again'
                        : 'Download TypeScript package'}
                    </>
                  )}
                </Button>
              </div>

              {download.status === 'preparing' ? (
                <p className={styles.downloadStatus} role="status">
                  Compiling the approved package and verifying its archive…
                </p>
              ) : null}
              {download.status === 'complete' ? (
                <p className={styles.downloadSuccess} role="status">
                  <CheckCircle2 aria-hidden="true" />
                  {download.filename} is ready in your downloads.
                </p>
              ) : null}
            </CardContent>
          </Card>

          <section aria-labelledby="package-manifest-heading" className={styles.manifestSection}>
            <header>
              <div>
                <p className={styles.eyebrow}>Reproducible output</p>
                <h2 id="package-manifest-heading">Package manifest</h2>
              </div>
              <span>{manifest.files.length} normalized paths</span>
            </header>
            <div
              aria-label="Package manifest files"
              className={styles.tableScroller}
              role="region"
              tabIndex={0}
            >
              <table>
                <thead>
                  <tr>
                    <th scope="col">File</th>
                    <th scope="col">Checksum</th>
                  </tr>
                </thead>
                <tbody>
                  {manifest.files.map((file) => (
                    <tr key={file.path}>
                      <th scope="row">
                        <FileCode2 aria-hidden="true" />
                        <code>{file.path}</code>
                      </th>
                      <td>
                        <code>{file.checksum}</code>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {!githubAvailable ? (
        <section className={styles.githubUnavailable} aria-labelledby="github-delivery-heading">
          <GitBranch aria-hidden="true" />
          <div>
            <h2 id="github-delivery-heading">GitHub delivery is not connected</h2>
            <p>
              Package download is the active delivery path. Pull request controls appear only when
              this workspace has a verified GitHub capability.
            </p>
          </div>
        </section>
      ) : null}
    </div>
  );
}
