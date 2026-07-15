import { AlertTriangle, CheckCircle2, Shield } from 'lucide-react';

import type { SourceContractArtifact } from '../api/contracts';
import styles from './contract-import.module.css';

export function ContractQualitySummary({ source }: { source: SourceContractArtifact }) {
  return (
    <section className={styles.quality} aria-label="Source contract quality">
      <header><CheckCircle2 aria-hidden="true" /><div><p>Profile complete</p><h2>{source.filename}</h2></div></header>
      <dl>
        <div><dt>Rows</dt><dd>{source.rowCount?.toLocaleString() ?? '—'}</dd></div>
        <div><dt>Fields</dt><dd>{source.fieldCount ?? '—'}</dd></div>
        <div><dt>Parse failures</dt><dd>{source.failureCount ?? '—'}</dd></div>
        <div><dt>Sensitive fields</dt><dd>{source.sensitiveFieldCount ?? '—'}</dd></div>
      </dl>
      <p><Shield aria-hidden="true" size={15} />{source.retentionMode === 'encrypted' ? 'Source retained using encrypted local storage.' : 'Raw source discarded after local profiling.'}</p>
      {(source.failureCount ?? 0) > 0 ? <p className={styles.qualityWarning}><AlertTriangle aria-hidden="true" size={15} /> Review parse failures before building.</p> : null}
    </section>
  );
}
