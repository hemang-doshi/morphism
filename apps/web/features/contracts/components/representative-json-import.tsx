'use client';

import { useCallback, useState } from 'react';

import { contractApi, type SourceContractArtifact } from '../api/contracts';
import { ContractQualitySummary } from './contract-quality-summary';
import { useSourceProfilePolling } from './use-source-profile-polling';
import styles from './contract-import.module.css';

const example = JSON.stringify({ sku: 'SKU-001', title: 'Example product', active: true }, null, 2);

export function RepresentativeJsonImport({
  integrationId,
  onReady,
}: {
  integrationId: string;
  onReady?: (artifact: SourceContractArtifact) => void;
}) {
  const [raw, setRaw] = useState('');
  const [result, setResult] = useState<SourceContractArtifact | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const handleProfileUpdate = useCallback((next: SourceContractArtifact) => {
    setResult(next);
    if (next.status !== 'pending') setBusy(false);
  }, []);
  const handleProfileError = useCallback((message: string) => {
    setBusy(false);
    setError(message);
  }, []);

  useSourceProfilePolling({
    artifact: result,
    get: contractApi.get,
    onError: handleProfileError,
    onUpdate: handleProfileUpdate,
    ...(onReady ? { onReady } : {}),
  });

  async function profile() {
    setBusy(true);
    setError('');
    try {
      JSON.parse(raw);
      const body = new FormData();
      body.append('file', new File([raw], 'representative-source.json', { type: 'application/json' }));
      const artifact = await contractApi.upload(integrationId, body, { retain: false });
      setResult(artifact);
      if (artifact.status === 'ready') {
        setBusy(false);
        onReady?.(artifact);
      } else if (artifact.status === 'failed') {
        setBusy(false);
        setError(artifact.error?.message ?? 'The representative JSON could not be profiled.');
      }
    } catch (reason) {
      setBusy(false);
      setError(reason instanceof SyntaxError ? 'Enter one valid representative JSON value.' : reason instanceof Error ? reason.message : 'The JSON could not be profiled.');
    }
  }

  if (result?.status === 'ready') return <ContractQualitySummary source={result} />;
  return (
    <div className={styles.schemaEditor}>
      <label className={styles.codeField}>Representative source JSON<textarea value={raw} placeholder={example} onChange={(event) => setRaw(event.target.value)} spellCheck={false} /></label>
      <p className={styles.localNote}>Processed by the same local profiling pipeline as an uploaded JSON file. Do not include credentials or production secrets.</p>
      {error ? <p className={styles.error} role="alert">{error}</p> : null}
      <button className={styles.saveButton} type="button" disabled={busy || !raw.trim()} onClick={() => void profile()}>{busy ? 'Profiling representative JSON…' : 'Profile representative JSON'}</button>
    </div>
  );
}
