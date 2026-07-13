'use client';

import type { IntegrationRule } from '@morphism/domain';
import { useRouter, useSearchParams } from 'next/navigation';

import { creationDraftApi } from '@/features/onboarding/api/creation-draft';
import { CreationShell } from '@/features/onboarding/components/creation-shell';
import { VerifiedProviderGate } from '@/features/onboarding/components/provider-gate';

import { ContextRuleComposer } from './context-rule-composer';
import styles from './rules.module.css';

export function ContextRoute() {
  const router = useRouter();
  const integrationId = useSearchParams().get('integrationId');
  if (!integrationId) return <section className={styles.missing} role="alert"><h1>No recoverable Integration was selected.</h1><a href="/integrations/new">Start an Integration</a></section>;

  async function continueToBuild(rules: IntegrationRule[]) {
    await creationDraftApi.update(integrationId!, {
      contextRules: rules.map((rule) => ({ id: rule.id, text: rule.text })),
      currentStep: 'build',
    });
    router.push(`/integrations/new/build?integrationId=${encodeURIComponent(integrationId!)}`);
  }

  return (
    <VerifiedProviderGate>
      <CreationShell active="Context">
        <ContextRuleComposer integrationId={integrationId} onContinue={continueToBuild} />
      </CreationShell>
    </VerifiedProviderGate>
  );
}
