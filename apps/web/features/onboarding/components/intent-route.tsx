'use client';

import { useQuery } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect } from 'react';

import type { IntegrationCreationDraft } from '@morphism/domain';
import { creationDraftApi } from '../api/creation-draft';
import { CreationShell } from './creation-shell';
import { IntentComposer } from './intent-composer';
import { VerifiedProviderGate } from './provider-gate';

function recoveredStepHref(
  step: IntegrationCreationDraft['currentStep'],
  integrationId: string,
): string | null {
  if (step === 'intent') return null;
  return `/integrations/new/${step}?integrationId=${encodeURIComponent(integrationId)}`;
}

export function IntentRoute() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const integrationId = searchParams.get('integrationId') ?? undefined;
  const recoveredDraft = useQuery({
    queryKey: ['integration-creation-draft', integrationId],
    queryFn: ({ signal }) => creationDraftApi.get(integrationId!, { signal }),
    enabled: Boolean(integrationId),
    retry: 1,
  });
  const resumeHref =
    integrationId && recoveredDraft.data
      ? recoveredStepHref(recoveredDraft.data.currentStep, integrationId)
      : null;

  useEffect(() => {
    if (resumeHref) router.replace(resumeHref);
  }, [resumeHref, router]);

  function continueToConfirmation(draft: IntegrationCreationDraft) {
    const id = draft.createdIntegrationId ?? integrationId;
    if (id) router.push(`/integrations/new/confirm?integrationId=${encodeURIComponent(id)}`);
  }
  return (
    <VerifiedProviderGate>
      {integrationId && recoveredDraft.isPending ? (
        <div aria-busy="true"><p role="status">Restoring saved Integration…</p></div>
      ) : recoveredDraft.error ? (
        <section role="alert">
          <h1>Saved Integration unavailable.</h1>
          <p>{recoveredDraft.error instanceof Error ? recoveredDraft.error.message : 'Try the request again.'}</p>
          <button type="button" onClick={() => void recoveredDraft.refetch()}>Try again</button>
        </section>
      ) : resumeHref ? (
        <div aria-busy="true"><p role="status">Continuing saved Integration…</p></div>
      ) : (
        <CreationShell active="Describe">
          <IntentComposer
            {...(integrationId ? { initialIntegrationId: integrationId } : {})}
            {...(recoveredDraft.data ? { initialGoal: recoveredDraft.data.goal } : {})}
            onInterpreted={continueToConfirmation}
          />
        </CreationShell>
      )}
    </VerifiedProviderGate>
  );
}
