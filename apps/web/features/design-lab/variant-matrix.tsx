import type { DesignLabFixture } from './fixture';
import styles from './design-lab.module.css';

const variants = [
  { label: 'Light · comfortable', className: styles.variantLight },
  { label: 'Dark · comfortable', className: styles.variantDark },
  { label: 'Light · compact', className: `${styles.variantLight} ${styles.variantCompact}` },
  {
    label: 'Dark · compact · reduced motion',
    className: `${styles.variantDark} ${styles.variantCompact} ${styles.variantReduced}`,
  },
] as const;

export function VariantMatrix({ fixture }: { fixture: DesignLabFixture }) {
  return (
    <section aria-label="Theme, density, and motion variants" className={styles.variantSection}>
      <header>
        <span className={styles.stateLabel}>Selected-direction state variants</span>
        <h2>Theme, density, and motion parity</h2>
        <p>
          Reduced motion removes path travel; it does not remove source, compiler, destination, or readiness meaning.
        </p>
      </header>
      <div className={styles.variantGrid}>
        {variants.map((variant) => (
          <section className={`${styles.variantCard} ${variant.className}`} key={variant.label}>
            <strong>{variant.label}</strong>
            <div className={styles.variantPath} data-motion={variant.label.includes('reduced') ? 'static' : 'standard'}>
              <code>{fixture.contracts.source}</code>
              <span aria-hidden="true">→</span>
              <b>Morphism</b>
              <span aria-hidden="true">→</span>
              <code>{fixture.contracts.destination}</code>
            </div>
            <span>{fixture.tests.state}</span>
          </section>
        ))}
      </div>
    </section>
  );
}
