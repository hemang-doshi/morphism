'use client';

import { Check, ChevronRight, KeyRound, LockKeyhole, Server, ShieldCheck, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { ExternalCallPreview } from '@morphism/domain';

import {
  providerOnboardingApi,
  type ConfiguredProvider,
  type ProviderVerification,
  type SecurityStatus,
} from '../api/providers';
import {
  providerOptions,
  type ProviderConfigurationPayload,
  type ProviderKind,
} from '../model/provider';
import styles from './provider-onboarding.module.css';

export type ProviderOnboardingClient = {
  getSecurityStatus: () => Promise<SecurityStatus>;
  saveProvider: (payload: ProviderConfigurationPayload) => Promise<ConfiguredProvider>;
  previewProviderTest: (providerId: string) => Promise<ExternalCallPreview>;
  verifyProvider: (providerId: string, confirmationToken: string) => Promise<ProviderVerification>;
};

export function ProviderOnboarding({
  client = providerOnboardingApi,
}: {
  client?: ProviderOnboardingClient;
}) {
  const [provider, setProvider] = useState<ProviderKind>('openai');
  const selectedOption = useMemo(
    () => providerOptions.find((item) => item.id === provider) ?? providerOptions[0],
    [provider],
  );
  const [model, setModel] = useState<string>(selectedOption.model);
  const [security, setSecurity] = useState<SecurityStatus>({
    mode: 'ephemeral',
    retentionAvailable: false,
  });
  const [advanced, setAdvanced] = useState(false);
  const [busy, setBusy] = useState(false);
  const [configured, setConfigured] = useState<ConfiguredProvider | null>(null);
  const [callPreview, setCallPreview] = useState<ExternalCallPreview | null>(null);
  const [verified, setVerified] = useState(false);
  const [error, setError] = useState('');
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    let active = true;
    void client
      .getSecurityStatus()
      .then((value) => {
        if (active) setSecurity(value);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [client]);

  function selectProvider(value: ProviderKind) {
    const option = providerOptions.find((item) => item.id === value) ?? providerOptions[0];
    setProvider(value);
    setModel(option.model);
    setConfigured(null);
    setCallPreview(null);
    setVerified(false);
    setError('');
  }

  async function connect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      const payload: ProviderConfigurationPayload = {
        provider,
        model: String(data.get('model') ?? '').trim(),
        apiKey: String(data.get('apiKey') ?? ''),
        ...(provider === 'openai_compatible'
          ? {
              endpoint: String(data.get('endpoint') ?? '').trim(),
              customEndpointAcknowledged: data.get('customEndpointAcknowledged') === 'on',
            }
          : {}),
        persistSecret: data.get('persistSecret') === 'on',
        privacyAcknowledged: true,
        retentionWarning: 'Review the configured provider retention policy before sending.',
      };
      const result = await client.saveProvider(payload);
      setConfigured(result);
      const preview = await client.previewProviderTest(result.id);
      setCallPreview(preview);
      const keyField = formRef.current?.querySelector<HTMLInputElement>('input[name="apiKey"]');
      if (keyField) keyField.value = '';
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Provider could not be connected.');
    } finally {
      setBusy(false);
    }
  }

  async function verify() {
    if (!configured || !callPreview) return;
    setBusy(true);
    setError('');
    try {
      const result = await client.verifyProvider(configured.id, callPreview.confirmationToken);
      if (!result.ok && !result.structuredAnalysisSupported) {
        throw new Error('This model did not return the required structured analysis response.');
      }
      setVerified(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Compatibility verification failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className={styles.page}>
      <div className={styles.progress} aria-label="Onboarding progress">
        <span className={styles.active}>Provider</span><i /><span>Integration</span><i /><span>Build</span>
      </div>
      <section className={styles.shell} aria-labelledby="provider-title">
        <header className={styles.header}>
          <span className={styles.icon}><Sparkles aria-hidden="true" /></span>
          <p>Morphism setup</p>
          <h1 id="provider-title">Choose your AI provider</h1>
          <p className={styles.intro}>
            Morphism uses your provider to resolve semantic ambiguity. You control the model,
            billing, and data relationship.
          </p>
        </header>

        <fieldset className={styles.providerGrid}>
          <legend className="sr-only">Supported AI providers</legend>
          {providerOptions.map((option) => (
            <label key={option.id} className={provider === option.id ? styles.selectedProvider : styles.providerCard}>
              <input
                type="radio"
                name="provider-choice"
                value={option.id}
                aria-label={option.name}
                checked={provider === option.id}
                onChange={() => selectProvider(option.id)}
              />
              <span><strong>{option.name}</strong><small>{option.note}</small></span>
              <Check aria-hidden="true" size={16} />
            </label>
          ))}
        </fieldset>

        {!verified ? (
          <div className={styles.configurationGrid}>
            <form ref={formRef} className={styles.form} onSubmit={(event) => void connect(event)}>
              <div className={styles.formHeading}>
                <div><KeyRound aria-hidden="true" size={17} /><strong>{selectedOption.name}</strong></div>
                <span>{security.retentionAvailable ? 'Encrypted storage available' : 'Session-only key'}</span>
              </div>
              <label>
                API key
                <input name="apiKey" type="password" required autoComplete="new-password" placeholder="Write-only credential" />
              </label>
              {provider === 'openai_compatible' ? (
                <>
                  <label>
                    Endpoint URL
                    <input name="endpoint" type="url" required placeholder="https://models.example.com/v1" />
                  </label>
                  <label className={styles.checkRow}>
                    <input name="customEndpointAcknowledged" type="checkbox" required />
                    I trust this exact endpoint. Private-network and unsafe targets are blocked.
                  </label>
                </>
              ) : null}
              <button type="button" className={styles.advancedButton} onClick={() => setAdvanced((value) => !value)} aria-expanded={advanced}>
                Advanced setup <ChevronRight aria-hidden="true" size={14} />
              </button>
              <div className={advanced ? styles.advanced : styles.advancedHidden}>
                <label>
                  Model
                  <input name="model" required value={model} onChange={(event) => setModel(event.target.value)} />
                </label>
                <label className={styles.checkRow}>
                  <input name="persistSecret" type="checkbox" disabled={!security.retentionAvailable} />
                  Encrypt and persist this key {security.retentionAvailable ? '' : '(master key required)'}
                </label>
              </div>
              {!advanced ? <input name="model" type="hidden" value={model} /> : null}
              <p className={styles.privacyNote}><LockKeyhole aria-hidden="true" size={15} /> Your key is write-only in the browser. Morphism sends no Integration data during verification.</p>
              {error ? <p className={styles.error} role="alert">{error}</p> : null}
              <div className={styles.formActions}>
                <button type="submit" disabled={busy}>{busy ? 'Saving securely…' : 'Connect provider'}</button>
                <a href="/settings/privacy">Review privacy details</a>
              </div>
            </form>

            {configured && callPreview ? (
              <section className={styles.callPreview} aria-labelledby="confirmation-title">
                <span className={styles.previewIcon}><Server aria-hidden="true" /></span>
                <p>Explicit confirmation required</p>
                <h2 id="confirmation-title">External request confirmation</h2>
                <dl>
                  <div><dt>Environment</dt><dd>{callPreview.environment}</dd></div>
                  <div><dt>Method</dt><dd><code>{callPreview.method}</code></dd></div>
                  <div><dt>Endpoint</dt><dd>{callPreview.endpoint}</dd></div>
                  <div><dt>Credential</dt><dd>{callPreview.credentialLabel} · {callPreview.credentialStorage}</dd></div>
                  <div><dt>Payload</dt><dd><code>{JSON.stringify(callPreview.payload)}</code></dd></div>
                  <div><dt>Side effect</dt><dd>{callPreview.sideEffect}</dd></div>
                </dl>
                <button type="button" onClick={() => void verify()} disabled={busy}>
                  {busy ? 'Verifying compatibility…' : 'Verify provider'}
                </button>
              </section>
            ) : (
              <aside className={styles.boundaryNote}>
                <ShieldCheck aria-hidden="true" />
                <h2>Your provider boundary</h2>
                <p>The key is submitted once to your local API and is never returned to this browser.</p>
                <ul><li>No source rows in verification</li><li>No hidden provider selection later</li><li>Every Integration request has a Privacy Preview</li></ul>
              </aside>
            )}
          </div>
        ) : (
          <section className={styles.success} role="status">
            <span><Check aria-hidden="true" /></span>
            <p>Setup complete</p>
            <h2>Provider connected</h2>
            <ul>
              <li><Check aria-hidden="true" size={15} /> Structured integration analysis supported</li>
              <li><Check aria-hidden="true" size={15} /> Credentials stored using the current security mode</li>
              <li><Check aria-hidden="true" size={15} /> No project data sent during verification</li>
            </ul>
            <a href="/integrations/new">Continue to your first integration <ChevronRight aria-hidden="true" size={16} /></a>
          </section>
        )}
      </section>
    </main>
  );
}
