'use client';

import { useEffect, useState } from 'react';

import { api } from '../lib/api';
import { Button } from '@/components/ui/button';
import { SettingsSectionNav } from '@/features/settings/settings-section-nav';
import { ProductProviders } from '@/features/shell/product-providers';
import { ProductShell } from '@/features/shell/product-shell';

import styles from '../settings/settings-pages.module.css';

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
  const [busy, setBusy] = useState(false);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');

  const load = () =>
    Promise.all([
      api<Call[]>('/api/v1/ai/calls'),
      api<Provider[]>('/api/v1/ai/providers'),
      api<typeof security>('/api/v1/security/status'),
    ]).then(([history, configs, status]) => {
      setCalls(history);
      setProviders(configs);
      setSecurity(status);
      setLoadState('ready');
    });

  useEffect(() => {
    void load().catch((reason) => {
      setLoadState('error');
      setError(reason instanceof Error ? reason.message : 'Privacy settings unavailable.');
    });
  }, []);

  async function retryLoad() {
    setLoadState('loading');
    setError('');
    try {
      await load();
    } catch (reason) {
      setLoadState('error');
      setError(reason instanceof Error ? reason.message : 'Privacy settings unavailable.');
    }
  }

  async function clearHistory() {
    setBusy(true);
    setError('');
    try {
      await api('/api/v1/ai/calls', {
        method: 'DELETE',
        body: JSON.stringify({ confirmation: 'DELETE AI HISTORY' }),
      });
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'AI history could not be deleted.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <ProductProviders>
      <ProductShell>
        <section className={styles.page}>
          <SettingsSectionNav current="privacy" />
          <header className={styles.header}>
            <div className={styles.headerCopy}>
              <p className={styles.eyebrow}>Data boundaries</p>
              <h1>Privacy</h1>
              <p>
                Inspect external model-call metadata and local retention posture. Prompts,
                responses, and provider keys are never shown here.
              </p>
            </div>
          </header>

          {loadState === 'loading' ? (
            <section aria-busy="true" className={styles.loadingState}>
              <p role="status">Loading privacy settings…</p>
            </section>
          ) : null}

          {error ? (
            <p className={styles.alert} role="alert">
              <span>{error}</span>
              {loadState === 'error' ? (
                <Button onClick={() => void retryLoad()} size="sm" type="button" variant="outline">
                  Retry loading privacy settings
                </Button>
              ) : null}
            </p>
          ) : null}

          {loadState === 'ready' ? (
            <>
          <section aria-label="Privacy posture" className={styles.metrics}>
            <article className={styles.metric}>
              <span>Security mode</span>
              <strong>{security.mode}</strong>
              <small>
                {security.retentionAvailable
                  ? 'AES-256-GCM persistence available'
                  : 'Session secrets are memory-only'}
              </small>
            </article>
            <article className={styles.metric}>
              <span>Active providers</span>
              <strong>{providers.length}</strong>
              <small>
                {providers.map((item) => `${item.provider} · ${item.secretStatus}`).join(', ') ||
                  'None configured'}
              </small>
            </article>
            <article className={styles.metric}>
              <span>External AI calls</span>
              <strong>{calls.length}</strong>
              <small>Metadata ledger; raw prompts disabled</small>
            </article>
            <article className={styles.metric}>
              <span>Raw-file default</span>
              <strong>{security.rawPersistenceDefault ? 'retained' : 'delete'}</strong>
              <small>Uploads are removed after profiling</small>
            </article>
          </section>

          <section className={styles.ledger}>
            <header className={styles.ledgerHeader}>
              <div className={styles.cardTitle}>
                <p className={styles.eyebrow}>External transmission ledger</p>
                <h2>AI call history</h2>
              </div>
              <Button
                className={styles.dangerButton}
                disabled={!calls.length || busy}
                onClick={() => void clearHistory()}
                type="button"
                variant="destructive"
              >
                {busy ? 'Deleting history…' : 'Delete AI history'}
              </Button>
            </header>

            {calls.length ? (
              <div className={styles.tableWrapper}>
                <table className={styles.table}>
                  <caption className="sr-only">External AI call history</caption>
                  <thead>
                    <tr>
                      <th scope="col">When and host</th>
                      <th scope="col">Context</th>
                      <th scope="col">Masking</th>
                      <th scope="col">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {calls.map((call) => (
                      <tr key={call.id}>
                        <td>
                          <span className={styles.tableCell}>
                            <strong>{new Date(call.created_at).toLocaleString()}</strong>
                            <small>{call.metadata.endpointHost ?? 'Configured provider'}</small>
                          </span>
                        </td>
                        <td>
                          <span className={styles.tableCell}>
                            <strong>{call.metadata.fieldCount ?? 0} fields sent</strong>
                            <small>
                              {call.metadata.excludedCount ?? 0} excluded · approximately{' '}
                              {call.token_estimate ?? 0} tokens
                            </small>
                          </span>
                        </td>
                        <td>
                          <span className={styles.tableCell}>
                            <strong>
                              {call.metadata.rawValuesIncluded ? 'Raw values' : 'Masked only'}
                            </strong>
                            <small>Prompt and response not retained</small>
                          </span>
                        </td>
                        <td>
                          <span className={styles.tableCell}>
                            <span
                              className={`${styles.status} ${
                                call.status === 'failed' ? styles.statusFailed : ''
                              }`}
                            >
                              {call.status}
                            </span>
                            <small>
                              {call.metadata.proposalCount === undefined
                                ? 'No proposal count'
                                : `${call.metadata.proposalCount} proposals`}
                            </small>
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className={styles.empty}>
                <p>
                  No external AI calls recorded. Deterministic matching never leaves this machine.
                </p>
              </div>
            )}
          </section>
            </>
          ) : null}
        </section>
      </ProductShell>
    </ProductProviders>
  );
}
