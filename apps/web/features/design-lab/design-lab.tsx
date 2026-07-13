import type { ComponentType } from 'react';

import { CompilerAtlas } from './compiler-atlas';
import styles from './design-lab.module.css';
import { designLabFixture, type DesignLabPreviewProps } from './fixture';
import { MorphismPrecisionCompiler } from './morphism-precision-compiler';
import { PrecisionLedger } from './precision-ledger';
import { VariantMatrix } from './variant-matrix';

export type DesignDirection = {
  id: 'precision-ledger' | 'compiler-atlas' | 'morphism-precision-compiler';
  name: string;
  description: string;
  selected: boolean;
  Preview: ComponentType<DesignLabPreviewProps>;
};

export const designDirections: readonly DesignDirection[] = [
  {
    id: 'precision-ledger',
    name: 'Precision Ledger',
    description: 'Editorial evidence ledger with strict sequential review.',
    selected: false,
    Preview: PrecisionLedger,
  },
  {
    id: 'compiler-atlas',
    name: 'Compiler Atlas',
    description: 'Dark, diagram-led topology that foregrounds system progress.',
    selected: false,
    Preview: CompilerAtlas,
  },
  {
    id: 'morphism-precision-compiler',
    name: 'Morphism Precision Compiler',
    description: 'Calm workspace precision with focused compiler intelligence.',
    selected: true,
    Preview: MorphismPrecisionCompiler,
  },
] as const;

export function DesignLab() {
  return (
    <section className={styles.lab} aria-labelledby="design-lab-title" data-development-only="true">
      <header className={styles.labHeader}>
        <span className={styles.stateLabel}>Development-only comparison</span>
        <h1 id="design-lab-title">Morphism design lab</h1>
        <p>
          Three directions use identical onboarding, build, and consequential-decision content so
          hierarchy—not copy—drives the comparison. All content below is a synthetic,
          capability-honest fixture and is not runtime, provider, test, or delivery evidence.
        </p>
      </header>
      <div className={styles.grid}>
        {designDirections.map(({ id, name, description, selected, Preview }) => (
          <article
            aria-label={name}
            className={`${styles.direction} ${styles[id === 'precision-ledger' ? 'ledger' : id === 'compiler-atlas' ? 'atlas' : 'compiler']}`}
            data-direction={id}
            data-fixture-version={designLabFixture.fixtureVersion}
            data-selected={String(selected)}
            key={id}
          >
            <header className={styles.directionHeader}>
              <div>
                <h2>{name}</h2>
                <p>{description}</p>
              </div>
              {selected ? <span className={styles.selected}>Selected direction</span> : null}
            </header>
            <Preview fixture={designLabFixture} />
          </article>
        ))}
      </div>
      <VariantMatrix fixture={designLabFixture} />
    </section>
  );
}
