'use client';

import { use, useEffect, useMemo, useState, type FormEvent } from 'react';

import { API_URL, api, type Adapter, type Source } from '../../../lib/api';
import { WorkspaceNav } from '../../../workspace-nav';

type Change = {
  kind: string;
  path: string;
  change: string;
  breaking: boolean;
  summary: string;
};
type Version = {
  id: string;
  semanticVersion: string | null;
  status: string;
  checksum: string | null;
  sourceArtifactId: string | null;
  createdAt: string;
  publishedAt: string | null;
};
type Approval = {
  id: string;
  actorId: string;
  actorRole: string;
  decision: string;
  comment: string;
  selfApproval: boolean;
  createdAt: string;
};
type Clarification = {
  id: string;
  question: string;
  reason: string;
  status: string;
  answer: unknown;
  answeredByLabel: string | null;
};
type VersionsResponse = {
  versions: Version[];
  review: {
    draftId: string;
    draftChecksum: string;
    changes: Change[];
    recommendation: { change: 'patch' | 'minor' | 'major'; version: string; reasons: string[] };
    approvals: Approval[];
    clarifications: Clarification[];
    quality: {
      tests: Array<{ id: string; name: string; status: string; blocking: boolean; detail: string }>;
      blocking: boolean;
      reconciliation: Array<{ id: string; passed: boolean }>;
      exceptions: Array<{
        id: string;
        reconciliation_id: string;
        reason: string;
        status: 'requested' | 'approved' | 'rejected';
        requested_by: string;
        approved_by?: string;
      }>;
    };
  };
};
type AdapterResponse = { adapter: Adapter; sources: Source[] };

export default function ReviewPage({ params }: { params: Promise<{ adapterId: string }> }) {
  const { adapterId } = use(params);
  const [versions, setVersions] = useState<VersionsResponse | null>(null);
  const [workspace, setWorkspace] = useState<AdapterResponse | null>(null);
  const [filter, setFilter] = useState('all');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const load = async () => {
    const [versionData, adapterData] = await Promise.all([
      api<VersionsResponse>(`/api/v1/adapters/${adapterId}/versions`),
      api<AdapterResponse>(`/api/v1/adapters/${adapterId}`),
    ]);
    setVersions(versionData);
    setWorkspace(adapterData);
  };
  useEffect(() => {
    void load().catch((reason) =>
      setError(reason instanceof Error ? reason.message : 'Review unavailable.'),
    );
  }, [adapterId]);
  const changes = useMemo(
    () => versions?.review.changes.filter((item) => filter === 'all' || item.kind === filter) ?? [],
    [filter, versions],
  );
  async function action(path: string, body?: unknown, message = 'Saved.') {
    setBusy(true);
    setError('');
    try {
      await api(path, { method: 'POST', ...(body ? { body: JSON.stringify(body) } : {}) });
      setNotice(message);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  }
  async function createQuestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await action(
      `/api/v1/contracts/${versions!.review.draftId}/clarifications`,
      {
        question: form.get('question'),
        reason: form.get('reason'),
        mappingRuleId: String(form.get('mappingRuleId') ?? '') || undefined,
        responseSchema: { type: form.get('responseType') },
        context: {},
        sensitivity: form.get('sensitivity'),
      },
      'Clarification added. Export it when the packet is ready.',
    );
    event.currentTarget.reset();
  }
  async function createException(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await action(
      `/api/v1/contracts/${versions!.review.draftId}/reconciliation-exceptions`,
      { reconciliationId: form.get('reconciliationId'), reason: form.get('reason') },
      'Version-scoped exception requested.',
    );
    event.currentTarget.reset();
  }
  async function startExecution(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const file = form.get('file');
    if (!(file instanceof File) || !file.size) return;
    const payload = new FormData();
    payload.set('file', file);
    try {
      const execution = await api<{ id: string }>(
        `/api/v1/contracts/${form.get('contractId')}/execute?format=${form.get('format')}&lineage=true`,
        { method: 'POST', body: payload, headers: { 'idempotency-key': crypto.randomUUID() } },
      );
      window.location.assign(`/executions/${execution.id}`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Execution could not start.');
    }
  }
  async function exportAdapter(contractId: string) {
    try {
      const result = await api<{ directory: string; files: string[] }>(
        `/api/v1/contracts/${contractId}/export`,
        { method: 'POST' },
      );
      setNotice(
        `Standalone adapter created at ${result.directory} (${result.files.length} files).`,
      );
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Export failed.');
    }
  }
  if (!versions || !workspace)
    return (
      <main className="workspace-shell">
        <WorkspaceNav />
        <section className="workspace">
          <div className="state-panel">{error || 'Preparing publication review…'}</div>
        </section>
      </main>
    );
  const draftId = versions.review.draftId;
  const quality = versions.review.quality;
  const published = versions.versions.find((item) => item.status === 'published');
  const driftSource = workspace.sources.find(
    (item) => item.status === 'ready' && item.id !== published?.sourceArtifactId,
  );
  const passing = quality.tests.filter((item) => item.status === 'passed').length;
  return (
    <main className="workspace-shell">
      <WorkspaceNav />
      <section className="workspace governance-page">
        <header className="governance-hero">
          <div>
            <p className="breadcrumbs">
              <a href={`/adapters/${adapterId}/quality`}>Quality Workbench</a> / Review
            </p>
            <p className="eyebrow">Immutable contract boundary</p>
            <h1>Review & publish</h1>
            <p>
              Confirm the diff, quality evidence, clarifications, approval policy, and semantic
              impact.
            </p>
          </div>
          <div className={`release-badge ${quality.blocking ? 'blocked' : 'ready'}`}>
            <span>{quality.blocking ? 'Gate blocked' : 'Quality ready'}</span>
            <strong>{versions.review.recommendation.version}</strong>
            <small>{versions.review.recommendation.change} recommendation</small>
          </div>
        </header>
        {error && (
          <div className="inline-error" role="alert">
            {error}
            <button onClick={() => setError('')}>×</button>
          </div>
        )}
        {notice && (
          <div className="inline-success" role="status">
            {notice}
          </div>
        )}
        <section className="review-gates">
          <article>
            <span>Blocking tests</span>
            <strong>
              {passing}/{quality.tests.length}
            </strong>
            <small>
              {quality.tests.every((item) => !item.blocking || item.status === 'passed')
                ? 'passing'
                : 'attention required'}
            </small>
          </article>
          <article>
            <span>Reconciliations</span>
            <strong>
              {quality.reconciliation.filter((item) => item.passed).length}/
              {quality.reconciliation.length}
            </strong>
            <small>exact checks</small>
          </article>
          <article>
            <span>Approvals</span>
            <strong>
              {versions.review.approvals.filter((item) => item.decision === 'approved').length}
            </strong>
            <small>checksum-bound</small>
          </article>
          <article>
            <span>Open questions</span>
            <strong>
              {versions.review.clarifications.filter((item) => item.status === 'open').length}
            </strong>
            <small>must resolve</small>
          </article>
        </section>
        <div className="governance-grid">
          <section className="governance-card diff-card">
            <header>
              <div>
                <p className="eyebrow">Version impact</p>
                <h2>Visual contract diff</h2>
              </div>
              <code>{versions.review.draftChecksum.slice(0, 24)}…</code>
            </header>
            <nav className="diff-filters" aria-label="Diff filters">
              {[
                'all',
                'source_schema',
                'target_schema',
                'mapping',
                'transformation',
                'validation',
                'test',
                'approval',
                'metadata',
              ].map((item) => (
                <button
                  className={filter === item ? 'active' : ''}
                  onClick={() => setFilter(item)}
                  key={item}
                >
                  {item.replaceAll('_', ' ')}
                </button>
              ))}
            </nav>
            <div className="change-list">
              {changes.map((item) => (
                <article key={`${item.kind}:${item.path}`}>
                  <i className={item.breaking ? 'breaking' : 'compatible'}>
                    {item.breaking ? '!' : '+'}
                  </i>
                  <div>
                    <strong>{item.summary}</strong>
                    <code>{item.path}</code>
                  </div>
                  <span>{item.kind.replaceAll('_', ' ')}</span>
                </article>
              ))}
            </div>
          </section>
          <aside className="governance-card publish-card">
            <p className="eyebrow">Human confirmation</p>
            <h2>Publication controls</h2>
            <p>
              Recommendation:{' '}
              <strong>
                {versions.review.recommendation.change} → {versions.review.recommendation.version}
              </strong>
            </p>
            <button
              disabled={busy}
              className="secondary"
              onClick={() =>
                void action(
                  `/api/v1/contracts/${draftId}/request-approval`,
                  undefined,
                  'Review requested.',
                )
              }
            >
              Request approval
            </button>
            <button
              disabled={busy}
              className="secondary"
              onClick={() =>
                void action(
                  `/api/v1/contracts/${draftId}/approve`,
                  { decision: 'approved', comment: 'Reviewed in publication summary.' },
                  'Approval recorded against this checksum.',
                )
              }
            >
              Approve current checksum
            </button>
            <button
              disabled={busy}
              onClick={() =>
                void action(
                  `/api/v1/contracts/${draftId}/publish`,
                  {
                    semanticVersion: versions.review.recommendation.version,
                    confirmedChange: versions.review.recommendation.change,
                  },
                  `Published ${versions.review.recommendation.version}.`,
                )
              }
            >
              Publish {versions.review.recommendation.version}
            </button>
            <small>Server-side gates remain authoritative. Published rows cannot be edited.</small>
          </aside>
          <section className="governance-card">
            <header>
              <div>
                <p className="eyebrow">Evidence</p>
                <h2>Approvals</h2>
              </div>
              <span>{versions.review.approvals.length}</span>
            </header>
            <div className="evidence-list">
              {versions.review.approvals.map((item) => (
                <article key={item.id}>
                  <span
                    className={`status-pill ${item.decision === 'approved' ? 'ready' : 'blocked'}`}
                  >
                    {item.decision}
                  </span>
                  <div>
                    <strong>
                      {item.actorRole} · {item.actorId}
                    </strong>
                    <p>{item.comment || 'No comment'}</p>
                    <small>
                      {item.selfApproval
                        ? 'Self-approved · visibly marked'
                        : 'Independent approval'}{' '}
                      · {new Date(item.createdAt).toLocaleString()}
                    </small>
                  </div>
                </article>
              ))}
            </div>
          </section>
          <section className="governance-card exception-card">
            <header>
              <div>
                <p className="eyebrow">Controlled variance</p>
                <h2>Reconciliation exceptions</h2>
              </div>
              <span>{quality.exceptions.length}</span>
            </header>
            <div className="evidence-list">
              {quality.exceptions.map((item) => (
                <article key={item.id}>
                  <span
                    className={`status-pill ${item.status === 'approved' ? 'ready' : item.status === 'rejected' ? 'blocked' : 'draft'}`}
                  >
                    {item.status}
                  </span>
                  <div>
                    <strong>{item.reconciliation_id}</strong>
                    <p>{item.reason}</p>
                    <small>
                      Requested by {item.requested_by}
                      {item.approved_by ? ` · decided by ${item.approved_by}` : ''}
                    </small>
                  </div>
                  {item.status === 'requested' && (
                    <button
                      className="secondary"
                      disabled={busy}
                      onClick={() =>
                        void action(
                          `/api/v1/contracts/${draftId}/reconciliation-exceptions/${item.id}/approve`,
                          { decision: 'approved', comment: 'Reviewed in publication summary.' },
                          'Exception approved for this version only.',
                        )
                      }
                    >
                      Approve
                    </button>
                  )}
                </article>
              ))}
            </div>
            {quality.reconciliation.some((item) => !item.passed) && (
              <form className="exception-form" onSubmit={(event) => void createException(event)}>
                <label>
                  Failed check
                  <select name="reconciliationId">
                    {quality.reconciliation
                      .filter((item) => !item.passed)
                      .map((item) => (
                        <option key={item.id}>{item.id}</option>
                      ))}
                  </select>
                </label>
                <label>
                  Required reason
                  <input name="reason" required minLength={3} />
                </label>
                <button disabled={busy}>Request exception</button>
              </form>
            )}
          </section>
          <section className="governance-card clarification-card">
            <header>
              <div>
                <p className="eyebrow">Partner questions</p>
                <h2>Clarifications</h2>
              </div>
              <a
                href={`${API_URL}/api/v1/contracts/${draftId}/clarifications/export?format=html`}
                target="_blank"
              >
                Export offline HTML ↗
              </a>
            </header>
            <div className="evidence-list">
              {versions.review.clarifications.map((item) => (
                <article key={item.id}>
                  <span className={`status-pill ${item.status === 'answered' ? 'ready' : 'draft'}`}>
                    {item.status}
                  </span>
                  <div>
                    <strong>{item.question}</strong>
                    <p>{item.reason}</p>
                    {item.status === 'answered' && (
                      <small>
                        {item.answeredByLabel}: {JSON.stringify(item.answer)}
                      </small>
                    )}
                  </div>
                </article>
              ))}
            </div>
            <form className="compact-question" onSubmit={(event) => void createQuestion(event)}>
              <label>
                Question
                <input name="question" required />
              </label>
              <label>
                Why it matters
                <input name="reason" required />
              </label>
              <label>
                Mapping ID
                <input name="mappingRuleId" />
              </label>
              <label>
                Response
                <select name="responseType">
                  <option>string</option>
                  <option>number</option>
                  <option>boolean</option>
                </select>
              </label>
              <label>
                Sensitivity
                <select name="sensitivity">
                  <option>internal</option>
                  <option>public</option>
                  <option>restricted</option>
                </select>
              </label>
              <button disabled={busy}>Add question</button>
            </form>
          </section>
          <section className="governance-card versions-card">
            <header>
              <div>
                <p className="eyebrow">History</p>
                <h2>Versions</h2>
              </div>
              <span>{versions.versions.length}</span>
            </header>
            <div className="version-list">
              {versions.versions.map((item) => (
                <article key={item.id}>
                  <i className={item.status} />
                  <div>
                    <strong>{item.semanticVersion ?? 'Active draft'}</strong>
                    <p>
                      {item.status} · {item.checksum?.slice(0, 18) ?? 'mutable'}
                    </p>
                  </div>
                  <time>{new Date(item.publishedAt ?? item.createdAt).toLocaleDateString()}</time>
                </article>
              ))}
            </div>
            {published && driftSource && (
              <button
                className="secondary"
                disabled={busy}
                onClick={() =>
                  void action(
                    `/api/v1/contracts/${published.id}/drift`,
                    { sourceArtifactId: driftSource.id },
                    `Drift analysed against ${driftSource.filename}; a new draft was created.`,
                  )
                }
              >
                Detect drift from {driftSource.filename}
              </button>
            )}
            {published && (
              <div className="execution-launch">
                <form onSubmit={(event) => void startExecution(event)}>
                  <input type="hidden" name="contractId" value={published.id} />
                  <label>
                    Run input
                    <input
                      name="file"
                      type="file"
                      accept=".csv,.tsv,.xlsx,.json,.ndjson"
                      required
                    />
                  </label>
                  <label>
                    Output
                    <select name="format">
                      <option>json</option>
                      <option>ndjson</option>
                      <option>csv</option>
                    </select>
                  </label>
                  <button>Start production run</button>
                </form>
                <button className="secondary" onClick={() => void exportAdapter(published.id)}>
                  Export standalone adapter
                </button>
              </div>
            )}
          </section>
        </div>
      </section>
    </main>
  );
}
