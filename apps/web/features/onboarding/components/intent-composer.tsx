'use client';

import { ArrowRight, RotateCcw, Sparkles } from 'lucide-react';
import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { IntegrationCreationDraft } from '@morphism/domain';

import { creationDraftApi } from '../api/creation-draft';
import styles from './creation.module.css';

export type IntentComposerClient = Pick<typeof creationDraftApi, 'create' | 'interpret'>;

const examples = [
  'Normalize a supplier catalogue CSV into our product API contract.',
  'Convert partner order payloads into our warehouse intake schema.',
  'Transform a representative webhook response for our customer model.',
];

export function IntentComposer({
  client = creationDraftApi,
  initialGoal = '',
  initialIntegrationId,
  onInterpreted,
}: {
  client?: IntentComposerClient;
  initialGoal?: string;
  initialIntegrationId?: string;
  onInterpreted?: (draft: IntegrationCreationDraft) => void;
}) {
  const [integrationId, setIntegrationId] = useState(initialIntegrationId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLTextAreaElement>(null);

  async function submit(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    const goal = inputRef.current?.value.trim() ?? '';
    if (!goal) return;
    setBusy(true);
    setError('');
    try {
      let recoverableId = integrationId;
      if (!recoverableId) {
        const created = await client.create(goal);
        recoverableId = created.integrationId;
        setIntegrationId(recoverableId);
        if (typeof window !== 'undefined') {
          const url = new URL(window.location.href);
          url.searchParams.set('integrationId', recoverableId);
          window.history.replaceState(window.history.state, '', url);
        }
      }
      const draft = await client.interpret(recoverableId, goal);
      onInterpreted?.(draft);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Morphism could not understand this Integration yet.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={styles.intent} aria-labelledby="intent-title">
      <div className={styles.eyebrow}><Sparkles aria-hidden="true" size={14} /> Integration intent</div>
      <h1 id="intent-title">What are you trying to connect?</h1>
      <p>Describe the source you have, the destination you need, and the result the Integration should produce.</p>
      <form onSubmit={(event) => void submit(event)}>
        <label htmlFor="integration-goal" className="sr-only">Integration description</label>
        <textarea
          ref={inputRef}
          id="integration-goal"
          defaultValue={initialGoal}
          required
          minLength={12}
          placeholder="Take supplier product data from their API and send it into our internal catalogue API."
          disabled={busy}
        />
        <div className={styles.composerFooter}>
          <span>Plain language is enough. You’ll confirm every inferred contract.</span>
          <button type="submit" disabled={busy}>
            {busy ? 'Understanding securely…' : error ? 'Retry understanding' : 'Understand this integration'}
            {error ? <RotateCcw aria-hidden="true" size={15} /> : <ArrowRight aria-hidden="true" size={15} />}
          </button>
        </div>
      </form>
      {error ? <p className={styles.error} role="alert">{error} Your description is saved; retry or edit it.</p> : null}
      <div className={styles.examples} aria-label="Example Integration descriptions">
        <p>Examples</p>
        {examples.map((example) => (
          <button key={example} type="button" onClick={() => { if (inputRef.current) inputRef.current.value = example; }}>
            {example}
          </button>
        ))}
      </div>
      <aside className={styles.aiBoundary}>
        <strong>What happens next</strong>
        <span>Morphism sends only this minimized description to your verified provider, then returns source and destination proposals for you to confirm.</span>
      </aside>
    </section>
  );
}
