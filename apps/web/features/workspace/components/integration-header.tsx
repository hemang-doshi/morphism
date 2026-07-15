import { ArrowRight, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import type { IntegrationDetail } from '@morphism/domain';

import { Badge } from '@/components/ui/badge';

import { statusPresentation } from '../model/presentation';
import styles from './workspace.module.css';

const badgeVariant = {
  neutral: 'secondary',
  warning: 'warning',
  danger: 'destructive',
  info: 'outline',
  success: 'success',
} as const;

export function IntegrationHeader({ integration }: { integration: IntegrationDetail }) {
  const status = statusPresentation[integration.status];
  const sourceLabel = integration.source?.label;
  const destinationLabel = integration.destination?.label;
  const title = sourceLabel && destinationLabel ? `${sourceLabel} → ${destinationLabel}` : integration.name;

  return (
    <header className={styles.integrationHeader}>
      <nav aria-label="Breadcrumb" className={styles.breadcrumbs}>
        <Link href="/integrations">Integrations</Link>
        <ChevronRight aria-hidden="true" />
        <span aria-current="page">{integration.name}</span>
      </nav>
      <div className={styles.headerRow}>
        <div className={styles.headerCopy}>
          <h1>{title}</h1>
          <p>{integration.purpose || 'Integration purpose is still being defined.'}</p>
        </div>
        <div className={styles.headerStatus}>
          <Badge variant={badgeVariant[status.tone]}>{status.label}</Badge>
          <span>
            {integration.approvedVersion
              ? `Approved v${integration.approvedVersion}`
              : 'No approved version'}
          </span>
        </div>
      </div>
      {sourceLabel && destinationLabel ? (
        <p className={styles.contractPath}>
          <span>{sourceLabel}</span>
          <ArrowRight aria-hidden="true" />
          <span>{destinationLabel}</span>
        </p>
      ) : null}
    </header>
  );
}
