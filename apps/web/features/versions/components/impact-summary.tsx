import { AlertTriangle, GitCommit, ShieldCheck } from 'lucide-react';

import type { VersionWorkspaceData } from './version-workspace';
import styles from './versions.module.css';

export function ImpactSummary({ review }: { review: VersionWorkspaceData['review'] }) {
  const breaking = review.changes.filter((change) => change.breaking).length;
  const title = `${review.recommendation.change[0]!.toUpperCase()}${review.recommendation.change.slice(1)} update recommended`;
  return (
    <section className={styles.impact} data-change={review.recommendation.change}>
      <header>{breaking ? <AlertTriangle aria-hidden="true" /> : <ShieldCheck aria-hidden="true" />}<div><p>Business impact</p><h2>{title}</h2><span>Recommended v{review.recommendation.version}</span></div></header>
      <dl>
        <div><dt>Breaking</dt><dd>{breaking} breaking {breaking === 1 ? 'change' : 'changes'}</dd></div>
        <div><dt>Safe additions</dt><dd>{review.changes.length - breaking}</dd></div>
        <div><dt>Draft checksum</dt><dd><code>{review.draftChecksum.slice(0, 22)}…</code></dd></div>
      </dl>
      <ul>{review.changes.map((change) => <li key={`${change.kind}:${change.path}`}><GitCommit aria-hidden="true" size={14} /><span><strong>{change.summary}</strong><small>{change.kind.replaceAll('_', ' ')} · {change.change}{change.breaking ? ' · breaking' : ''}</small></span></li>)}</ul>
    </section>
  );
}
