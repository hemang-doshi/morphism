import type { VersionWorkspaceData } from './version-workspace';
import styles from './versions.module.css';

export function ContractDiffView({ changes }: { changes: VersionWorkspaceData['review']['changes'] }) {
  return (
    <details className={styles.diff}>
      <summary>Technical contract diff <span>{changes.length}</span></summary>
      <table><thead><tr><th>Artifact</th><th>Path</th><th>Change</th><th>Compatibility</th></tr></thead><tbody>{changes.map((change) => <tr key={`${change.kind}:${change.path}`}><td>{change.kind.replaceAll('_', ' ')}</td><td><code>{change.path}</code></td><td>{change.change}</td><td>{change.breaking ? 'Breaking' : 'Compatible'}</td></tr>)}</tbody></table>
    </details>
  );
}
