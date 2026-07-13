import { ArrowRight, CheckCircle2, CircleAlert, PackageCheck } from 'lucide-react';
import Link from 'next/link';
import type { IntegrationDetail } from '@morphism/domain';

import { Button } from '@/components/ui/button';

import {
  integrationActionHref,
  nextActionPresentation,
  readinessMessage,
} from '../model/presentation';
import styles from './workspace.module.css';

export function ReadinessSummary({ integration }: { integration: IntegrationDetail }) {
  const action = nextActionPresentation[integration.nextAction];
  const Icon = integration.status === 'ready' ? CheckCircle2 : integration.status === 'archived' ? PackageCheck : CircleAlert;

  return (
    <section className={styles.readiness} aria-labelledby="readiness-heading">
      <div className={styles.readinessIcon} data-status={integration.status}>
        <Icon aria-hidden="true" />
      </div>
      <div className={styles.readinessCopy}>
        <p className={styles.eyebrow}>Current readiness</p>
        <h2 id="readiness-heading">{readinessMessage(integration)}</h2>
        <p>
          {integration.openDecisionCount > 0
            ? `${integration.openDecisionCount} open decisions · ${integration.warningCount} warnings`
            : integration.blockingFailureCount > 0
              ? `${integration.blockingFailureCount} blocking verification failures`
              : 'No unresolved blocking decisions are reported.'}
        </p>
      </div>
      <Button asChild size="lg">
        <Link href={integrationActionHref(integration.id, integration.nextAction)}>
          {action.label}
          <ArrowRight aria-hidden="true" />
        </Link>
      </Button>
    </section>
  );
}
