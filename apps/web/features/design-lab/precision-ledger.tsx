import type { DesignLabPreviewProps } from './fixture';
import { LabScenarioPreview } from './lab-scenario-preview';
import styles from './design-lab.module.css';

export function PrecisionLedger({ fixture }: DesignLabPreviewProps) {
  return (
    <div className={styles.ledgerBody}>
      <LabScenarioPreview direction="precision-ledger" fixture={fixture} />
    </div>
  );
}
