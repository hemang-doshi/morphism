import type { IntegrationDecision } from '@morphism/domain';

import { DecisionQueueItem } from './decision-queue-item';
import styles from './decisions.module.css';

export function DecisionQueue({
  decisions,
  activeId,
  onSelect,
}: {
  decisions: IntegrationDecision[];
  activeId: string;
  onSelect: (decisionId: string) => void;
}) {
  if (decisions.length === 0) {
    return (
      <div className={styles.emptyQueue}>
        <strong>No decisions match this view.</strong>
        <p>Clear the search or choose another filter.</p>
      </div>
    );
  }

  return (
    <ol aria-label="Integration decisions" className={styles.queueList}>
      {decisions.map((decision) => (
        <DecisionQueueItem
          active={decision.id === activeId}
          decision={decision}
          key={decision.id}
          onSelect={() => onSelect(decision.id)}
        />
      ))}
    </ol>
  );
}
