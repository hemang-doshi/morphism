'use client';

import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { ProductProviders } from '@/features/shell/product-providers';
import { ProductShell } from '@/features/shell/product-shell';
import { SettingsSectionNav } from '@/features/settings/settings-section-nav';

type Call = {
  id: string;
  provider_config_id: string;
  task: string;
  status: string;
  token_estimate: number;
  cost_estimate: number | null;
  created_at: string;
  metadata: {
    endpointHost?: string;
    fieldCount?: number;
    excludedCount?: number;
    rawValuesIncluded?: boolean;
    proposalCount?: number;
  };
};
type Provider = {
  id: string;
  provider: string;
  model: string;
  endpointHost: string;
  secretStatus: string;
};

export default function PrivacyConsole() {
  const [calls, setCalls] = useState<Call[]>([]);
  const [providers, setProviders] = useState<Provider[]>([]);
  const [security, setSecurity] = useState({
    mode: 'ephemeral',
    retentionAvailable: false,
    rawPersistenceDefault: false,
  });
  const [error, setError] = useState('');
  const load = () =>
    Promise.all([
      api<Call[]>('/api/v1/ai/calls'),
      api<Provider[]>('/api/v1/ai/providers'),
      api<typeof security>('/api/v1/security/status'),
    ]).then(([history, configs, status]) => {
      setCalls(history);
      setProviders(configs);
      setSecurity(status);
    });
  useEffect(() => {
    void load().catch((reason) =>
      setError(reason instanceof Error ? reason.message : 'Privacy Console unavailable.'),
    );
  }, []);
  async function clearHistory() {
    await api('/api/v1/ai/calls', {
      method: 'DELETE',
      body: JSON.stringify({ confirmation: 'DELETE AI HISTORY' }),
    });
    await load();
  }
  return (
    <ProductProviders>
      <ProductShell>
      <section className="workspace control-page">
        <SettingsSectionNav current="privacy" />
        <header className="workspace-header">
          <div>
            <p className="eyebrow">Data boundaries</p>
            <h1>Privacy</h1>
            <p>
              Inspect external model-call metadata and local retention posture. Prompts, responses,
              and provider keys are not shown here.
            </p>
          </div>
        </header>
        {error && (
          <div className="inline-error" role="alert">
            {error}
          </div>
        )}
        <section className="privacy-metrics">
          <article>
            <span>Security mode</span>
            <strong>{security.mode}</strong>
            <small>
              {security.retentionAvailable
                ? 'AES-256-GCM persistence available'
                : 'session secrets are memory-only'}
            </small>
          </article>
          <article>
            <span>Active providers</span>
            <strong>{providers.length}</strong>
            <small>
              {providers.map((item) => `${item.provider} · ${item.secretStatus}`).join(', ') ||
                'none configured'}
            </small>
          </article>
          <article>
            <span>External AI calls</span>
            <strong>{calls.length}</strong>
            <small>metadata ledger; raw prompts disabled</small>
          </article>
          <article>
            <span>Raw-file default</span>
            <strong>{security.rawPersistenceDefault ? 'retained' : 'delete'}</strong>
            <small>uploads are removed after profiling</small>
          </article>
        </section>
        <section className="privacy-ledger">
          <header>
            <div>
              <p className="eyebrow">External transmission ledger</p>
              <h2>AI call history</h2>
            </div>
            <button
              className="danger-link"
              disabled={!calls.length}
              onClick={() => void clearHistory()}
            >
              Delete AI history
            </button>
          </header>
          {calls.length ? (
            <div className="ledger-table" role="table">
              <div className="ledger-head" role="row">
                <span>When / host</span>
                <span>Context</span>
                <span>Masking</span>
                <span>Status</span>
              </div>
              {calls.map((call) => (
                <div role="row" key={call.id}>
                  <span>
                    <strong>{new Date(call.created_at).toLocaleString()}</strong>
                    <small>{call.metadata.endpointHost ?? 'configured provider'}</small>
                  </span>
                  <span>
                    <strong>{call.metadata.fieldCount ?? '—'} fields sent</strong>
                    <small>
                      {call.metadata.excludedCount ?? 0} excluded · ~{call.token_estimate ?? 0}{' '}
                      tokens
                    </small>
                  </span>
                  <span>
                    <strong>
                      {call.metadata.rawValuesIncluded ? 'raw values' : 'masked only'}
                    </strong>
                    <small>prompt/response not retained</small>
                  </span>
                  <span>
                    <i className={`call-status ${call.status}`}>{call.status}</i>
                    <small>
                      {call.metadata.proposalCount === undefined
                        ? 'no proposal count'
                        : `${call.metadata.proposalCount} proposals`}
                    </small>
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-control">
              <p>
                No external AI calls recorded. Deterministic matching never leaves this machine.
              </p>
            </div>
          )}
        </section>
      </section>
      </ProductShell>
    </ProductProviders>
  );
}
