import { AlertTriangle, Check, Circle, Minus } from 'lucide-react';
import type { IntegrationDecision } from '@morphism/domain';

import { Badge } from '@/components/ui/badge';

import { categoryLabel } from '../model/presentation';
import styles from './decisions.module.css';

export function DecisionQueueItem({
  decision,
  active,
  onSelect,
}: {
  decision: IntegrationDecision;
  active: boolean;
  onSelect: () => void;
}) {
  const StatusIcon = decision.status === 'resolved' ? Check : decision.status === 'skipped' ? Minus : Circle;
  const severity = decision.severity === 'blocking' ? 'Blocking' : 'Warning';
  const status = decision.status === 'open' ? 'Open' : decision.status === 'resolved' ? 'Resolved' : 'Skipped';
  return (
    <li>
      <button
        aria-label={`${decision.title}. ${severity}. ${status}. ${categoryLabel[decision.category]}.`}
        aria-pressed={active}
        className={styles.queueItem}
        data-active={active || undefined}
        data-status={decision.status}
        onClick={onSelect}
        type="button"
      >
        <span className={styles.queueItemTopline}>
          <Badge variant={decision.severity === 'blocking' ? 'destructive' : 'warning'}>
            {decision.severity === 'blocking' ? (
              <AlertTriangle aria-hidden="true" />
            ) : null}
            {severity}
          </Badge>
          <span className={styles.queueStatus}>
            <StatusIcon aria-hidden="true" />
            {status}
          </span>
        </span>
        <strong>{decision.title}</strong>
        <span>{categoryLabel[decision.category]}</span>
      </button>
    </li>
  );
}
