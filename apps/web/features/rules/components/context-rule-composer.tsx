'use client';

import type { ExternalCallPreview, IntegrationRule } from '@morphism/domain';
import { ArrowRight, Plus, ShieldAlert } from 'lucide-react';
import { useState } from 'react';

import { ExternalCallConfirmation } from '@/features/shared/components/external-call-confirmation';

import { rulesApi } from '../api/rules';
import { containsSecretLikeValue } from '../model/types';
import { StructuredPolicyView } from './structured-policy-view';
import styles from './rules.module.css';

export type RuleComposerClient = Pick<typeof rulesApi, 'create' | 'confirm' | 'preview'>;

export function ContextRuleComposer({
  integrationId,
  client = rulesApi,
  onContinue,
}: {
  integrationId: string;
  client?: RuleComposerClient;
  onContinue?: (rules: IntegrationRule[]) => void | Promise<void>;
}) {
  const [text, setText] = useState('');
  const [rules, setRules] = useState<IntegrationRule[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [pendingCall, setPendingCall] = useState<{
    text: string;
    preview: ExternalCallPreview;
  } | null>(null);

  async function addRule() {
    const normalized = text.trim();
    if (!normalized) return;
    if (containsSecretLikeValue(normalized)) {
      setError('Remove credentials or secret values before adding this context.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const preview = await client.preview(integrationId, normalized);
      setPendingCall({ text: normalized, preview });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'This rule could not be prepared.');
    } finally {
      setBusy(false);
    }
  }

  async function confirmExternalCall(confirmationToken: string) {
    if (!pendingCall) return;
    setBusy(true);
    setError('');
    try {
      const created = await client.create(integrationId, pendingCall.text, confirmationToken);
      setRules((current) => [...current, created]);
      setText('');
      setPendingCall(null);
    } catch (reason) {
      setPendingCall(null);
      setError(reason instanceof Error ? reason.message : 'This rule could not be interpreted.');
    } finally {
      setBusy(false);
    }
  }

  async function confirm(rule: IntegrationRule) {
    setBusy(true);
    setError('');
    try {
      const updated = await client.confirm(integrationId, rule.id);
      setRules((current) => current.map((item) => item.id === updated.id ? updated : item));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The interpretation could not be confirmed.');
    } finally {
      setBusy(false);
    }
  }

  const needsConfirmation = rules.some((rule) => rule.status === 'needs_confirmation');
  return (
    <section className={styles.composer}>
      <header><p>Optional context</p><h1>Add context or rules</h1><span>Capture only business meaning that changes the Integration. You can edit these later.</span></header>
      <div className={styles.editor}>
        <label htmlFor="context-rule">Integration context or rule</label>
        <textarea
          id="context-rule"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Treat blank supplier SKUs as invalid, and normalize currency to ISO 4217."
        />
        <div><span><ShieldAlert aria-hidden="true" size={14} /> Never include keys, credentials, or customer values.</span><button type="button" disabled={busy || !text.trim()} onClick={() => void addRule()}><Plus aria-hidden="true" size={15} /> Add rule</button></div>
      </div>
      {error ? <p className={styles.error} role="alert">{error}</p> : null}
      {rules.length ? <div className={styles.ruleList}>{rules.map((rule) => <div key={rule.id}><StructuredPolicyView rule={rule} />{rule.status === 'needs_confirmation' ? <div className={styles.confirmation}><p>This interpretation needs one confirmation before it can affect the Integration.</p><button type="button" disabled={busy} onClick={() => void confirm(rule)}>Confirm interpretation</button></div> : null}</div>)}</div> : <div className={styles.empty}>No rules yet. Morphism will build from the contracts and ask only when consequential context is missing.</div>}
      <footer className={styles.actions}>
        <button type="button" disabled={busy} onClick={() => void onContinue?.([])}>Skip for now</button>
        {rules.length ? <button type="button" disabled={busy || needsConfirmation} onClick={() => void onContinue?.(rules)}>Continue to build <ArrowRight aria-hidden="true" size={15} /></button> : null}
      </footer>
      {pendingCall ? (
        <ExternalCallConfirmation
          preview={pendingCall.preview}
          confirmLabel="Send rule to provider"
          pending={busy}
          onCancel={() => setPendingCall(null)}
          onConfirm={(token) => void confirmExternalCall(token)}
        />
      ) : null}
    </section>
  );
}
