'use client';

import type { ExternalCallPreview, IntegrationRule } from '@morphism/domain';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, Pencil, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { ExternalCallConfirmation } from '@/features/shared/components/external-call-confirmation';
import {
  invalidateWorkspaceQueries,
  workspaceInvalidationKeys,
  workspaceQueryKeys,
} from '@/features/workspace/api/workspace';

import { rulesApi } from '../api/rules';
import { containsSecretLikeValue } from '../model/types';
import { StructuredPolicyView } from './structured-policy-view';
import styles from './rules-workspace.module.css';

export type RulesWorkspaceClient = Pick<
  typeof rulesApi,
  'archive' | 'confirm' | 'create' | 'list' | 'preview' | 'remove' | 'update'
>;

function replaceRule(rules: IntegrationRule[], next: IntegrationRule) {
  return rules.map((rule) => (rule.id === next.id ? next : rule));
}

export function RulesWorkspace({
  integrationId,
  client = rulesApi,
}: {
  integrationId: string;
  client?: RulesWorkspaceClient;
}) {
  const queryClient = useQueryClient();
  const queryKey = workspaceQueryKeys.rules(integrationId);
  const rules = useQuery({
    queryKey,
    queryFn: () => client.list(integrationId),
    retry: 1,
  });
  const [draftText, setDraftText] = useState('');
  const [editing, setEditing] = useState<IntegrationRule | null>(null);
  const [editText, setEditText] = useState('');
  const [notice, setNotice] = useState('');
  const [validationError, setValidationError] = useState('');
  const [pendingCall, setPendingCall] = useState<{
    kind: 'create' | 'update';
    text: string;
    rule?: IntegrationRule;
    preview: ExternalCallPreview;
  } | null>(null);

  async function synchronize(next: IntegrationRule, message: string) {
    queryClient.setQueryData<IntegrationRule[]>(queryKey, (current = []) => replaceRule(current, next));
    setNotice(message);
    await invalidateWorkspaceQueries(
      queryClient,
      workspaceInvalidationKeys.draftMutation(integrationId),
    );
    queryClient.setQueryData<IntegrationRule[]>(queryKey, (current = []) => replaceRule(current, next));
  }

  const createRule = useMutation({
    mutationFn: (input: { text: string; confirmationToken: string }) =>
      client.create(integrationId, input.text, input.confirmationToken),
    onSuccess: async (created) => {
      setPendingCall(null);
      queryClient.setQueryData<IntegrationRule[]>(queryKey, (current = []) => [...current, created]);
      setDraftText('');
      setNotice(
        created.status === 'needs_confirmation'
          ? 'Review the closed interpretation before this rule can affect the draft.'
          : 'Rule added. Safe tests are now stale and will rerun against the active draft.',
      );
      await invalidateWorkspaceQueries(
        queryClient,
        workspaceInvalidationKeys.draftMutation(integrationId),
      );
      queryClient.setQueryData<IntegrationRule[]>(queryKey, (current = []) =>
        current.some((rule) => rule.id === created.id) ? replaceRule(current, created) : [...current, created],
      );
    },
  });
  const updateRule = useMutation({
    mutationFn: (input: { rule: IntegrationRule; text: string; confirmationToken: string }) =>
      client.update(integrationId, input.rule.id, {
        text: input.text,
        expectedRevision: input.rule.revision,
      }, input.confirmationToken),
    onSuccess: async (updated) => {
      setPendingCall(null);
      setEditing(null);
      await synchronize(
        updated,
        'Rule updated. Published versions remain immutable; safe tests will rerun for the active draft.',
      );
    },
  });
  const previewRule = useMutation({
    mutationFn: (input: { kind: 'create' | 'update'; text: string; rule?: IntegrationRule }) =>
      client.preview(integrationId, input.text, input.rule?.id).then((preview) => ({ ...input, preview })),
    onSuccess: (next) => setPendingCall(next),
  });
  const archiveRule = useMutation({
    mutationFn: (rule: IntegrationRule) => client.archive(integrationId, rule.id, rule.revision),
    onSuccess: (archived) =>
      synchronize(
        archived,
        'Rule archived. Published versions remain immutable; the active draft and safe tests were invalidated.',
      ),
  });
  const confirmRule = useMutation({
    mutationFn: (rule: IntegrationRule) => client.confirm(integrationId, rule.id),
    onSuccess: (confirmed) => synchronize(confirmed, 'Interpretation confirmed for the active draft.'),
  });
  const removeRule = useMutation({
    mutationFn: (rule: IntegrationRule) => client.remove(integrationId, rule.id).then(() => rule.id),
    onSuccess: async (id) => {
      queryClient.setQueryData<IntegrationRule[]>(queryKey, (current = []) =>
        current.filter((rule) => rule.id !== id),
      );
      setNotice('Unconfirmed draft rule removed.');
      await invalidateWorkspaceQueries(
        queryClient,
        workspaceInvalidationKeys.draftMutation(integrationId),
      );
      queryClient.setQueryData<IntegrationRule[]>(queryKey, (current = []) =>
        current.filter((rule) => rule.id !== id),
      );
    },
  });

  function validate(text: string) {
    const normalized = text.trim();
    if (!normalized) {
      setValidationError('Enter a rule before continuing.');
      return null;
    }
    if (containsSecretLikeValue(normalized)) {
      setValidationError('Remove credentials or secret values before saving this rule.');
      return null;
    }
    setValidationError('');
    return normalized;
  }

  const mutationError =
    previewRule.error ?? createRule.error ?? updateRule.error ?? archiveRule.error ?? confirmRule.error ?? removeRule.error;
  const busy =
    previewRule.isPending ||
    createRule.isPending ||
    updateRule.isPending ||
    archiveRule.isPending ||
    confirmRule.isPending ||
    removeRule.isPending;

  return (
    <section className={styles.page}>
      <header className={styles.header}>
        <div>
          <p>Business context with closed semantics</p>
          <h1>Context &amp; Rules</h1>
          <span>
            Rules compile only into supported transformations and validations. They never mutate an
            approved version.
          </span>
        </div>
        <ShieldCheck aria-hidden="true" />
      </header>

      <section className={styles.composer} aria-labelledby="new-rule-title">
        <div>
          <h2 id="new-rule-title">Add a rule</h2>
          <p>Describe business meaning only. Do not paste credentials or representative records.</p>
        </div>
        <label htmlFor="new-workspace-rule">Rule text</label>
        <Textarea
          id="new-workspace-rule"
          value={draftText}
          onChange={(event) => setDraftText(event.target.value)}
          placeholder="Treat blank supplier SKUs as invalid."
        />
        <Button
          type="button"
          disabled={busy}
          onClick={() => {
            const text = validate(draftText);
            if (text) previewRule.mutate({ kind: 'create', text });
          }}
        >
          <Plus aria-hidden="true" /> Add rule
        </Button>
      </section>

      {validationError ? <p className={styles.error} role="alert">{validationError}</p> : null}
      {mutationError ? (
        <p className={styles.error} role="alert">
          {mutationError instanceof Error ? mutationError.message : 'The rule change could not be saved.'}
        </p>
      ) : null}
      {notice ? <p className={styles.notice} role="status">{notice}</p> : null}
      {rules.isPending ? <p className={styles.loading} role="status">Loading context and rules…</p> : null}
      {rules.error ? (
        <section className={styles.errorPanel} role="alert">
          <h2>Rules unavailable</h2>
          <p>{rules.error.message}</p>
          <Button variant="outline" onClick={() => void rules.refetch()}>Try again</Button>
        </section>
      ) : null}
      {rules.data?.length === 0 ? (
        <section className={styles.empty}>
          <h2>No rules yet</h2>
          <p>Morphism will ask for context only when contracts leave a consequential ambiguity.</p>
        </section>
      ) : null}

      {rules.data?.length ? (
        <section className={styles.list} aria-label="Integration rules">
          {rules.data.map((rule) => (
            <article className={styles.rule} data-status={rule.status} key={rule.id}>
              {editing?.id === rule.id ? (
                <div className={styles.editor}>
                  <label htmlFor={`edit-${rule.id}`}>Edit rule text</label>
                  <Textarea
                    id={`edit-${rule.id}`}
                    value={editText}
                    onChange={(event) => setEditText(event.target.value)}
                  />
                  <p>Editing this rule changes the active draft and invalidates safe tests.</p>
                  <div>
                    <Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
                    <Button
                      disabled={busy}
                      onClick={() => {
                        const text = validate(editText);
                        if (text) previewRule.mutate({ kind: 'update', rule, text });
                      }}
                    >
                      Save rule
                    </Button>
                  </div>
                </div>
              ) : (
                <>
                  <StructuredPolicyView rule={rule} />
                  <footer className={styles.actions}>
                    {rule.status === 'needs_confirmation' ? (
                      <Button disabled={busy} onClick={() => confirmRule.mutate(rule)}>
                        Confirm interpretation
                      </Button>
                    ) : null}
                    {rule.status !== 'archived' ? (
                      <Button
                        variant="outline"
                        aria-label={`Edit ${rule.text}`}
                        onClick={() => {
                          setEditing(rule);
                          setEditText(rule.text);
                        }}
                      >
                        <Pencil aria-hidden="true" /> Edit
                      </Button>
                    ) : null}
                    {rule.status === 'draft' ? (
                      <Button
                        variant="destructive"
                        aria-label={`Remove ${rule.text}`}
                        disabled={busy}
                        onClick={() => removeRule.mutate(rule)}
                      >
                        <Trash2 aria-hidden="true" /> Remove
                      </Button>
                    ) : rule.status !== 'archived' ? (
                      <Button
                        variant="ghost"
                        aria-label={`Archive ${rule.text}`}
                        disabled={busy}
                        onClick={() => archiveRule.mutate(rule)}
                      >
                        <Archive aria-hidden="true" /> Archive
                      </Button>
                    ) : null}
                  </footer>
                </>
              )}
            </article>
          ))}
        </section>
      ) : null}
      {pendingCall ? (
        <ExternalCallConfirmation
          preview={pendingCall.preview}
          confirmLabel="Send rule to provider"
          pending={createRule.isPending || updateRule.isPending}
          onCancel={() => setPendingCall(null)}
          onConfirm={(confirmationToken) => {
            if (pendingCall.kind === 'update' && pendingCall.rule) {
              updateRule.mutate({
                rule: pendingCall.rule,
                text: pendingCall.text,
                confirmationToken,
              });
              return;
            }
            createRule.mutate({ text: pendingCall.text, confirmationToken });
          }}
        />
      ) : null}
    </section>
  );
}
