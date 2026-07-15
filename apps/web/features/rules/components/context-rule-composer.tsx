'use client';

import type { ExternalCallPreview, IntegrationRule } from '@morphism/domain';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Plus, ShieldAlert } from 'lucide-react';
import { useEffect, useState } from 'react';

import { ExternalCallConfirmation } from '@/features/shared/components/external-call-confirmation';
import { workspaceQueryKeys } from '@/features/workspace/api/workspace';

import { rulesApi } from '../api/rules';
import { containsSecretLikeValue } from '../model/types';
import { StructuredPolicyView } from './structured-policy-view';
import styles from './rules.module.css';

export type RuleComposerClient = Pick<typeof rulesApi, 'create' | 'confirm' | 'preview'>;
export type RuleLoaderClient = Pick<typeof rulesApi, 'list'>;
const noInitialRules: IntegrationRule[] = [];

export function ContextRuleComposer({
  integrationId,
  client = rulesApi,
  initialRules = noInitialRules,
  onContinue,
}: {
  integrationId: string;
  client?: RuleComposerClient;
  initialRules?: IntegrationRule[];
  onContinue?: (rules: IntegrationRule[]) => void | Promise<void>;
}) {
  const [text, setText] = useState('');
  const [rules, setRules] = useState<IntegrationRule[]>(initialRules);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [pendingCall, setPendingCall] = useState<{
    text: string;
    preview: ExternalCallPreview;
  } | null>(null);

  useEffect(() => {
    setRules(initialRules);
  }, [initialRules]);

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

  async function continueWith(nextRules: IntegrationRule[]) {
    if (!onContinue) return;
    setBusy(true);
    setError('');
    try {
      await onContinue(nextRules);
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : 'Creation progress could not be saved.',
      );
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
        {rules.length ? (
          <>
            <p className={styles.savedRuleNotice}>
              {rules.length === 1 ? '1 rule is' : `${rules.length} rules are`} saved to this
              Integration. Review {rules.length === 1 ? 'its' : 'their'} interpretation before
              continuing.
            </p>
            <button
              type="button"
              disabled={busy || needsConfirmation}
              onClick={() => void continueWith(rules)}
            >
              Continue with saved {rules.length === 1 ? 'rule' : 'rules'}
              <ArrowRight aria-hidden="true" size={15} />
            </button>
          </>
        ) : (
          <button type="button" disabled={busy} onClick={() => void continueWith([])}>
            Skip for now
          </button>
        )}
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

export function ContextRuleLoader({
  integrationId,
  client = rulesApi,
  composerClient = rulesApi,
  onContinue,
}: {
  integrationId: string;
  client?: RuleLoaderClient;
  composerClient?: RuleComposerClient;
  onContinue?: (rules: IntegrationRule[]) => void | Promise<void>;
}) {
  const rules = useQuery({
    queryKey: workspaceQueryKeys.rules(integrationId),
    queryFn: ({ signal }) => client.list(integrationId, signal),
    retry: false,
  });

  if (rules.isPending) {
    return (
      <section aria-busy="true" className={styles.missing}>
        <p role="status">Loading saved context and rules…</p>
      </section>
    );
  }

  if (rules.isError) {
    return (
      <section className={styles.missing} role="alert">
        <h1>Saved rules unavailable</h1>
        <p>{rules.error.message || 'Saved context and rules could not be loaded.'}</p>
        <button type="button" onClick={() => void rules.refetch()}>Try again</button>
      </section>
    );
  }

  return (
    <ContextRuleComposer
      integrationId={integrationId}
      client={composerClient}
      initialRules={rules.data}
      {...(onContinue ? { onContinue } : {})}
    />
  );
}
