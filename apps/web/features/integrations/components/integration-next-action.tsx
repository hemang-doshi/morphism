import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import type { IntegrationSummary } from '@morphism/domain';

import { nextActionPresentation } from '../model/library';
import styles from './integration-library.module.css';

export function IntegrationNextAction({ integration }: { integration: IntegrationSummary }) {
  const action = nextActionPresentation[integration.nextAction];
  return (
    <Link className={styles.primaryAction} href={action.path(integration.id)}>
      {action.label}
      <ArrowUpRight aria-hidden="true" size={14} />
    </Link>
  );
}
