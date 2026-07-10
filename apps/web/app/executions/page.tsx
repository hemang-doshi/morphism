'use client';
import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { WorkspaceNav } from '../workspace-nav';
type Execution = {
  id: string;
  contractVersionId: string;
  status: string;
  production: boolean;
  outputFormat: string;
  inputFilename: string;
  acceptedRows: number;
  rejectedRows: number;
  progress: number;
  createdAt: string;
};
export default function ExecutionsPage() {
  const [items, setItems] = useState<Execution[]>([]);
  const [error, setError] = useState('');
  const load = () => api<Execution[]>('/api/v1/executions').then(setItems);
  useEffect(() => {
    void load().catch((reason) =>
      setError(reason instanceof Error ? reason.message : 'Executions unavailable.'),
    );
    const timer = setInterval(() => void load().catch(() => {}), 1500);
    return () => clearInterval(timer);
  }, []);
  return (
    <main className="workspace-shell">
      <WorkspaceNav active="executions" />
      <section className="workspace governance-page">
        <header className="governance-hero">
          <div>
            <p className="eyebrow">Local deterministic worker</p>
            <h1>Executions</h1>
            <p>
              Every run is pinned to one immutable contract or visibly marked as a non-production
              draft.
            </p>
          </div>
          <div className="release-badge ready">
            <span>Queue</span>
            <strong>
              {items.filter((item) => ['queued', 'running'].includes(item.status)).length}
            </strong>
            <small>active jobs</small>
          </div>
        </header>
        {error && <div className="inline-error">{error}</div>}
        {!items.length ? (
          <div className="state-panel">
            <strong>No executions yet</strong>
            <p>Publish a contract, then start a run from Review & Publish.</p>
            <a href="/dashboard">Open projects</a>
          </div>
        ) : (
          <section className="execution-list">
            {items.map((item) => (
              <a href={`/executions/${item.id}`} key={item.id}>
                <i className={item.status} />
                <div>
                  <strong>{item.inputFilename}</strong>
                  <p>
                    {item.production ? 'Production' : 'Non-production draft'} ·{' '}
                    {item.outputFormat.toUpperCase()} · {item.contractVersionId}
                  </p>
                </div>
                <div className="execution-counts">
                  <span>{item.acceptedRows} accepted</span>
                  <span>{item.rejectedRows} rejected</span>
                </div>
                <div className="execution-progress">
                  <span>{item.status}</span>
                  <progress value={item.progress} max="100" />
                </div>
                <time>{new Date(item.createdAt).toLocaleString()}</time>
              </a>
            ))}
          </section>
        )}
      </section>
    </main>
  );
}
