'use client';

import { useQuery } from '@tanstack/react-query';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';

import { integrationQueryKeys, integrationsApi } from '@/features/integrations/api/integrations';

import styles from './creation.module.css';

export function VerifiedProviderGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const status = useQuery({
    queryKey: integrationQueryKeys.onboarding,
    queryFn: ({ signal }) => integrationsApi.onboardingStatus({ signal }),
    retry: 1,
  });
  useEffect(() => {
    if (!status.data || status.data.providerConfigured) return;
    const interruptedPath = `${pathname}${search ? `?${search}` : ''}`;
    router.replace(`/onboarding/provider?next=${encodeURIComponent(interruptedPath)}`);
  }, [pathname, router, search, status.data]);

  if (status.isPending) return <div className={styles.routeLoading} aria-busy="true"><p role="status">Checking provider configuration…</p></div>;
  if (status.error) return <section className={styles.routeError} role="alert"><h1>Provider status unavailable.</h1><button onClick={() => void status.refetch()}>Try again</button></section>;
  if (!status.data?.providerConfigured) return null;
  return children;
}
