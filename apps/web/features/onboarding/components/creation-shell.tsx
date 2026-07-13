import type { ReactNode } from 'react';
import { ArrowLeft, Check } from 'lucide-react';

import styles from './creation.module.css';

const stages = ['Describe', 'Confirm', 'Source', 'Destination', 'Context', 'Build'] as const;

export function CreationShell({
  active,
  children,
}: {
  active: (typeof stages)[number];
  children: ReactNode;
}) {
  const activeIndex = stages.indexOf(active);
  return (
    <main className={styles.page}>
      <header className={styles.topbar}>
        <a href="/integrations" aria-label="Back to integrations"><ArrowLeft aria-hidden="true" size={16} /> Integrations</a>
        <div className={styles.wordmark}><span>M</span> Morphism</div>
        <span>Draft saved locally</span>
      </header>
      <nav className={styles.steps} aria-label="Integration creation progress">
        {stages.map((stage, index) => (
          <span key={stage} aria-current={stage === active ? 'step' : undefined}>
            <i>{index < activeIndex ? <Check aria-hidden="true" size={11} /> : index + 1}</i>
            {stage}
          </span>
        ))}
      </nav>
      <div className={styles.content}>{children}</div>
    </main>
  );
}
