'use client';

import { useQuery } from '@tanstack/react-query';
import { ArrowRight } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { apiRequest } from '@/features/shared/api/client';
import { creationDraftApi } from '@/features/onboarding/api/creation-draft';
import { CreationShell } from '@/features/onboarding/components/creation-shell';
import { VerifiedProviderGate } from '@/features/onboarding/components/provider-gate';

import type { SavedSchema, SchemaMode, SourceContractArtifact } from '../api/contracts';
import type { ContractMethodId } from '../model/capabilities';
import { ContractMethodPicker } from './contract-method-picker';
import { FileContractImport } from './file-contract-import';
import { RepresentativeJsonImport } from './representative-json-import';
import { SchemaEditor } from './schema-editor';
import styles from './contract-import.module.css';

type SecurityStatus = { retentionAvailable: boolean };
type SecurityStatusClient = (options?: { signal?: AbortSignal }) => Promise<SecurityStatus>;

const defaultSecurityStatusClient: SecurityStatusClient = ({ signal } = {}) =>
  apiRequest<SecurityStatus>('/security/status', {
    ...(signal ? { signal } : {}),
  });

export function nextSourceAcquisition(method: ContractMethodId): {
  method: ContractMethodId;
  ready: SourceContractArtifact | null;
} {
  return { method, ready: null };
}

export function SourceContractRoute({
  securityClient = defaultSecurityStatusClient,
}: {
  securityClient?: SecurityStatusClient;
} = {}) {
  const router = useRouter();
  const integrationId = useSearchParams().get('integrationId');
  const [acquisition, setAcquisition] = useState(() => nextSourceAcquisition('file_upload'));
  const { method, ready } = acquisition;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const security = useQuery({
    queryKey: ['security-status'],
    queryFn: ({ signal }) => securityClient({ signal }),
    retry: 1,
  });

  if (!integrationId) return <MissingIntegration />;
  async function continueToDestination() {
    if (!integrationId || !ready) return;
    setBusy(true);
    setError('');
    try {
      await creationDraftApi.update(integrationId, {
        sourceArtifactId: ready.id,
        currentStep: 'destination',
      });
      router.push(`/integrations/new/destination?integrationId=${encodeURIComponent(integrationId)}`);
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : 'The source progress could not be saved.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <VerifiedProviderGate>
      <CreationShell active="Source">
        <section className={styles.acquisition}>
          <header><p>Source contract</p><h1>How would you like to define the source?</h1><span>Use the strongest representation you actually have. Morphism profiles it locally before any AI request.</span></header>
          <ContractMethodPicker
            side="source"
            selected={method}
            onSelect={(next) => setAcquisition(nextSourceAcquisition(next))}
          />
          {method === 'file_upload' && security.isPending ? (
            <p aria-busy="true" role="status">Checking local retention security…</p>
          ) : null}
          {method === 'file_upload' && security.error ? (
            <section className={styles.error} role="alert">
              <p>{security.error instanceof Error ? security.error.message : 'Security status is unavailable.'}</p>
              <button type="button" onClick={() => void security.refetch()}>Try again</button>
            </section>
          ) : null}
          {method === 'file_upload' && security.data ? (
            <FileContractImport
              integrationId={integrationId}
              retentionAvailable={security.data.retentionAvailable}
              onReady={(artifact) => setAcquisition((current) => ({ ...current, ready: artifact }))}
            />
          ) : null}
          {method === 'representative_json' ? (
            <RepresentativeJsonImport
              integrationId={integrationId}
              onReady={(artifact) => setAcquisition((current) => ({ ...current, ready: artifact }))}
            />
          ) : null}
          {error ? <p className={styles.error} role="alert">{error}</p> : null}
          {ready ? <button className={styles.continueButton} disabled={busy} onClick={() => void continueToDestination()}>{busy ? 'Saving source…' : 'Continue to destination'} <ArrowRight aria-hidden="true" size={15} /></button> : null}
        </section>
      </CreationShell>
    </VerifiedProviderGate>
  );
}

export function DestinationContractRoute() {
  const router = useRouter();
  const integrationId = useSearchParams().get('integrationId');
  const [method, setMethod] = useState<ContractMethodId>('json_schema');
  const [saved, setSaved] = useState<SavedSchema | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!integrationId) return <MissingIntegration />;
  const initialMode: SchemaMode = method === 'visual_builder' ? 'visual' : method === 'representative_json' ? 'sample' : 'json_schema';
  async function continueToContext() {
    if (!integrationId || !saved) return;
    setBusy(true);
    setError('');
    try {
      await creationDraftApi.update(integrationId, {
        targetSchemaId: saved.targetSchemaId,
        currentStep: 'context',
      });
      router.push(`/integrations/new/context?integrationId=${encodeURIComponent(integrationId)}`);
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : 'The destination progress could not be saved.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <VerifiedProviderGate>
      <CreationShell active="Destination">
        <section className={styles.acquisition}>
          <header><p>Destination contract</p><h1>What should a valid destination look like?</h1><span>Import JSON Schema, paste one representative object, or build the real field contract visually.</span></header>
          <ContractMethodPicker side="destination" selected={method} onSelect={(next) => { setMethod(next); setSaved(null); }} />
          <SchemaEditor key={method} integrationId={integrationId} initialMode={initialMode} onSaved={setSaved} />
          {error ? <p className={styles.error} role="alert">{error}</p> : null}
          {saved ? <button className={styles.continueButton} disabled={busy} onClick={() => void continueToContext()}>{busy ? 'Saving destination…' : 'Continue to optional context'} <ArrowRight aria-hidden="true" size={15} /></button> : null}
        </section>
      </CreationShell>
    </VerifiedProviderGate>
  );
}

function MissingIntegration() {
  return <section className={styles.missing} role="alert"><h1>No recoverable Integration was selected.</h1><a href="/integrations/new">Start an Integration</a></section>;
}
