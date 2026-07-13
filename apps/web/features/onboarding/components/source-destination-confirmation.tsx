'use client';

import { ArrowDownUp, ArrowRight, FileInput, FileOutput, Info } from 'lucide-react';
import { useState } from 'react';
import type { IntegrationCreationDraft, IntegrationEndpointSummary } from '@morphism/domain';

import styles from './creation.module.css';

const kindOptions: Array<{ value: IntegrationEndpointSummary['kind']; label: string }> = [
  { value: 'file', label: 'Local data file' },
  { value: 'sample_json', label: 'Representative JSON' },
  { value: 'json_schema', label: 'JSON Schema' },
  { value: 'openapi', label: 'OpenAPI specification' },
  { value: 'postman', label: 'Postman collection' },
  { value: 'documentation', label: 'API documentation' },
  { value: 'live_api', label: 'Live API' },
  { value: 'database_schema', label: 'Database schema' },
  { value: 'generated_code', label: 'Generated code contract' },
];

function recovery(kind: IntegrationEndpointSummary['kind']) {
  if (kind === 'documentation') return 'API documentation is not imported directly yet. Provide representative JSON instead.';
  if (kind === 'live_api') return 'Live API is not connected directly yet. Use a local representative payload; no live call will be made.';
  if (kind === 'openapi') return 'OpenAPI import is not interactive yet. Export a representative payload or JSON Schema.';
  if (kind === 'postman') return 'Postman import is not interactive yet. Export a representative JSON payload.';
  if (kind === 'database_schema') return 'Database connections are not available. Export a representative file or JSON Schema.';
  return null;
}

export function SourceDestinationConfirmation({
  draft,
  onConfirm,
}: {
  draft: IntegrationCreationDraft;
  onConfirm?: (draft: IntegrationCreationDraft) => void | Promise<void>;
}) {
  const [source, setSource] = useState<IntegrationEndpointSummary>(
    draft.sourceDescriptor ?? { label: 'Source contract', kind: 'sample_json' },
  );
  const [destination, setDestination] = useState<IntegrationEndpointSummary>(
    draft.destinationDescriptor ?? { label: 'Destination contract', kind: 'json_schema' },
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function confirm() {
    setBusy(true);
    setError('');
    try {
      await onConfirm?.({
        ...draft,
        sourceDescriptor: source,
        destinationDescriptor: destination,
        currentStep: 'source',
      });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The proposal could not be saved.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={styles.confirmation}>
      <div className={styles.eyebrow}>Confirm interpretation</div>
      <h1>Morphism understood this as</h1>
      <p>This is a proposal from your provider, not a confirmed fact. Edit anything that is not right.</p>
      <div className={styles.contractCards}>
        <ContractCard side="Source" icon={<FileInput aria-hidden="true" />} value={source} onChange={setSource} />
        <div className={styles.transformCore} aria-label="Morphism transformation path"><span>M</span><ArrowRight aria-hidden="true" /></div>
        <ContractCard side="Destination" icon={<FileOutput aria-hidden="true" />} value={destination} onChange={setDestination} />
      </div>
      <button
        className={styles.swapButton}
        type="button"
        onClick={() => { setSource(destination); setDestination(source); }}
      >
        <ArrowDownUp aria-hidden="true" size={14} /> Swap source and destination
      </button>
      {error ? <p className={styles.error} role="alert">{error}</p> : null}
      <div className={styles.confirmActions}>
        <a href={`/integrations/new?integrationId=${encodeURIComponent(draft.createdIntegrationId ?? '')}`}>Edit description</a>
        <button type="button" disabled={busy} onClick={() => void confirm()}>
          {busy ? 'Saving proposal…' : 'Confirm and provide contracts'} <ArrowRight aria-hidden="true" size={15} />
        </button>
      </div>
    </section>
  );
}

function ContractCard({
  side,
  icon,
  value,
  onChange,
}: {
  side: 'Source' | 'Destination';
  icon: React.ReactNode;
  value: IntegrationEndpointSummary;
  onChange: (value: IntegrationEndpointSummary) => void;
}) {
  const note = recovery(value.kind);
  return (
    <article className={styles.contractCard}>
      <header><span>{icon}</span><strong>{side}</strong></header>
      <label>
        {side} label
        <input value={value.label} onChange={(event) => onChange({ ...value, label: event.target.value })} />
      </label>
      <label>
        Likely input
        <select value={value.kind} onChange={(event) => onChange({ ...value, kind: event.target.value as IntegrationEndpointSummary['kind'] })}>
          {kindOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </label>
      {note ? <p className={styles.recovery}><Info aria-hidden="true" size={14} />{note}</p> : <p className={styles.available}>This input can be provided in the next step.</p>}
    </article>
  );
}
