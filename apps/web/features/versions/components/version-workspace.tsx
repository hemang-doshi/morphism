'use client';

import { Check, LoaderCircle } from 'lucide-react';
import { useState } from 'react';

import { ContractDiffView } from './contract-diff-view';
import { GeneratedCodeDiff } from './generated-code-diff';
import { ImpactSummary } from './impact-summary';
import { VersionTimeline } from './version-timeline';
import styles from './versions.module.css';

export type ContractChange = { kind: string; path: string; change: 'added' | 'removed' | 'changed'; breaking: boolean; summary: string };
export type VersionWorkspaceData = {
  versions: Array<{ id: string; status: string; semanticVersion: string | null; checksum: string; createdAt: string; publishedAt: string | null }>;
  review: {
    draftId: string;
    draftChecksum: string;
    changes: ContractChange[];
    recommendation: { change: 'patch' | 'minor' | 'major'; version: string; reasons: string[] };
    approvals: Array<Record<string, unknown>>;
    clarifications: Array<{ id: string; status: string }>;
    quality: { tests: Array<Record<string, unknown>>; blocking: boolean; reconciliation: Array<Record<string, unknown>>; exceptions: Array<Record<string, unknown>> };
  };
};

export type ApprovalRequest = { draftId: string; semanticVersion: string; change: 'patch' | 'minor' | 'major' };

export function VersionWorkspace({
  data,
  onApprove,
}: {
  data: VersionWorkspaceData;
  onApprove?: (request: ApprovalRequest) => void | Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [complete, setComplete] = useState(false);
  const openClarifications = data.review.clarifications.filter((item) => item.status === 'open').length;
  const blocked = openClarifications > 0 || data.review.quality.blocking;
  async function approve() {
    setBusy(true);
    setError('');
    try {
      await onApprove?.({
        draftId: data.review.draftId,
        semanticVersion: data.review.recommendation.version,
        change: data.review.recommendation.change,
      });
      setComplete(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The version could not be approved.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={styles.workspace}>
      <ImpactSummary review={data.review} />
      <section className={styles.approval}>
        <div><p>Approval readiness</p><h2>{blocked ? 'Version approval is blocked' : `Approve v${data.review.recommendation.version}`}</h2>
          <ul><li data-ready={String(openClarifications === 0)}>{openClarifications ? `${openClarifications} open clarification${openClarifications === 1 ? '' : 's'}` : 'All clarifications resolved'}</li><li data-ready={String(!data.review.quality.blocking)}>{data.review.quality.blocking ? 'Blocking tests remain' : 'Automatic safe tests passed'}</li><li data-ready="true">Semantic impact reviewed: {data.review.recommendation.change}</li></ul>
        </div>
        <button type="button" disabled={blocked || busy} onClick={() => void approve()}>{busy ? <><LoaderCircle aria-hidden="true" /> Applying approval gates…</> : <><Check aria-hidden="true" /> Approve version</>}</button>
        {error ? <p role="alert">{error}</p> : null}
        {complete ? <p role="status">Version approved and published through the existing governance gates.</p> : null}
      </section>
      <ContractDiffView changes={data.review.changes} />
      <GeneratedCodeDiff />
      <VersionTimeline versions={data.versions} />
    </div>
  );
}
