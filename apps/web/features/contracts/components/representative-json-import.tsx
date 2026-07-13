'use client';

import { useState } from 'react';

import { contractApi, type SourceContractArtifact } from '../api/contracts';
import { ContractQualitySummary } from './contract-quality-summary';
import styles from './contract-import.module.css';

const example = JSON.stringify({ sku: 'SKU-001', title: 'Example product', active: true }, null, 2);

export function RepresentativeJsonImport({
  integrationId,
  onReady,
}: {
  integrationId: string;
  onReady?: (artifact: SourceContractArtifact) => void;
}) {
  const [raw, setRaw] = useState(example);
  const [result, setResult] = useState<SourceContractArtifact | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function profile() {
    setBusy(true);
    setError('');
    try {
      JSON.parse(raw);
      const body = new FormData();
      body.append('file', new File([raw], 'representative-source.json', { type: 'application/json' }));
      let artifact = await contractApi.upload(integrationId, body, { retain: false });
      while (artifact.status === 'pending') {
        await new Promise((resolve) => window.setTimeout(resolve, 700));
        artifact = await contractApi.get(artifact.id);
      }
      setResult(artifact);
      if (artifact.status === 'ready') onReady?.(artifact);
      else setError(artifact.error?.message ?? 'The representative JSON could not be profiled.');
    } catch (reason) {
      setError(reason instanceof SyntaxError ? 'Enter one valid representative JSON value.' : reason instanceof Error ? reason.message : 'The JSON could not be profiled.');
    } finally {
      setBusy(false);
    }
  }

  if (result?.status === 'ready') return <ContractQualitySummary source={result} />;
  return (
    <div className={styles.schemaEditor}>
      <label className={styles.codeField}>Representative source JSON<textarea value={raw} onChange={(event) => setRaw(event.target.value)} spellCheck={false} /></label>
      <p className={styles.localNote}>Processed by the same local profiling pipeline as an uploaded JSON file. Do not include credentials or production secrets.</p>
      {error ? <p className={styles.error} role="alert">{error}</p> : null}
      <button className={styles.saveButton} type="button" disabled={busy} onClick={() => void profile()}>{busy ? 'Profiling representative JSON…' : 'Profile representative JSON'}</button>
    </div>
  );
}
