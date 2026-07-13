'use client';

import { useRouter, useSearchParams } from 'next/navigation';

import type { IntegrationCreationDraft } from '@morphism/domain';
import { CreationShell } from './creation-shell';
import { IntentComposer } from './intent-composer';
import { VerifiedProviderGate } from './provider-gate';

export function IntentRoute() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const integrationId = searchParams.get('integrationId') ?? undefined;
  function continueToConfirmation(draft: IntegrationCreationDraft) {
    const id = draft.createdIntegrationId ?? integrationId;
    if (id) router.push(`/integrations/new/confirm?integrationId=${encodeURIComponent(id)}`);
  }
  return (
    <VerifiedProviderGate>
      <CreationShell active="Describe">
        <IntentComposer
          {...(integrationId ? { initialIntegrationId: integrationId } : {})}
          onInterpreted={continueToConfirmation}
        />
      </CreationShell>
    </VerifiedProviderGate>
  );
}
