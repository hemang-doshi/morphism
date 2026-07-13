import { ArrowRight, BookOpenText, Clock3, Download, FileInput, FileOutput } from 'lucide-react';
import Link from 'next/link';
import type { IntegrationActivityItem, IntegrationDetail } from '@morphism/domain';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

import { ReadinessSummary } from './readiness-summary';
import styles from './workspace.module.css';

function readableTime(value: string) {
  return new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(value),
  );
}

export function IntegrationOverview({
  integration,
  activity,
}: {
  integration: IntegrationDetail;
  activity: IntegrationActivityItem[];
}) {
  return (
    <div className={styles.overview}>
      <ReadinessSummary integration={integration} />

      <section className={styles.contractSummary} aria-labelledby="contract-heading">
        <div className={styles.sectionHeading}>
          <div>
            <p className={styles.eyebrow}>Contract path</p>
            <h2 id="contract-heading">Source to destination</h2>
          </div>
          <Link href={`/integrations/${encodeURIComponent(integration.id)}/canvas`}>
            Inspect canvas <ArrowRight aria-hidden="true" />
          </Link>
        </div>
        <div className={styles.contractCards}>
          <Card>
            <CardHeader>
              <FileInput aria-hidden="true" />
              <CardTitle>Source contract</CardTitle>
            </CardHeader>
            <CardContent>
              <strong>{integration.source?.label ?? 'Source contract pending'}</strong>
              <span>{integration.source?.format ?? integration.source?.kind ?? 'Not provided'}</span>
            </CardContent>
          </Card>
          <ArrowRight className={styles.pathArrow} aria-hidden="true" />
          <Card>
            <CardHeader>
              <FileOutput aria-hidden="true" />
              <CardTitle>Destination contract</CardTitle>
            </CardHeader>
            <CardContent>
              <strong>{integration.destination?.label ?? 'Destination contract pending'}</strong>
              <span>
                {integration.destination?.format ?? integration.destination?.kind ?? 'Not provided'}
              </span>
            </CardContent>
          </Card>
        </div>
      </section>

      <div className={styles.overviewGrid}>
        <Card>
          <CardHeader>
            <CardTitle>Version state</CardTitle>
          </CardHeader>
          <CardContent className={styles.versionList}>
            <div>
              <span>Approved version</span>
              <strong>
                {integration.approvedVersion
                  ? `Approved v${integration.approvedVersion}`
                  : 'Not approved yet'}
              </strong>
            </div>
            <div>
              <span>Active draft</span>
              <strong>
                {integration.activeDraftVersion
                  ? `Draft v${integration.activeDraftVersion}`
                  : 'No active draft'}
              </strong>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Context & rules</CardTitle>
          </CardHeader>
          <CardContent className={styles.secondaryCard}>
            <BookOpenText aria-hidden="true" />
            <p>Confirmed rules and assumptions stay editable in the active draft.</p>
            <Link href={`/integrations/${encodeURIComponent(integration.id)}/context-rules`}>
              Review context & rules
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Delivery capability</CardTitle>
          </CardHeader>
          <CardContent className={styles.secondaryCard}>
            <Download aria-hidden="true" />
            <p>
              {integration.capabilities.packageDownload
                ? 'A real TypeScript package download is available when readiness gates pass.'
                : 'Package download is unavailable in this workspace.'}
            </p>
            {!integration.capabilities.githubPullRequest ? (
              <span>GitHub pull request creation is not connected in this local workspace.</span>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <section className={styles.activity} aria-labelledby="activity-heading">
        <div className={styles.sectionHeading}>
          <div>
            <p className={styles.eyebrow}>Recent work</p>
            <h2 id="activity-heading">Meaningful activity</h2>
          </div>
          <Link href={`/activity?integration=${encodeURIComponent(integration.id)}`}>View activity</Link>
        </div>
        {activity.length > 0 ? (
          <ol>
            {activity.slice(0, 4).map((item) => (
              <li key={item.id}>
                <Clock3 aria-hidden="true" />
                <div>
                  <strong>{item.title}</strong>
                  <p>{item.summary}</p>
                </div>
                <time dateTime={item.createdAt}>{readableTime(item.createdAt)}</time>
              </li>
            ))}
          </ol>
        ) : (
          <p className={styles.emptyActivity}>
            No meaningful activity has been recorded for this Integration yet.
          </p>
        )}
      </section>
    </div>
  );
}
