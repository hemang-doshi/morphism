import type { IntegrationSummary } from '@morphism/domain';
import { Inbox } from 'lucide-react';

import { IntegrationRow } from './integration-row';
import styles from './integration-library.module.css';

export function IntegrationList({
  integrations,
  filtered = false,
  onArchive,
}: {
  integrations: IntegrationSummary[];
  filtered?: boolean;
  onArchive?: (integrationId: string, archived: boolean) => Promise<void>;
}) {
  if (integrations.length === 0) {
    return (
      <section className={styles.empty}>
        <span aria-hidden="true"><Inbox /></span>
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
        <IntegrationRow
          key={integration.id}
          integration={integration}
          {...(onArchive ? { onArchive } : {})}
        />
      ))}
    </ol>
  );
}
