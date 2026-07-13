import { Braces, Check, Sparkles } from 'lucide-react';

import { OnboardingAwareCta } from './onboarding-aware-cta';
import styles from '../marketing.module.css';

export function CompilerHero() {
  return (
    <section className={styles.hero} aria-labelledby="hero-title">
      <div className={styles.heroCopy}>
        <p className={styles.eyebrow}>Open-source integration compiler</p>
        <h1 id="hero-title">Turn arbitrary partner data into verified, versioned integrations.</h1>
        <p className={styles.lede}>
          Give Morphism what you have and what you need. It builds the bridge, asks only about
          consequential ambiguity, verifies the result, and ships code you own.
        </p>
        <div className={styles.actions}>
          <OnboardingAwareCta />
          <a className={styles.secondaryAction} href="#product-arc">
            See how it works
          </a>
        </div>
        <p className={styles.byokNote}>
          <Sparkles aria-hidden="true" size={15} />
          Bring your own AI provider. Your key stays in your local Morphism workspace.
        </p>
      </div>

      <div className={styles.compilerVisual} aria-label="Source contract compiled into a verified destination contract">
        <div className={styles.contractBlock}>
          <span>Source contract</span>
          <strong>Partner order</strong>
          <code>customer_email</code>
          <code>order_total</code>
          <code>placed_at</code>
        </div>
        <div className={styles.compilerCore}>
          <span className={styles.compilerIcon}><Braces aria-hidden="true" /></span>
          <small>Morphism</small>
          <strong>Compiler</strong>
          <span className={styles.pathLine} aria-hidden="true" />
        </div>
        <div className={`${styles.contractBlock} ${styles.destinationBlock}`}>
          <span><Check aria-hidden="true" size={13} /> Verified destination</span>
          <strong>Order API</strong>
          <code>customer.email</code>
          <code>amount.minor</code>
          <code>createdAt</code>
        </div>
        <div className={styles.compilerOutcome}>
          <span>Only one decision needs you</span>
          <strong>Which timezone does placed_at use?</strong>
          <small>Everything else is mapped, tested, and ready for version approval.</small>
        </div>
      </div>
    </section>
  );
}
