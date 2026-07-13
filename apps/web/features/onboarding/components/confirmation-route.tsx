'use client';

import { useQuery } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';

import { creationDraftApi } from '../api/creation-draft';
import { CreationShell } from './creation-shell';
import { SourceDestinationConfirmation } from './source-destination-confirmation';
import { VerifiedProviderGate } from './provider-gate';
import styles from './creation.module.css';

export function ConfirmationRoute() {
  const router = useRouter();
  const integrationId = useSearchParams().get('integrationId');
  const draft = useQuery({
    queryKey: ['integration-creation-draft', integrationId],
    queryFn: () => creationDraftApi.get(integrationId!),
    enabled: Boolean(integrationId),
    retry: 1,
  });

  if (!integrationId) {
    return <section className={styles.routeError}><h1>No recoverable Integration was selected.</h1><a href="/integrations/new">Start an Integration</a></section>;
  }
  if (draft.isPending) return <section className={styles.routeLoading} aria-busy="true"><p role="status">Loading your saved interpretation…</p></section>;
  if (draft.error || !draft.data) return <section className={styles.routeError} role="alert"><h1>We couldn’t load this proposal.</h1><p>{draft.error?.message}</p><button onClick={() => void draft.refetch()}>Try again</button></section>;

  return (
    <VerifiedProviderGate>
      <CreationShell active="Confirm">
        <SourceDestinationConfirmation
          draft={draft.data}
          onConfirm={async (value) => {
            await creationDraftApi.update(integrationId, {
              sourceDescriptor: value.sourceDescriptor,
              destinationDescriptor: value.destinationDescriptor,
              currentStep: 'source',
            });
            router.push(`/integrations/new/source?integrationId=${encodeURIComponent(integrationId)}`);
          }}
        />
      </CreationShell>
    </VerifiedProviderGate>
  );
}
