import type { DesignLabFixture, DesignLabSurface } from './fixture';
import styles from './design-lab.module.css';

type ScenarioDirection = 'precision-ledger' | 'compiler-atlas' | 'morphism-precision-compiler';

type ScenarioSectionProps = {
  children: React.ReactNode;
  direction: ScenarioDirection;
  label: string;
  surface: DesignLabSurface;
};

function ScenarioSection({ children, direction, label, surface }: ScenarioSectionProps) {
  return (
    <section
      className={styles.scenarioSection}
      data-surface={surface}
      data-testid={`${direction}-${surface}`}
    >
      <span className={styles.stateLabel}>{label}</span>
      {children}
    </section>
  );
}

export function LabScenarioPreview({
  direction,
  fixture,
}: {
  direction: ScenarioDirection;
  fixture: DesignLabFixture;
}) {
  const directionClass =
    direction === 'precision-ledger'
      ? styles.scenarioLedger
      : direction === 'compiler-atlas'
        ? styles.scenarioAtlas
        : styles.scenarioCompiler;

  return (
    <div className={`${styles.scenario} ${directionClass}`}>
      <ScenarioSection direction={direction} label={fixture.hero.eyebrow} surface="landing-hero">
        <strong className={styles.heroTitle}>{fixture.hero.title}</strong>
        <span className={styles.meta}>{fixture.hero.conclusion}</span>
      </ScenarioSection>

      <ScenarioSection direction={direction} label="Provider onboarding" surface="provider-onboarding">
        <strong className={styles.stateTitle}>{fixture.provider.label}</strong>
        <span className={styles.meta}>{fixture.provider.credential}</span>
        <span className={styles.meta}>{fixture.provider.state}</span>
      </ScenarioSection>

      <ScenarioSection direction={direction} label="Integration library" surface="integration-library">
        <strong className={styles.stateTitle}>{fixture.integration.name}</strong>
        <span className={styles.meta}>{fixture.integration.status}</span>
        <span className={styles.actionLabel}>{fixture.integration.nextAction}</span>
      </ScenarioSection>

      <ScenarioSection direction={direction} label="Creation intent" surface="intent-composer">
        <span className={styles.intent}>{fixture.intent}</span>
      </ScenarioSection>

      <ScenarioSection direction={direction} label="Contract import" surface="contract-import">
        <span className={styles.mapping}>{fixture.contracts.source}</span>
        <span className={styles.meta}>{fixture.contracts.sourceMethod}</span>
        <span className={styles.mapping}>{fixture.contracts.destination}</span>
        <span className={styles.meta}>{fixture.contracts.destinationMethod}</span>
      </ScenarioSection>

      <ScenarioSection direction={direction} label="Build progress" surface="build-progress">
        <strong className={styles.stateTitle}>{fixture.build.state}</strong>
        <span className={styles.meta}>{fixture.build.conclusion}</span>
      </ScenarioSection>

      <ScenarioSection direction={direction} label="Decision inspector" surface="decision-review">
        <strong className={styles.mapping}>{fixture.decision.mapping}</strong>
        <span className={styles.meta}>{fixture.decision.consequence}</span>
      </ScenarioSection>

      <ScenarioSection direction={direction} label="Read-only canvas" surface="canvas">
        <div
          aria-label={`${fixture.contracts.source} through Morphism to ${fixture.contracts.destination}`}
          className={styles.contractPath}
        >
          <code>{fixture.contracts.source}</code>
          <span aria-hidden="true">→</span>
          <strong>Morphism</strong>
          <span aria-hidden="true">→</span>
          <code>{fixture.contracts.destination}</code>
        </div>
      </ScenarioSection>

      <ScenarioSection direction={direction} label="Test readiness" surface="test-readiness">
        <strong className={styles.stateTitle}>{fixture.tests.state}</strong>
        <span className={styles.meta}>{fixture.tests.consequence}</span>
      </ScenarioSection>

      <ScenarioSection direction={direction} label="Version impact" surface="version-impact">
        <strong className={styles.stateTitle}>{fixture.version.label}</strong>
        <span className={styles.meta}>{fixture.version.impact}</span>
      </ScenarioSection>

      <ScenarioSection direction={direction} label="Delivery" surface="delivery">
        <strong className={styles.stateTitle}>{fixture.delivery.packageState}</strong>
        <span className={styles.meta}>{fixture.delivery.githubMessage}</span>
      </ScenarioSection>
    </div>
  );
}
