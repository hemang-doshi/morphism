import Link from 'next/link';
import { ArrowRight, Boxes, FileJson2 } from 'lucide-react';
import type { IntegrationSummary } from '@morphism/domain';

import { statusPresentation } from '../model/library';
import { IntegrationNextAction } from './integration-next-action';
import { IntegrationOverflowMenu } from './integration-overflow-menu';
import styles from './integration-library.module.css';

function dateLabel(value: string | null) {
  if (!value) return 'Not yet';
  return new Intl.DateTimeFormat('en', { dateStyle: 'medium' }).format(new Date(value));
}

export function IntegrationRow({
  integration,
  onArchive,
}: {
  integration: IntegrationSummary;
  onArchive?: (integrationId: string, archived: boolean) => Promise<void>;
}) {
  const state = statusPresentation[integration.status];
  return (
    <li className={styles.row}>
      <div className={styles.identity}>
        <Link href={`/integrations/${encodeURIComponent(integration.id)}/overview`}>
          {integration.name}
        </Link>
        <p>{integration.purpose || 'Integration details are still being defined.'}</p>
      </div>
      <div className={styles.contractPath} aria-label="Contract path">
        <span><FileJson2 aria-hidden="true" size={15} />{integration.source?.label ?? 'Source pending'}</span>
        <ArrowRight aria-hidden="true" size={13} />
        <span><Boxes aria-hidden="true" size={15} />{integration.destination?.label ?? 'Destination pending'}</span>
      </div>
      <div className={styles.stateCell}>
        <span className={styles.status} data-tone={state.tone}>{state.label}</span>
        {integration.openDecisionCount > 0 ? <small>{integration.openDecisionCount} decisions</small> : null}
        {integration.blockingFailureCount > 0 ? <small>{integration.blockingFailureCount} failures</small> : null}
      </div>
      <div className={styles.versionCell}>
        <span>{integration.approvedVersion ? `v${integration.approvedVersion}` : 'No approved version'}</span>
        <small>Verified {dateLabel(integration.lastVerifiedAt)}</small>
      </div>
      <div className={styles.actionCell}>
        <IntegrationNextAction integration={integration} />
        <IntegrationOverflowMenu
          archived={integration.status === 'archived'}
          integrationId={integration.id}
          {...(onArchive ? { onArchive } : {})}
        />
      </div>
    </li>
  );
}
