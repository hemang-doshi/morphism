import { CheckCircle2, FileEdit } from 'lucide-react';

import type { VersionWorkspaceData } from './version-workspace';
import styles from './versions.module.css';

export function VersionCard({
  checksum,
  version,
}: {
  checksum: string | null;
  version: VersionWorkspaceData['versions'][number];
}) {
  const approved = version.status === 'published' || version.status === 'superseded';
  const checksumLabel = checksum ? `${checksum.slice(0, 18)}…` : 'Checksum unavailable';
  return (
    <article className={styles.versionCard} data-status={version.status}>
      <span>{approved ? <CheckCircle2 aria-hidden="true" /> : <FileEdit aria-hidden="true" />}</span>
      <div><strong>{version.semanticVersion ? `v${version.semanticVersion}` : 'Active draft'}</strong><p>{approved ? 'Immutable approved version' : 'Mutable until approval'} · {checksumLabel}</p></div>
      <time dateTime={version.publishedAt ?? version.createdAt}>{new Date(version.publishedAt ?? version.createdAt).toLocaleDateString()}</time>
    </article>
  );
}
