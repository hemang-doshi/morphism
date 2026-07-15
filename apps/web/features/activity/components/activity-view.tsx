import {
  Bot,
  ChevronRight,
  CircleCheck,
  CircleEllipsis,
  CircleX,
  FileClock,
  Play,
  ScrollText,
  ShieldCheck,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

import type { ActivityFeedItem, ActivityKind, ActivityTone } from '../model/activity';
import styles from './activity.module.css';

export type ActivityViewState =
  | { kind: 'loading' }
  | { kind: 'error'; message: string; onRetry: () => void }
  | { kind: 'ready'; items: ActivityFeedItem[]; chainValid: boolean };

const kindIcons: Record<ActivityKind, LucideIcon> = {
  execution: Play,
  verification: ShieldCheck,
  ai: Bot,
  audit: ScrollText,
};

const toneIcons: Record<ActivityTone, LucideIcon> = {
  neutral: CircleEllipsis,
  progress: FileClock,
  success: CircleCheck,
  warning: TriangleAlert,
  danger: CircleX,
};

const badgeVariant: Record<
  ActivityTone,
  'outline' | 'secondary' | 'success' | 'warning' | 'destructive'
> = {
  neutral: 'outline',
  progress: 'secondary',
  success: 'success',
  warning: 'warning',
  danger: 'destructive',
};

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function ActivityItem({ item }: { item: ActivityFeedItem }) {
  const KindIcon = kindIcons[item.kind];
  const ToneIcon = toneIcons[item.tone];
  const linkLabel = item.kind === 'execution' ? 'Open run details' : 'Open Integration';
  return (
    <li className={styles.item} data-tone={item.tone}>
      <div className={styles.rail} aria-hidden="true">
        <span><KindIcon /></span>
      </div>
      <article className={styles.itemBody}>
        <header className={styles.itemHeader}>
          <div>
            <div className={styles.titleRow}>
              <h2>{item.title}</h2>
              {item.status ? (
                <Badge variant={badgeVariant[item.tone]}>
                  <ToneIcon aria-hidden="true" />
                  {item.status}
                </Badge>
              ) : null}
            </div>
            <p>{item.summary}</p>
          </div>
          <time dateTime={item.createdAt}>{formatDate(item.createdAt)}</time>
        </header>

        <div className={styles.itemActions}>
          {item.href ? (
            <Link href={item.href} className={styles.detailLink} aria-label={linkLabel}>
              {linkLabel} <ChevronRight aria-hidden="true" />
            </Link>
          ) : null}
          <details className={styles.technical}>
            <summary>Technical details</summary>
            <dl>
              {item.technicalDetails.map((detail) => (
                <div key={`${detail.label}:${detail.value}`}>
                  <dt>{detail.label}</dt>
                  <dd><code>{detail.value}</code></dd>
                </div>
              ))}
            </dl>
            <p>
              Raw provider responses, row values, secrets, filesystem paths, and hidden reasoning
              are not displayed.
            </p>
          </details>
        </div>
      </article>
    </li>
  );
}

function LoadingState() {
  return (
    <section className={styles.loading} aria-busy="true">
      <p className="sr-only" role="status">Loading workspace activity</p>
      {[0, 1, 2].map((item) => (
        <div key={item} className={styles.loadingRow}>
          <Skeleton className={styles.loadingIcon} />
          <div>
            <Skeleton className={styles.loadingTitle} />
            <Skeleton className={styles.loadingCopy} />
          </div>
        </div>
      ))}
    </section>
  );
}

export function ActivityView({ state }: { state: ActivityViewState }) {
  return (
    <section className={styles.page}>
      <header className={styles.pageHeader}>
        <div>
          <p className={styles.eyebrow}>Local operational evidence</p>
          <h1>Activity</h1>
          <span>
            Runs, AI operations, verification, and governance changes—summarized in plain language
            with technical evidence on demand.
          </span>
        </div>
        {state.kind === 'ready' ? (
          <div className={styles.chainState} data-valid={String(state.chainValid)}>
            <ShieldCheck aria-hidden="true" />
            <span>Audit evidence</span>
            <strong>{state.chainValid ? 'Hash chain valid' : 'Hash chain needs attention'}</strong>
          </div>
        ) : null}
      </header>

      {state.kind === 'loading' ? <LoadingState /> : null}
      {state.kind === 'error' ? (
        <Alert variant="destructive" className={styles.errorState}>
          <TriangleAlert aria-hidden="true" />
          <AlertTitle>Activity could not be loaded.</AlertTitle>
          <AlertDescription>
            <p>{state.message}</p>
            <Button type="button" variant="outline" onClick={state.onRetry}>Try again</Button>
          </AlertDescription>
        </Alert>
      ) : null}
      {state.kind === 'ready' && state.items.length === 0 ? (
        <section className={styles.emptyState}>
          <span aria-hidden="true"><FileClock /></span>
          <p>Workspace evidence will appear here</p>
          <h2>No activity yet</h2>
          <p>
            Create an Integration or run a published contract. Morphism will record operational
            summaries without exposing raw row values.
          </p>
          <Button asChild variant="outline"><Link href="/integrations">Open Integrations</Link></Button>
        </section>
      ) : null}
      {state.kind === 'ready' && state.items.length > 0 ? (
        <section className={styles.feed} aria-label="Workspace activity timeline">
          <div className={styles.feedHeader}>
            <div>
              <p>Latest evidence</p>
              <h2>{state.items.length} recorded {state.items.length === 1 ? 'event' : 'events'}</h2>
            </div>
            <span>Newest first · no idle polling</span>
          </div>
          <ol>{state.items.map((item) => <ActivityItem key={item.id} item={item} />)}</ol>
        </section>
      ) : null}
    </section>
  );
}
