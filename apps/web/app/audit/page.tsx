'use client';

import { useEffect, useMemo, useState } from 'react';

import { API_URL, api } from '../lib/api';
import { WorkspaceNav } from '../workspace-nav';

type Event = {
  id: string;
  actorId: string;
  action: string;
  subjectType: string;
  subjectId: string;
  metadata: unknown;
  eventHash: string;
  createdAt: string;
};

export default function AuditPage() {
  const [data, setData] = useState<{ events: Event[]; chainValid: boolean } | null>(null);
  const [filter, setFilter] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    void api<{ events: Event[]; chainValid: boolean }>('/api/v1/audit?limit=500')
      .then(setData)
      .catch((reason) => setError(reason instanceof Error ? reason.message : 'Audit unavailable.'));
  }, []);
  const events = useMemo(
    () =>
      data?.events.filter(
        (item) => !filter || item.action.includes(filter) || item.subjectId.includes(filter),
      ) ?? [],
    [data, filter],
  );
  return (
    <main className="workspace-shell">
      <WorkspaceNav active="audit" />
      <section className="workspace governance-page">
        <header className="governance-hero">
          <div>
            <p className="eyebrow">Append-only local evidence</p>
            <h1>Audit timeline</h1>
            <p>References, hashes, and masked summaries—never raw row values by default.</p>
          </div>
          <div className={`release-badge ${data?.chainValid ? 'ready' : 'blocked'}`}>
            <span>Hash chain</span>
            <strong>{data?.chainValid ? 'Valid' : 'Check'}</strong>
            <small>{data?.events.length ?? 0} events loaded</small>
          </div>
        </header>
        {error && <div className="inline-error">{error}</div>}
        <section className="audit-toolbar">
          <input
            aria-label="Filter audit events"
            placeholder="Filter action or subject…"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          />
          <a className="button secondary" href={`${API_URL}/api/v1/audit?format=csv&limit=500`}>
            Export CSV
          </a>
          <a className="button secondary" href={`${API_URL}/api/v1/audit?format=json&limit=500`}>
            Export JSON
          </a>
        </section>
        <section className="audit-timeline">
          {events.map((item) => (
            <article key={item.id}>
              <i />
              <time>{new Date(item.createdAt).toLocaleString()}</time>
              <div>
                <strong>{item.action}</strong>
                <p>
                  {item.subjectType} · {item.subjectId}
                </p>
                <code>{JSON.stringify(item.metadata)}</code>
              </div>
              <span>{item.actorId}</span>
            </article>
          ))}
        </section>
      </section>
    </main>
  );
}
