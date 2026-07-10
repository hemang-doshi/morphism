'use client';
import { use, useEffect, useState, type FormEvent } from 'react';
import { API_URL, api } from '../../lib/api';
import { WorkspaceNav } from '../../workspace-nav';
type Execution = {
  id: string;
  contractVersionId: string;
  status: 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';
  production: boolean;
  outputFormat: string;
  inputFilename: string;
  inputChecksum: string | null;
  outputChecksum: string | null;
  acceptedRows: number;
  rejectedRows: number;
  progress: number;
  traceId: string;
  error: { message?: string } | null;
  outputPath: string | null;
  reportJsonPath: string | null;
  reportHtmlPath: string | null;
  lineagePath: string | null;
  rejectedPath: string | null;
};
export default function ExecutionDetail({ params }: { params: Promise<{ executionId: string }> }) {
  const { executionId } = use(params);
  const [item, setItem] = useState<Execution | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const load = () => api<Execution>(`/api/v1/executions/${executionId}`).then(setItem);
  useEffect(() => {
    void load().catch((reason) =>
      setError(reason instanceof Error ? reason.message : 'Execution unavailable.'),
    );
    const timer = setInterval(() => void load().catch(() => {}), 1000);
    return () => clearInterval(timer);
  }, [executionId]);
  async function cancel() {
    try {
      await api(`/api/v1/executions/${executionId}/cancel`, { method: 'POST' });
      setNotice('Cancellation requested.');
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Cancellation failed.');
    }
  }
  async function rerun(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      const next = await api<Execution>(`/api/v1/executions/${executionId}/rerun-failed`, {
        method: 'POST',
        body: JSON.stringify({
          contractVersionId: form.get('contractVersionId'),
          format: form.get('format'),
          lineage: true,
        }),
      });
      window.location.assign(`/executions/${next.id}`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Rerun failed.');
    }
  }
  if (!item)
    return (
      <main className="workspace-shell">
        <WorkspaceNav active="executions" />
        <section className="workspace">
          <div className="state-panel">{error || 'Loading execution…'}</div>
        </section>
      </main>
    );
  const base = `${API_URL}/api/v1/executions/${item.id}/artifacts`;
  return (
    <main className="workspace-shell">
      <WorkspaceNav active="executions" />
      <section className="workspace governance-page">
        <header className="governance-hero">
          <div>
            <p className="breadcrumbs">
              <a href="/executions">Executions</a> / {item.id}
            </p>
            <p className="eyebrow">
              {item.production ? 'Production contract' : 'Non-production draft'}
            </p>
            <h1>{item.inputFilename}</h1>
            <p>
              Trace {item.traceId} · Contract {item.contractVersionId}
            </p>
          </div>
          <div
            className={`release-badge ${item.status === 'completed' ? 'ready' : item.status === 'failed' ? 'blocked' : ''}`}
          >
            <span>Worker status</span>
            <strong>{item.status}</strong>
            <small>{item.progress}% complete</small>
          </div>
        </header>
        {error && (
          <div className="inline-error">
            {error}
            <button onClick={() => setError('')}>×</button>
          </div>
        )}
        {notice && <div className="inline-success">{notice}</div>}
        <section className="review-gates">
          <article>
            <span>Input rows</span>
            <strong>{item.acceptedRows + item.rejectedRows}</strong>
            <small>ordered source</small>
          </article>
          <article>
            <span>Accepted</span>
            <strong>{item.acceptedRows}</strong>
            <small>business output</small>
          </article>
          <article>
            <span>Rejected</span>
            <strong>{item.rejectedRows}</strong>
            <small>rerunnable evidence</small>
          </article>
          <article>
            <span>Format</span>
            <strong>{item.outputFormat}</strong>
            <small>{item.production ? 'production' : 'draft watermark'}</small>
          </article>
        </section>
        <div className="governance-grid">
          <section className="governance-card execution-detail-card">
            <p className="eyebrow">Integrity</p>
            <h2>Checksums & artifacts</h2>
            <dl>
              <div>
                <dt>Input</dt>
                <dd>
                  <code>{item.inputChecksum ?? 'pending'}</code>
                </dd>
              </div>
              <div>
                <dt>Output</dt>
                <dd>
                  <code>{item.outputChecksum ?? 'pending'}</code>
                </dd>
              </div>
            </dl>
            {item.error && (
              <div className="inline-error">{item.error.message ?? 'Execution failed.'}</div>
            )}
            <div className="artifact-actions">
              {item.outputPath && (
                <a className="button secondary" href={`${base}/output`}>
                  Output
                </a>
              )}
              {item.reportJsonPath && (
                <a className="button secondary" href={`${base}/report`}>
                  JSON report
                </a>
              )}
              {item.reportHtmlPath && (
                <a className="button secondary" href={`${base}/html`} target="_blank">
                  HTML report
                </a>
              )}
              {item.lineagePath && (
                <a className="button secondary" href={`${base}/lineage`}>
                  Lineage
                </a>
              )}
              {item.rejectedPath && (
                <a className="button secondary" href={`${base}/rejected`}>
                  Rejected rows
                </a>
              )}
            </div>
            {['queued', 'running'].includes(item.status) && (
              <button onClick={() => void cancel()}>Cancel execution</button>
            )}
          </section>
          <aside className="governance-card">
            <p className="eyebrow">Failed-row recovery</p>
            <h2>Rerun with another contract</h2>
            <p>Only rejected input rows are queued. Draft output remains non-production.</p>
            <form className="settings-card" onSubmit={(event) => void rerun(event)}>
              <label>
                Contract version ID
                <input name="contractVersionId" defaultValue={item.contractVersionId} required />
              </label>
              <label>
                Output format
                <select name="format" defaultValue={item.outputFormat}>
                  <option>json</option>
                  <option>ndjson</option>
                  <option>csv</option>
                </select>
              </label>
              <button disabled={!item.rejectedPath}>Rerun failed rows</button>
            </form>
          </aside>
        </div>
      </section>
    </main>
  );
}
