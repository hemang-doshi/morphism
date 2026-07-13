import { ArrowRight, FileCode2, GitPullRequest, ScanSearch, ShieldCheck, WandSparkles } from 'lucide-react';

import styles from '../marketing.module.css';

const steps = [
  { label: 'Describe', copy: 'State the integration goal in plain language.', icon: WandSparkles },
  { label: 'Build', copy: 'Import contracts and let Morphism create the first draft.', icon: FileCode2 },
  { label: 'Review', copy: 'Resolve only consequential ambiguity and risk.', icon: ScanSearch },
  { label: 'Verify', copy: 'Run deterministic local tests before any live request.', icon: ShieldCheck },
  { label: 'Create PR or download', copy: 'Approve a version and ship TypeScript you own.', icon: GitPullRequest },
] as const;

export function ProductArc() {
  return (
    <section className={styles.productArc} id="product-arc" aria-labelledby="arc-title">
      <div className={styles.sectionHeading}>
        <p className={styles.eyebrow}>One calm path from intent to code</p>
        <h2 id="arc-title">Morphism handles the routine work and makes every consequential choice reviewable.</h2>
      </div>
      <ol className={styles.arcList}>
        {steps.map((step, index) => {
          const Icon = step.icon;
          return (
            <li key={step.label}>
              <span className={styles.arcIndex}>0{index + 1}</span>
              <Icon aria-hidden="true" size={20} />
              <strong>{step.label}</strong>
              <p>{step.copy}</p>
              {index < steps.length - 1 ? <ArrowRight className={styles.arcArrow} aria-hidden="true" size={15} /> : null}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
