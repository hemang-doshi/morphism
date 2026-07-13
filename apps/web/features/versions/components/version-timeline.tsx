import type { VersionWorkspaceData } from './version-workspace';
import { VersionCard } from './version-card';
import styles from './versions.module.css';

export function VersionTimeline({ versions }: { versions: VersionWorkspaceData['versions'] }) {
  return <section className={styles.timeline}><header><p>Version history</p><h2>{versions.length} versions</h2></header><div>{versions.map((version) => <VersionCard key={version.id} version={version} />)}</div></section>;
}
