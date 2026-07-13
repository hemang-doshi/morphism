import { ArrowUpRight, CircleAlert, CircleCheck, GitBranch } from 'lucide-react';

import styles from '../marketing.module.css';

export function ProductPreview() {
  return (
    <section className={styles.previewSection} aria-labelledby="preview-title">
      <div className={styles.sectionHeading}>
        <p className={styles.eyebrow}>Exception-first by default</p>
        <h2 id="preview-title">A decision workspace, not another field-mapping spreadsheet.</h2>
      </div>
      <div className={styles.productPreview}>
        <div className={styles.previewSidebar}>
          <strong>Morphism</strong>
          <span className={styles.previewActive}>Integrations</span>
          <span>Connections</span><span>Activity</span><span>Settings</span>
        </div>
        <div className={styles.previewMain}>
          <div className={styles.previewHeader}>
            <div><small>Integration</small><strong>Partner order → Order API</strong></div>
            <span><CircleAlert aria-hidden="true" size={14} /> 1 decision</span>
          </div>
          <div className={styles.previewWorkspace}>
            <div className={styles.previewQueue}>
              <span className={styles.queueResolved}><CircleCheck aria-hidden="true" size={14} /> 24 routine mappings</span>
              <button type="button" className={styles.queueSelected}>
                <small>Missing requirement</small>
                <strong>Timezone for placed_at</strong>
                <span>Blocks version approval</span>
              </button>
            </div>
            <div className={styles.previewInspector}>
              <span className={styles.inspectorKind}><GitBranch aria-hidden="true" size={14} /> Consequential assumption</span>
              <h3>How should placed_at be interpreted?</h3>
              <p>Samples do not include an offset. Choosing the wrong timezone changes the destination timestamp.</p>
              <div className={styles.recommendation}>
                <small>Recommended</small><strong>Asia/Kolkata</strong><span>Based on the partner contract context.</span>
              </div>
              <button type="button">Accept recommendation <ArrowUpRight aria-hidden="true" size={14} /></button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
