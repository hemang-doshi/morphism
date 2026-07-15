'use client';

import type { ExternalCallPreview } from '@morphism/domain';
import { ChevronDown, ChevronUp, ShieldAlert, ShieldCheck, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';

import { api } from '../lib/api';
import { Button } from '@/components/ui/button';
import { SettingsSectionNav } from '@/features/settings/settings-section-nav';
import { ExternalCallConfirmation } from '@/features/shared/components/external-call-confirmation';
import { ProductProviders } from '@/features/shell/product-providers';
import { ProductShell } from '@/features/shell/product-shell';

import { providerPayload, type ProviderKind } from './provider-form';
import styles from './settings-pages.module.css';

type Provider = {
  id: string;
  provider: ProviderKind;
  model: string;
  endpoint?: string;
  endpointHost: string;
  inputPricePerMillion?: number;
  outputPricePerMillion?: number;
  retentionWarning: string;
  secretStatus: 'session' | 'environment' | 'encrypted' | 'missing';
  runtimeMode: string;
  encryptedPersistenceAvailable: boolean;
  updatedAt: string;
};

const defaults: Record<ProviderKind, string> = {
  openai: 'gpt-5-mini',
  anthropic: 'claude-sonnet-4-5',
  gemini: 'gemini-3.5-flash',
  mistral: 'mistral-large-latest',
  openai_compatible: 'local-model',
};

export default function ProviderSettings() {
  const [providers, setProviders] = useState<Provider[]>([]);
  const [security, setSecurity] = useState({ mode: 'ephemeral', retentionAvailable: false });
  const [provider, setProvider] = useState<ProviderKind>('openai');
  const [advanced, setAdvanced] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [pendingTest, setPendingTest] = useState<{
    providerId: string;
    preview: ExternalCallPreview;
  } | null>(null);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');

  const load = () =>
    Promise.all([
      api<Provider[]>('/api/v1/ai/providers'),
      api<{ mode: string; retentionAvailable: boolean }>('/api/v1/security/status'),
    ]).then(([items, status]) => {
      setProviders(items);
      setSecurity(status);
      setLoadState('ready');
    });

  useEffect(() => {
    void load().catch((reason) => {
      setLoadState('error');
      setError(reason instanceof Error ? reason.message : 'Settings unavailable.');
    });
  }, []);

  async function retryLoad() {
    setLoadState('loading');
    setError('');
    try {
      await load();
    } catch (reason) {
      setLoadState('error');
      setError(reason instanceof Error ? reason.message : 'Settings unavailable.');
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setBusy(true);
    setError('');
    setNotice('');
    const payload = providerPayload(provider, new FormData(formElement));
    try {
      await api('/api/v1/ai/providers', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      formElement.reset();
      setNotice('Provider saved. The API key will never be returned to this browser.');
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Provider could not be saved.');
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await api(`/api/v1/ai/providers/${id}`, { method: 'DELETE' });
      setNotice('Provider removed.');
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Provider could not be removed.');
    } finally {
      setBusy(false);
    }
  }

  async function testConnection(id: string) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const preview = await api<ExternalCallPreview>(
        `/api/v1/ai/providers/${id}/test-preview`,
        { method: 'POST' },
      );
      setPendingTest({ providerId: id, preview });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Connection preview failed.');
    } finally {
      setBusy(false);
    }
  }

  async function confirmConnectionTest(confirmationToken: string) {
    if (!pendingTest) return;
    setBusy(true);
    setError('');
    try {
      await api(`/api/v1/ai/providers/${pendingTest.providerId}/test`, {
        method: 'POST',
        body: JSON.stringify({ confirmationToken }),
      });
      setPendingTest(null);
      setNotice('Connection validated. No Integration data was sent.');
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Connection test failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <ProductProviders>
      <ProductShell>
        <section className={styles.page}>
          <SettingsSectionNav current="providers" />
          <header className={styles.header}>
            <div className={styles.headerCopy}>
              <p className={styles.eyebrow}>Local control plane</p>
              <h1>AI provider settings</h1>
              <p>
                Bring your own key. Morphism sends nothing until you approve a per-request Privacy
                Preview.
              </p>
            </div>
            <div className={styles.headerActions}>
              <Button asChild variant="outline">
                <a href="/settings/privacy">Privacy &amp; AI history</a>
              </Button>
              <Button asChild variant="outline">
                <a href="/settings/portability">Portability &amp; support</a>
              </Button>
            </div>
          </header>

          {loadState === 'loading' ? (
            <section aria-busy="true" className={styles.loadingState}>
              <p role="status">Loading provider settings…</p>
            </section>
          ) : null}

          {error ? (
            <div className={styles.alert} role="alert">
              <span>{error}</span>
              {loadState === 'error' ? (
                <Button onClick={() => void retryLoad()} size="sm" type="button" variant="outline">
                  Retry loading settings
                </Button>
              ) : (
                <Button
                  aria-label="Dismiss error"
                  className={styles.alertDismiss}
                  onClick={() => setError('')}
                  size="icon-xs"
                  type="button"
                  variant="ghost"
                >
                  <X aria-hidden="true" />
                </Button>
              )}
            </div>
          ) : null}
          {notice ? (
            <p className={styles.notice} role="status">
              {notice}
            </p>
          ) : null}

          {loadState === 'ready' ? (
            <>
          {pendingTest ? (
            <ExternalCallConfirmation
              confirmLabel="Send verification request"
              onCancel={() => setPendingTest(null)}
              onConfirm={(confirmationToken) => void confirmConnectionTest(confirmationToken)}
              pending={busy}
              preview={pendingTest.preview}
            />
          ) : null}

          <section
            className={`${styles.banner} ${
              security.retentionAvailable ? styles.bannerSecure : styles.bannerWarning
            }`}
          >
            {security.retentionAvailable ? (
              <ShieldCheck aria-hidden="true" />
            ) : (
              <ShieldAlert aria-hidden="true" />
            )}
            <div>
              <strong>
                {security.retentionAvailable
                  ? 'Encrypted persistence available'
                  : 'Ephemeral key mode'}
              </strong>
              <p>
                {security.retentionAvailable
                  ? 'MORPHISM_MASTER_KEY is configured. You may encrypt provider keys at rest.'
                  : 'No MORPHISM_MASTER_KEY is configured. Provider keys remain in server memory and do not survive restart.'}
              </p>
            </div>
          </section>

          <div className={styles.grid}>
            <form className={styles.card} onSubmit={(event) => void save(event)}>
              <div className={styles.cardTitle}>
                <p className={styles.eyebrow}>Add configuration</p>
                <h2>Provider boundary</h2>
              </div>

              <label className={styles.field}>
                Provider
                <select
                  className={styles.control}
                  value={provider}
                  onChange={(event) => setProvider(event.target.value as ProviderKind)}
                >
                  {Object.keys(defaults).map((item) => (
                    <option value={item} key={item}>
                      {item.replaceAll('_', ' ')}
                    </option>
                  ))}
                </select>
              </label>

              <label className={styles.field}>
                Model
                <input
                  autoComplete="off"
                  className={styles.control}
                  defaultValue={defaults[provider]}
                  key={provider}
                  name="model"
                  required
                />
              </label>

              {provider === 'openai_compatible' ? (
                <>
                  <label className={styles.field}>
                    Exact base URL
                    <input
                      className={styles.control}
                      name="endpoint"
                      placeholder="http://127.0.0.1:11434/v1"
                      required
                      type="url"
                    />
                  </label>
                  <label className={styles.checkRow}>
                    <input name="customEndpointAcknowledged" required type="checkbox" />
                    <span>
                      I trust this exact endpoint. Remote endpoints must use HTTPS; private-network
                      targets are blocked.
                    </span>
                  </label>
                </>
              ) : null}

              <label className={styles.field}>
                API key
                <input
                  autoComplete="new-password"
                  className={styles.control}
                  name="apiKey"
                  placeholder="Submitted once to the local API"
                  required
                  type="password"
                />
              </label>

              <label className={styles.checkRow}>
                <input
                  disabled={!security.retentionAvailable}
                  name="persistSecret"
                  type="checkbox"
                />
                <span>
                  Encrypt and persist this key
                  {security.retentionAvailable ? '' : ' (master key required)'}
                </span>
              </label>

              <label className={`${styles.checkRow} ${styles.consent}`}>
                <input name="privacyAcknowledged" required type="checkbox" />
                <span>
                  I understand schema metadata and masked samples may be sent only after I approve
                  each Privacy Preview.
                </span>
              </label>

              <Button
                aria-controls="provider-advanced-settings"
                aria-expanded={advanced}
                className={styles.disclosureButton}
                onClick={() => setAdvanced((value) => !value)}
                type="button"
                variant="ghost"
              >
                Advanced settings
                {advanced ? (
                  <ChevronUp aria-hidden="true" data-icon="inline-end" />
                ) : (
                  <ChevronDown aria-hidden="true" data-icon="inline-end" />
                )}
              </Button>

              {advanced ? (
                <div className={styles.advancedGrid} id="provider-advanced-settings">
                  <label className={styles.field}>
                    Input $ / 1M tokens
                    <input
                      className={styles.control}
                      min="0"
                      name="inputPricePerMillion"
                      step="0.0001"
                      type="number"
                    />
                  </label>
                  <label className={styles.field}>
                    Output $ / 1M tokens
                    <input
                      className={styles.control}
                      min="0"
                      name="outputPricePerMillion"
                      step="0.0001"
                      type="number"
                    />
                  </label>
                  <label className={styles.field}>
                    Organisation ID
                    <input className={styles.control} name="organisationId" />
                  </label>
                  <label className={styles.field}>
                    Provider project ID
                    <input className={styles.control} name="projectId" />
                  </label>
                </div>
              ) : null}

              <label className={styles.field}>
                Provider retention warning
                <textarea
                  className={`${styles.control} ${styles.textarea}`}
                  defaultValue="Review the configured provider retention policy before sending."
                  name="retentionWarning"
                  required
                />
              </label>

              <Button disabled={busy} type="submit">
                {busy ? 'Saving securely…' : 'Save provider'}
              </Button>
            </form>

            <section className={styles.providerList}>
              <div className={styles.cardTitle}>
                <p className={styles.eyebrow}>Configured boundaries</p>
                <h2>
                  {providers.length
                    ? `${providers.length} provider${providers.length === 1 ? '' : 's'}`
                    : 'No provider configured'}
                </h2>
              </div>

              {providers.length ? (
                providers.map((item) => (
                  <article className={styles.providerCard} key={item.id}>
                    <header className={styles.providerHeader}>
                      <div className={styles.providerIdentity}>
                        <strong>{item.provider.replaceAll('_', ' ')}</strong>
                        <span>{item.model}</span>
                      </div>
                      <span
                        className={`${styles.status} ${
                          item.secretStatus === 'missing' ? styles.statusMissing : ''
                        }`}
                      >
                        {item.secretStatus}
                      </span>
                    </header>
                    <dl className={styles.definitionList}>
                      <div>
                        <dt>Host</dt>
                        <dd>{item.endpointHost}</dd>
                      </div>
                      <div>
                        <dt>Runtime</dt>
                        <dd>{item.runtimeMode}</dd>
                      </div>
                      <div>
                        <dt>Updated</dt>
                        <dd>{new Date(item.updatedAt).toLocaleString()}</dd>
                      </div>
                    </dl>
                    <p>{item.retentionWarning}</p>
                    <footer className={styles.providerFooter}>
                      <span>Testing checks model capability and sends no Integration data.</span>
                      <span className={styles.providerActions}>
                        <Button
                          disabled={busy}
                          onClick={() => void testConnection(item.id)}
                          size="sm"
                          type="button"
                          variant="outline"
                        >
                          Test connection
                        </Button>
                        <Button
                          disabled={busy}
                          onClick={() => void remove(item.id)}
                          size="sm"
                          type="button"
                          variant="destructive"
                        >
                          Remove
                        </Button>
                      </span>
                    </footer>
                  </article>
                ))
              ) : (
                <div className={styles.empty}>
                  <p>
                    A verified BYOK provider is required to create or rebuild an Integration. Add a
                    provider here, then verify the exact external request before any schema context
                    is sent.
                  </p>
                </div>
              )}
            </section>
          </div>
            </>
          ) : null}
        </section>
      </ProductShell>
    </ProductProviders>
  );
}
