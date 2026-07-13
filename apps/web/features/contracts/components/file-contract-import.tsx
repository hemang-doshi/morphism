'use client';

import { FileUp, LoaderCircle, LockKeyhole } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';

import { contractApi, type SourceContractArtifact } from '../api/contracts';
import { ContractQualitySummary } from './contract-quality-summary';
import styles from './contract-import.module.css';

export type FileContractClient = Pick<typeof contractApi, 'upload' | 'get'>;

export function FileContractImport({
  integrationId,
  retentionAvailable,
  client = contractApi,
  onReady,
}: {
  integrationId: string;
  retentionAvailable: boolean;
  client?: FileContractClient;
  onReady?: (artifact: SourceContractArtifact) => void;
}) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [artifact, setArtifact] = useState<SourceContractArtifact | null>(null);
  const [retain, setRetain] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  function schedulePoll(sourceId: string) {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(async () => {
      if (document.hidden || !navigator.onLine) {
        schedulePoll(sourceId);
        return;
      }
      try {
        const next = await client.get(sourceId);
        setArtifact(next);
        if (next.status === 'pending') schedulePoll(sourceId);
        else {
          setBusy(false);
          if (next.status === 'ready') onReady?.(next);
          if (next.status === 'failed') setError(next.error?.message ?? 'Local profiling failed.');
        }
      } catch (reason) {
        setBusy(false);
        setError(reason instanceof Error ? reason.message : 'The profile status could not be loaded.');
      }
    }, 700);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedFile) {
      setError('Choose a supported source contract first.');
      return;
    }
    const form = event.currentTarget;
    const sheet = (form.elements.namedItem('sheet') as HTMLInputElement | null)?.value.trim() ?? '';
    const data = new FormData();
    data.append('file', selectedFile);
    setBusy(true);
    setError('');
    try {
      const created = await client.upload(integrationId, data, {
        retain,
        ...(sheet ? { selectedSheet: sheet } : {}),
      });
      setArtifact(created);
      if (created.status === 'pending') schedulePoll(created.id);
      else {
        setBusy(false);
        if (created.status === 'ready') onReady?.(created);
      }
    } catch (reason) {
      setBusy(false);
      setError(reason instanceof Error ? reason.message : 'The source could not be profiled.');
    }
  }

  if (artifact?.status === 'ready') return <ContractQualitySummary source={artifact} />;

  return (
    <form className={styles.upload} onSubmit={(event) => void submit(event)}>
      <label className={styles.dropzone}>
        <FileUp aria-hidden="true" />
        <strong>{selectedFile?.name || 'Choose a source contract or sample'}</strong>
        <span>CSV · TSV · XLSX · JSON · NDJSON</span>
        <small>100 MB text · 50 MB XLSX · processed locally</small>
        <input
          type="file"
          name="file"
          aria-label="Source contract file"
          accept=".csv,.tsv,.xlsx,.json,.ndjson"
          onChange={(event) => {
            const file = event.target.files?.[0] ?? null;
            const extension = file?.name.split('.').at(-1)?.toLocaleLowerCase();
            const allowed = new Set(['csv', 'tsv', 'xlsx', 'json', 'ndjson']);
            const maximum = extension === 'xlsx' ? 50 * 1024 * 1024 : 100 * 1024 * 1024;
            if (file && (!extension || !allowed.has(extension))) {
              setSelectedFile(null);
              setError('Choose a CSV, TSV, XLSX, JSON, or NDJSON file.');
            } else if (file && file.size > maximum) {
              setSelectedFile(null);
              setError(`This file exceeds the ${extension === 'xlsx' ? '50 MB XLSX' : '100 MB text'} limit.`);
            } else {
              setSelectedFile(file);
              setError('');
            }
          }}
        />
      </label>
      <label className={styles.field}>XLSX sheet <span>optional</span><input name="sheet" placeholder="Products" /></label>
      <label className={styles.retention}>
        <input
          type="checkbox"
          checked={retain}
          disabled={!retentionAvailable}
          onChange={(event) => setRetain(event.target.checked)}
        />
        <LockKeyhole aria-hidden="true" size={16} />
        <span>Retain encrypted after profiling<small>{retentionAvailable ? 'Protected by the configured local master key.' : 'Unavailable in session-only security mode.'}</small></span>
      </label>
      {error ? <p role="alert" className={styles.error}>{error}</p> : null}
      <button type="submit" disabled={busy || !selectedFile}>
        {busy ? <><LoaderCircle aria-hidden="true" className={styles.spin} /> Profiling source locally…</> : 'Profile source locally'}
      </button>
    </form>
  );
}
