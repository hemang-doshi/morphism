import { Check, FileJson2, Sparkles } from 'lucide-react';

import styles from './build.module.css';

export function CompilerVisualization({ complete = false }: { complete?: boolean }) {
  return (
    <div className={styles.compiler} data-complete={String(complete)} aria-label="Source contract through Morphism compiler to verified destination">
      <div><FileJson2 aria-hidden="true" /><span>Source</span><code>profiled contract</code></div>
      <i aria-hidden="true" />
      <strong><Sparkles aria-hidden="true" />M</strong>
      <i aria-hidden="true" />
      <div><Check aria-hidden="true" /><span>Destination</span><code>{complete ? 'draft ready' : 'contract known'}</code></div>
    </div>
  );
}
