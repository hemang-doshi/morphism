'use client';

import { ArrowRight, Check, LoaderCircle, Send, Upload, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { ContractDiffView } from './contract-diff-view';
import { ImpactSummary } from './impact-summary';
import { VersionTimeline } from './version-timeline';
import styles from './versions.module.css';

export type ContractChange = {
  kind: string;
  path: string;
  change: 'added' | 'removed' | 'changed';
  breaking: boolean;
  summary: string;
};

export type WorkspaceRole = 'owner' | 'admin' | 'mapper' | 'reviewer' | 'operator' | 'viewer';
export type ApprovalPolicy = 'self' | 'one_reviewer' | 'four_eyes';

export type WorkspaceSession = {
  workspace: {
    id: string;
    name: string;
    mode: 'personal' | 'team';
    policy: { approval: ApprovalPolicy };
  };
  actor: {
    id: string;
    email: string;
    displayName: string;
    role: WorkspaceRole;
    rawDataAccess: boolean;
  };
};

type VersionRecord = {
  id: string;
  status: string;
  semanticVersion: string | null;
  checksum: string | null;
  createdBy?: string;
  createdAt: string;
  publishedAt: string | null;
};

type ApprovalRecord = {
  id: string;
  contractVersionId: string;
  actorId: string;
  actorRole: WorkspaceRole;
  decision: 'approved' | 'rejected';
  comment: string;
  contractChecksum: string;
  selfApproval: boolean;
  createdAt: string;
};

export type VersionWorkspaceData = {
  versions: VersionRecord[];
  review: {
    draftId: string;
    draftChecksum: string;
    changes: ContractChange[];
    recommendation: { change: 'patch' | 'minor' | 'major'; version: string; reasons: string[] };
    approvals: ApprovalRecord[];
    clarifications: Array<{ id: string; status: string }>;
    quality: {
      tests: Array<Record<string, unknown>>;
      blocking: boolean;
      reconciliation: Array<Record<string, unknown>>;
      exceptions: Array<Record<string, unknown>>;
    };
  };
};

export type ApprovalRequest = {
  draftId: string;
  expectedDraftChecksum: string;
  semanticVersion: string;
  change: 'patch' | 'minor' | 'major';
  draftStatus?: string;
  actorApproved?: boolean;
};

const personalSession: WorkspaceSession = {
  workspace: {
    id: 'org_local',
    name: 'Morphism',
    mode: 'personal',
    policy: { approval: 'self' },
  },
  actor: {
    id: 'usr_local',
    email: 'local@morphism.dev',
    displayName: 'Local owner',
    role: 'owner',
    rawDataAccess: true,
  },
};

function effectiveApprovals(approvals: ApprovalRecord[], checksum: string): ApprovalRecord[] {
  const latestByActor = new Map<string, ApprovalRecord>();
  for (const approval of approvals) {
    if (approval.contractChecksum === checksum) latestByActor.set(approval.actorId, approval);
  }
  return [...latestByActor.values()];
}

function requestFor(data: VersionWorkspaceData, draftStatus: string, actorApproved: boolean) {
  return {
    draftId: data.review.draftId,
    expectedDraftChecksum: data.review.draftChecksum,
    semanticVersion: data.review.recommendation.version,
    change: data.review.recommendation.change,
    draftStatus,
    actorApproved,
  } satisfies ApprovalRequest;
}

type BusyAction = 'personal' | 'request' | 'approve' | 'reject' | 'publish';

export function VersionWorkspace({
  data,
  integrationId,
  session = personalSession,
  onApprove,
  onRequestApproval,
  onReview,
  onPublish,
}: {
  data: VersionWorkspaceData;
  integrationId: string;
  session?: WorkspaceSession;
  onApprove?: (request: ApprovalRequest) => void | Promise<void>;
  onRequestApproval?: (request: ApprovalRequest) => void | Promise<void>;
  onReview?: (
    decision: 'approved' | 'rejected',
    comment: string,
    request: ApprovalRequest,
  ) => void | Promise<void>;
  onPublish?: (request: ApprovalRequest) => void | Promise<void>;
}) {
  const [busy, setBusy] = useState<BusyAction | null>(null);
  const [error, setError] = useState('');
  const [complete, setComplete] = useState(false);
  const [notice, setNotice] = useState('');
  const [reviewComment, setReviewComment] = useState('');

  const openClarifications = data.review.clarifications.filter(
    (item) => item.status === 'open',
  ).length;
  const blocked = openClarifications > 0 || data.review.quality.blocking;
  const draft = data.versions.find((version) => version.id === data.review.draftId);
  const draftStatus = draft?.status ?? 'draft';
  const approvals = effectiveApprovals(data.review.approvals, data.review.draftChecksum);
  const actorApproval = approvals.find((approval) => approval.actorId === session.actor.id);
  const rejected = approvals.find((approval) => approval.decision === 'rejected');
  const independentApproval = approvals.find(
    (approval) =>
      approval.decision === 'approved' &&
      approval.actorId !== draft?.createdBy &&
      ['owner', 'admin', 'reviewer'].includes(approval.actorRole),
  );
  const isTeam = session.workspace.mode === 'team';
  const reviewRequested = draftStatus === 'in_review';
  const canRequest = ['owner', 'admin', 'mapper'].includes(session.actor.role);
  const canReview =
    reviewRequested &&
    ['owner', 'admin', 'reviewer'].includes(session.actor.role) &&
    session.actor.id !== draft?.createdBy;
  const canPublish = ['owner', 'admin'].includes(session.actor.role);
  const request = requestFor(
    data,
    draftStatus,
    actorApproval?.decision === 'approved',
  );

  async function run(action: BusyAction, operation: () => void | Promise<void>, message: string) {
    setBusy(action);
    setError('');
    setNotice('');
    try {
      await operation();
      setNotice(message);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The version transition failed.');
    } finally {
      setBusy(null);
    }
  }

  async function approvePersonal() {
    await run(
      'personal',
      async () => {
        await onApprove?.(request);
        setComplete(true);
      },
      '',
    );
  }

  const teamHeading = blocked
    ? 'Version approval is blocked'
    : !reviewRequested
      ? 'Ready to request review'
      : rejected
        ? 'Changes requested'
        : independentApproval
          ? canPublish
            ? `Publish v${data.review.recommendation.version}`
            : 'Approval recorded'
          : 'Waiting for independent review';

  return (
    <div className={styles.workspace}>
      <ImpactSummary review={data.review} />
      <section className={styles.approval}>
        <div>
          <p>{isTeam ? `Team approval · ${session.workspace.policy.approval.replace('_', ' ')}` : 'Approval readiness'}</p>
          <h2>
            {isTeam
              ? teamHeading
              : blocked
                ? 'Version approval is blocked'
                : `Approve v${data.review.recommendation.version}`}
          </h2>
          <ul>
            <li data-ready={String(openClarifications === 0)}>
              {openClarifications
                ? `${openClarifications} open clarification${openClarifications === 1 ? '' : 's'}`
                : 'All clarifications resolved'}
            </li>
            <li data-ready={String(!data.review.quality.blocking)}>
              {data.review.quality.blocking
                ? 'Blocking tests remain'
                : 'Automatic safe tests passed'}
            </li>
            <li data-ready="true">
              Semantic impact reviewed: {data.review.recommendation.change}
            </li>
            {isTeam ? (
              <li data-ready={String(Boolean(independentApproval) && !rejected)}>
                {rejected
                  ? 'Current checksum was rejected'
                  : independentApproval
                    ? 'Independent approval recorded'
                    : 'Independent approval required'}
              </li>
            ) : null}
          </ul>
        </div>

        {blocked ? (
          <Link
            className={styles.resolveAction}
            href={
              openClarifications > 0
                ? `/integrations/${encodeURIComponent(integrationId)}/decisions`
                : `/integrations/${encodeURIComponent(integrationId)}/tests`
            }
          >
            {openClarifications > 0
              ? `Resolve clarification${openClarifications === 1 ? '' : 's'}`
              : 'Review failing tests'}
            <ArrowRight aria-hidden="true" />
          </Link>
        ) : !isTeam ? (
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void approvePersonal()}
          >
            {busy === 'personal' ? (
              <>
                <LoaderCircle aria-hidden="true" /> Applying approval gates…
              </>
            ) : (
              <>
                <Check aria-hidden="true" /> Approve version
              </>
            )}
          </button>
        ) : !reviewRequested ? (
          canRequest ? (
            <button
              type="button"
              disabled={busy !== null}
              onClick={() =>
                void run(
                  'request',
                  () => onRequestApproval?.(request),
                  'Approval requested. Waiting for an independent reviewer.',
                )
              }
            >
              {busy === 'request' ? (
                <>
                  <LoaderCircle aria-hidden="true" /> Requesting review…
                </>
              ) : (
                <>
                  <Send aria-hidden="true" /> Request approval
                </>
              )}
            </button>
          ) : (
            <p className={styles.waiting} role="status">
              A mapper, admin, or owner must request review for this draft.
            </p>
          )
        ) : rejected ? (
          <p className={styles.waiting} role="status">
            A reviewer rejected this checksum{rejected.comment ? `: ${rejected.comment}` : '.'}
            {' '}Update the draft before requesting a new approval.
          </p>
        ) : independentApproval ? (
          canPublish ? (
            <button
              type="button"
              disabled={busy !== null}
              onClick={() =>
                void run(
                  'publish',
                  () => onPublish?.(request),
                  'Version published through the existing governance gates.',
                )
              }
            >
              {busy === 'publish' ? (
                <>
                  <LoaderCircle aria-hidden="true" /> Publishing version…
                </>
              ) : (
                <>
                  <Upload aria-hidden="true" /> Publish version
                </>
              )}
            </button>
          ) : (
            <p className={styles.waiting} role="status">
              Approval is complete. An owner or admin must publish this version.
            </p>
          )
        ) : canReview ? (
          <div className={styles.reviewActions}>
            <label>
              Review comment
              <textarea
                value={reviewComment}
                onChange={(event) => setReviewComment(event.target.value)}
                placeholder="Required when requesting changes"
              />
            </label>
            <div>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() =>
                  void run(
                    'approve',
                    () =>
                      onReview?.(
                        'approved',
                        reviewComment.trim() ||
                          'Approved from the Integration version workspace.',
                        request,
                      ),
                    'Approval recorded. An owner or admin can now publish.',
                  )
                }
              >
                {busy === 'approve' ? (
                  <LoaderCircle aria-hidden="true" />
                ) : (
                  <Check aria-hidden="true" />
                )}
                Approve review
              </button>
              <button
                className={styles.rejectButton}
                type="button"
                disabled={!reviewComment.trim() || busy !== null}
                onClick={() =>
                  void run(
                    'reject',
                    () => onReview?.('rejected', reviewComment.trim(), request),
                    'Changes requested for this checksum.',
                  )
                }
              >
                {busy === 'reject' ? (
                  <LoaderCircle aria-hidden="true" />
                ) : (
                  <XCircle aria-hidden="true" />
                )}
                Reject review
              </button>
            </div>
          </div>
        ) : (
          <p className={styles.waiting} role="status">
            {session.actor.id === draft?.createdBy
              ? 'You authored this draft. Another owner, admin, or reviewer must approve it.'
              : 'Your workspace role cannot review this draft. Waiting for an owner, admin, or reviewer.'}
          </p>
        )}

        {error ? (
          <p className={styles.feedback} data-tone="error" role="alert">
            {error}
          </p>
        ) : null}
        {complete ? (
          <p className={styles.feedback} role="status">
            Version approved and published through the existing governance gates.
          </p>
        ) : null}
        {notice ? (
          <p className={styles.feedback} role="status">
            {notice}
          </p>
        ) : null}
      </section>
      <ContractDiffView changes={data.review.changes} />
      <VersionTimeline
        draftChecksum={data.review.draftChecksum}
        draftId={data.review.draftId}
        versions={data.versions}
      />
    </div>
  );
}
