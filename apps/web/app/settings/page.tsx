'use client';

import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type { ExternalCallPreview } from '@morphism/domain';
import { api } from '../lib/api';
import { ProductProviders } from '@/features/shell/product-providers';
import { ProductShell } from '@/features/shell/product-shell';
import { SettingsSectionNav } from '@/features/settings/settings-section-nav';
import { providerPayload, type ProviderKind } from './provider-form';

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
  const [pendingTest, setPendingTest] = useState<{ providerId: string; preview: ExternalCallPreview } | null>(null);
  const load = () =>
    Promise.all([
      api<Provider[]>('/api/v1/ai/providers'),
      api<{ mode: string; retentionAvailable: boolean }>('/api/v1/security/status'),
    ]).then(([items, status]) => {
      setProviders(items);
      setSecurity(status);
    });
  useEffect(() => {
    void load().catch((reason) =>
      setError(reason instanceof Error ? reason.message : 'Settings unavailable.'),
    );
  }, []);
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
    await api(`/api/v1/ai/providers/${id}`, { method: 'DELETE' });
    await load();
  }
  async function testConnection(id: string) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const preview = await api<ExternalCallPreview>(`/api/v1/ai/providers/${id}/test-preview`, { method: 'POST' });
      setPendingTest({ providerId: id, preview });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Connection preview failed.');
    } finally {
      setBusy(false);
    }
  }
  async function confirmConnectionTest() {
    if (!pendingTest) return;
    setBusy(true);
    setError('');
    try {
      await api(`/api/v1/ai/providers/${pendingTest.providerId}/test`, {
        method: 'POST',
        body: JSON.stringify({ confirmationToken: pendingTest.preview.confirmationToken }),
      });
      setPendingTest(null);
      setNotice('Connection validated. No project data was sent.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Connection test failed.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <ProductProviders>
      <ProductShell>
      <section className="workspace control-page">
        <SettingsSectionNav current="providers" />
        <header className="workspace-header">
          <div>
            <p className="eyebrow">Local control plane</p>
            <h1>AI provider settings</h1>
            <p>
              Bring your own key. Morphism sends nothing until you approve a per-request Privacy
              Preview.
            </p>
          </div>
          <div className="actions">
            <a className="button secondary" href="/privacy">
              Privacy &amp; AI history
            </a>
            <a className="button secondary" href="/settings/portability">
              Portability &amp; support
            </a>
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
        {pendingTest ? (
          <div className="modal-backdrop" role="presentation">
            <section className="modal" role="dialog" aria-modal="true" aria-labelledby="provider-test-confirmation">
              <header><div><p className="eyebrow">Explicit external request</p><h2 id="provider-test-confirmation">Confirm provider connection test</h2></div></header>
              <dl>
                <div><dt>Environment</dt><dd>{pendingTest.preview.environment}</dd></div>
                <div><dt>Method</dt><dd>{pendingTest.preview.method}</dd></div>
                <div><dt>Endpoint</dt><dd>{pendingTest.preview.endpoint}</dd></div>
                <div><dt>Credential</dt><dd>{pendingTest.preview.credentialLabel} · {pendingTest.preview.credentialStorage}</dd></div>
                <div><dt>Payload</dt><dd><code>{JSON.stringify(pendingTest.preview.payload)}</code></dd></div>
                <div><dt>Side effect</dt><dd>{pendingTest.preview.sideEffect}</dd></div>
              </dl>
              <footer className="actions"><button className="button secondary" onClick={() => setPendingTest(null)}>Cancel</button><button className="button primary" disabled={busy} onClick={() => void confirmConnectionTest()}>Send verification request</button></footer>
            </section>
          </div>
        ) : null}
        <section className="security-banner">
          <span className={security.retentionAvailable ? 'secure-dot' : 'warning-dot'} />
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
        <div className="control-grid">
          <form className="settings-card" onSubmit={(event) => void save(event)}>
            <div>
              <p className="eyebrow">Add configuration</p>
              <h2>Provider boundary</h2>
            </div>
            <label>
              Provider
              <select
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
            <label>
              Model
              <input
                name="model"
                required
                defaultValue={defaults[provider]}
                key={provider}
                autoComplete="off"
              />
            </label>
            {provider === 'openai_compatible' && (
              <>
                <label>
                  Exact base URL
                  <input
                    name="endpoint"
                    type="url"
                    required
                    placeholder="http://127.0.0.1:11434/v1"
                  />
                </label>
                <label className="check-row">
                  <input name="customEndpointAcknowledged" type="checkbox" required /> I trust this
                  exact endpoint. Remote endpoints must use HTTPS; private-network targets are
                  blocked.
                </label>
              </>
            )}
            <label>
              API key
              <input
                name="apiKey"
                type="password"
                required
                autoComplete="new-password"
                placeholder="Submitted once to the local API"
              />
            </label>
            <label className="check-row">
              <input name="persistSecret" type="checkbox" disabled={!security.retentionAvailable} />{' '}
              Encrypt and persist this key{' '}
              {security.retentionAvailable ? '' : '(master key required)'}
            </label>
            <label className="check-row consent">
              <input name="privacyAcknowledged" type="checkbox" required /> I understand schema
              metadata and masked samples may be sent only after I approve each Privacy Preview.
            </label>
            <button
              type="button"
              className="text-button"
              onClick={() => setAdvanced((value) => !value)}
              aria-expanded={advanced}
            >
              Advanced {advanced ? '−' : '+'}
            </button>
            {advanced && (
              <div className="advanced-grid">
                <label>
                  Input $ / 1M tokens
                  <input name="inputPricePerMillion" type="number" min="0" step="0.0001" />
                </label>
                <label>
                  Output $ / 1M tokens
                  <input name="outputPricePerMillion" type="number" min="0" step="0.0001" />
                </label>
                <label>
                  Organisation ID
                  <input name="organisationId" />
                </label>
                <label>
                  Project ID
                  <input name="projectId" />
                </label>
              </div>
            )}
            <label>
              Provider retention warning
              <textarea
                name="retentionWarning"
                required
                defaultValue="Review the configured provider retention policy before sending."
              />
            </label>
            <button className="button primary" disabled={busy}>
              {busy ? 'Saving securely…' : 'Save provider'}
            </button>
          </form>
          <section className="settings-card provider-list">
            <div>
              <p className="eyebrow">Configured boundaries</p>
              <h2>
                {providers.length
                  ? `${providers.length} provider${providers.length === 1 ? '' : 's'}`
                  : 'No provider configured'}
              </h2>
            </div>
            {providers.length ? (
              providers.map((item) => (
                <article key={item.id}>
                  <header>
                    <div>
                      <strong>{item.provider.replaceAll('_', ' ')}</strong>
                      <span>{item.model}</span>
                    </div>
                    <i className={`secret-status ${item.secretStatus}`}>{item.secretStatus}</i>
                  </header>
                  <dl>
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
                  <footer>
                    <span>Testing discovers model capability and sends no project data.</span>
                    <span className="provider-actions">
                      <button
                        disabled={busy}
                        className="text-button"
                        onClick={() => void testConnection(item.id)}
                      >
                        Test connection
                      </button>
                      <button className="danger-link" onClick={() => void remove(item.id)}>
                        Remove
                      </button>
                    </span>
                  </footer>
                </article>
              ))
            ) : (
              <div className="empty-control">
                <p>
                  A verified BYOK provider is required to create or rebuild an Integration. Add a
                  provider here, then verify the exact external request before any schema context is
                  sent.
                </p>
              </div>
            )}
          </section>
        </div>
      </section>
      </ProductShell>
    </ProductProviders>
  );
}
