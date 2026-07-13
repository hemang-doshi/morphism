import type { DesignLabPreviewProps } from './fixture';
import { LabScenarioPreview } from './lab-scenario-preview';
import styles from './design-lab.module.css';

export function CompilerAtlas({ fixture }: DesignLabPreviewProps) {
  return (
    <div className={styles.atlasBody}>
      <span className={styles.atlasPath} aria-hidden="true" />
      <LabScenarioPreview direction="compiler-atlas" fixture={fixture} />
    </div>
  );
}
