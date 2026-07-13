import type { IntegrationSummary } from '@morphism/domain';

import { IntegrationRow } from './integration-row';
import styles from './integration-library.module.css';

export function IntegrationList({
  integrations,
  filtered = false,
}: {
  integrations: IntegrationSummary[];
  filtered?: boolean;
}) {
  if (integrations.length === 0) {
    return (
      <section className={styles.empty}>
        <span aria-hidden="true">∅</span>
        <h2>{filtered ? 'No Integrations match these filters.' : 'Your first Integration starts here.'}</h2>
        <p>
          {filtered
            ? 'Try a different status or search term.'
            : 'Describe the contract you need and Morphism will guide the rest.'}
        </p>
        <a href={filtered ? '/integrations' : '/integrations/new'}>
          {filtered ? 'Clear filters' : 'Create integration'}
        </a>
      </section>
    );
  }

  return (
    <ol className={styles.list} aria-label="Integrations">
      {integrations.map((integration) => (
        <IntegrationRow key={integration.id} integration={integration} />
      ))}
    </ol>
  );
}
