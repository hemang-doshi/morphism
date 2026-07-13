'use client';

import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect } from 'react';

import { integrationQueryKeys, integrationsApi } from '../api/integrations';
import { filterIntegrations, type IntegrationFilter } from '../model/library';
import { IntegrationFilterBar } from './integration-filter-bar';
import { IntegrationList } from './integration-list';
import styles from './integration-library.module.css';

const filters = new Set<IntegrationFilter>([
  'all',
  'attention',
  'ready',
  'drafts',
  'updates',
  'archived',
]);

export function IntegrationLibrary() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedStatus = searchParams.get('status') as IntegrationFilter | null;
  const status = requestedStatus && filters.has(requestedStatus) ? requestedStatus : 'all';
  const query = searchParams.get('query')?.trim() ?? '';
  const onboarding = useQuery({
    queryKey: integrationQueryKeys.onboarding,
    queryFn: ({ signal }) => integrationsApi.onboardingStatus({ signal }),
    retry: 1,
  });
  const integrations = useQuery({
    queryKey: integrationQueryKeys.all,
    queryFn: ({ signal }) => integrationsApi.list({ signal }),
    enabled: onboarding.data?.providerConfigured === true,
    retry: 1,
  });

  useEffect(() => {
    if (!onboarding.data) return;
    if (!onboarding.data.providerConfigured) {
      router.replace('/onboarding/provider');
      return;
    }
    if (onboarding.data.integrationCount === 0 || integrations.data?.length === 0) {
      router.replace('/integrations/new');
    }
  }, [integrations.data, onboarding.data, router]);

  if (onboarding.isPending || (onboarding.data?.providerConfigured && integrations.isPending)) {
    return (
      <div className={styles.page} aria-busy="true">
        <div className={styles.loadingHeading} />
        <div className={styles.loadingRow} />
        <div className={styles.loadingRow} />
        <p className="sr-only" role="status">Loading Integrations</p>
      </div>
    );
  }

  const requestError = onboarding.error ?? integrations.error;
  if (requestError) {
    return (
      <section className={styles.errorState} role="alert">
        <p>Integration library unavailable</p>
        <h1>We couldn’t load this workspace.</h1>
        <p>{requestError instanceof Error ? requestError.message : 'Try the request again.'}</p>
        <button type="button" onClick={() => void Promise.all([onboarding.refetch(), integrations.refetch()])}>
          Try again
        </button>
      </section>
    );
  }

  if (!onboarding.data?.providerConfigured || !integrations.data?.length) return null;

  const visible = filterIntegrations(integrations.data, { status, query });
  return (
    <main className={styles.page}>
      <header className={styles.pageHeader}>
        <div>
          <p>Integration workspace</p>
          <h1>Integrations</h1>
          <span>Build, verify, and maintain the contracts connecting partner data to your systems.</span>
        </div>
        <a className={styles.newButton} href="/integrations/new">
          <Plus aria-hidden="true" size={16} /> New integration
        </a>
      </header>
      <IntegrationFilterBar active={status} query={query} />
      <IntegrationList integrations={visible} filtered={visible.length === 0} />
    </main>
  );
}
