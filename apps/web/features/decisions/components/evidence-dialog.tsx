import type { IntegrationDecision } from '@morphism/domain';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

import { presentEvidenceValue } from '../model/presentation';
import styles from './decisions.module.css';

export function EvidenceDialog({
  decision,
  open,
  onOpenChange,
}: {
  decision: IntegrationDecision;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        aria-label={`Evidence for ${decision.question}`}
        className={styles.evidenceDialog}
      >
        <DialogHeader>
          <DialogTitle>Evidence for {decision.question}</DialogTitle>
          <DialogDescription>
            Relevant contract signals and recorded conclusions. Sensitive values are removed.
          </DialogDescription>
        </DialogHeader>
        <dl className={styles.evidenceList}>
          {decision.evidence.map((item, index) => (
            <div key={`${item.label}:${index}`}>
              <dt>{item.label}</dt>
              <dd>{presentEvidenceValue(item.label, item.value)}</dd>
            </div>
          ))}
        </dl>
        <details className={styles.technicalDetails}>
          <summary>Technical details</summary>
          <p>
            Decision identity: <code>{decision.id}</code>
          </p>
          <p>Provider payloads and hidden reasoning are not retained in this view.</p>
        </details>
      </DialogContent>
    </Dialog>
  );
}
