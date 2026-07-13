import type { DesignLabPreviewProps } from './fixture';
import { LabScenarioPreview } from './lab-scenario-preview';
import styles from './design-lab.module.css';

export function MorphismPrecisionCompiler({ fixture }: DesignLabPreviewProps) {
  return (
    <div className={styles.compilerBody}>
      <LabScenarioPreview direction="morphism-precision-compiler" fixture={fixture} />
    </div>
  );
}
