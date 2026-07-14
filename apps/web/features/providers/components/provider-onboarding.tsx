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

const defaultContinuation = '/integrations/new';

export function safeProviderContinuation(value: string | null | undefined): string {
  if (!value || !value.startsWith('/') || value.startsWith('//')) return defaultContinuation;
  let decoded: string;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    return defaultContinuation;
  }
  const containsUnsafeCharacter = [...decoded].some((character) => {
    const codePoint = character.codePointAt(0) ?? 0;
    return character === '\\' || codePoint < 32 || codePoint === 127;
  });
  if (
    decoded.startsWith('//') ||
    containsUnsafeCharacter ||
    decoded.startsWith('/onboarding/provider')
  )
    return defaultContinuation;
  try {
    const parsed = new URL(value, 'http://morphism.local');
    if (parsed.origin !== 'http://morphism.local') return defaultContinuation;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return defaultContinuation;
  }
}

export type ProviderOnboardingClient = {
  getSecurityStatus: () => Promise<SecurityStatus>;
  listProviders: () => Promise<ConfiguredProvider[]>;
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
  const [endpoint, setEndpoint] = useState('');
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
  const [securityError, setSecurityError] = useState('');
  const [securityState, setSecurityState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [providerState, setProviderState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [providerError, setProviderError] = useState('');
  const [recoverable, setRecoverable] = useState<ConfiguredProvider | null>(null);
  const [continuation, setContinuation] = useState(defaultContinuation);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    setContinuation(
      safeProviderContinuation(new URLSearchParams(window.location.search).get('next')),
    );
  }, []);

  useEffect(() => {
    let active = true;
    void client
      .listProviders()
      .then((providers) => {
        if (!active) return;
        const existing = providers[0];
        if (existing && providerOptions.some((option) => option.id === existing.provider)) {
          setProvider(existing.provider);
          setModel(existing.model);
          setEndpoint(existing.endpoint ?? '');
          setRecoverable(existing);
        }
        setProviderState('ready');
      })
      .catch((reason) => {
        if (!active) return;
        setProviderState('error');
        setProviderError(
          reason instanceof Error ? reason.message : 'Provider configuration is unavailable.',
        );
      });
    return () => {
      active = false;
    };
  }, [client]);

  useEffect(() => {
    let active = true;
    void client
      .getSecurityStatus()
      .then((value) => {
        if (active) {
          setSecurity(value);
          setSecurityState('ready');
        }
      })
      .catch((reason) => {
        if (active) {
          setSecurityState('error');
          setSecurityError(
            reason instanceof Error ? reason.message : 'Security status is unavailable.',
          );
        }
      });
    return () => {
      active = false;
    };
  }, [client]);

  async function retrySecurityStatus() {
    setSecurityState('loading');
    setSecurityError('');
    try {
      setSecurity(await client.getSecurityStatus());
      setSecurityState('ready');
    } catch (reason) {
      setSecurityState('error');
      setSecurityError(
        reason instanceof Error ? reason.message : 'Security status is unavailable.',
      );
    }
  }

  async function retryProviderStatus() {
    setProviderState('loading');
    setProviderError('');
    try {
      const existing = (await client.listProviders())[0];
      if (existing && providerOptions.some((option) => option.id === existing.provider)) {
        setProvider(existing.provider);
        setModel(existing.model);
        setEndpoint(existing.endpoint ?? '');
        setRecoverable(existing);
      }
      setProviderState('ready');
    } catch (reason) {
      setProviderState('error');
      setProviderError(
        reason instanceof Error ? reason.message : 'Provider configuration is unavailable.',
      );
    }
  }

  function selectProvider(value: ProviderKind) {
    const option = providerOptions.find((item) => item.id === value) ?? providerOptions[0];
    setProvider(value);
    setModel(option.model);
    setEndpoint('');
    setRecoverable(null);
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
        ...(recoverable ? { id: recoverable.id } : {}),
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

        {securityState === 'loading' ? (
          <section aria-busy="true" className={styles.securityState}>
            <p role="status">Checking local key storage…</p>
          </section>
        ) : null}

        {providerState === 'loading' ? (
          <section aria-busy="true" className={styles.securityState}>
            <p role="status">Checking saved provider configuration…</p>
          </section>
        ) : null}

        {securityState === 'error' ? (
          <section className={styles.securityError} role="alert">
            <div>
              <strong>Key storage status unavailable</strong>
              <p>{securityError}</p>
            </div>
            <button type="button" onClick={() => void retrySecurityStatus()}>
              Retry security check
            </button>
          </section>
        ) : null}

        {providerState === 'error' ? (
          <section className={styles.securityError} role="alert">
            <div>
              <strong>Provider configuration unavailable</strong>
              <p>{providerError}</p>
            </div>
            <button type="button" onClick={() => void retryProviderStatus()}>
              Retry provider check
            </button>
          </section>
        ) : null}

        {securityState === 'ready' && providerState === 'ready' && !verified ? (
          <div className={styles.configurationGrid}>
            <form ref={formRef} className={styles.form} onSubmit={(event) => void connect(event)}>
              <div className={styles.formHeading}>
                <div><KeyRound aria-hidden="true" size={17} /><strong>{selectedOption.name}</strong></div>
                <span>{security.retentionAvailable ? 'Encrypted storage available' : 'Session-only key'}</span>
              </div>
              {recoverable ? (
                <p className={styles.recoveryNote} role="status">
                  {recoverable.secretStatus === 'missing'
                    ? 'This session credential must be entered again after the local API restart.'
                    : 'Re-enter the credential to verify this saved provider configuration.'}
                </p>
              ) : null}
              <label>
                API key
                <input name="apiKey" type="password" required autoComplete="new-password" placeholder="Write-only credential" />
              </label>
              {provider === 'openai_compatible' ? (
                <>
                  <label>
                    Endpoint URL
                    <input
                      name="endpoint"
                      type="url"
                      required
                      placeholder="https://models.example.com/v1"
                      value={endpoint}
                      onChange={(event) => setEndpoint(event.target.value)}
                    />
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
        ) : securityState === 'ready' && providerState === 'ready' ? (
          <section className={styles.success} role="status">
            <span><Check aria-hidden="true" /></span>
            <p>Setup complete</p>
            <h2>Provider connected</h2>
            <ul>
              <li><Check aria-hidden="true" size={15} /> Structured integration analysis supported</li>
              <li><Check aria-hidden="true" size={15} /> Credentials stored using the current security mode</li>
              <li><Check aria-hidden="true" size={15} /> No Integration data sent during verification</li>
            </ul>
            <a href={continuation}>Continue to your first integration <ChevronRight aria-hidden="true" size={16} /></a>
          </section>
        ) : null}
      </section>
    </main>
  );
}
