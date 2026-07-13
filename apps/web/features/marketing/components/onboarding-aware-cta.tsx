'use client';

import { ArrowRight } from 'lucide-react';
import { useEffect, useState } from 'react';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://127.0.0.1:4100/api/v1';

type OnboardingStatus = {
  providerConfigured: boolean;
  integrationCount: number;
  nextRoute: '/onboarding/provider' | '/integrations/new' | '/integrations';
};

export function OnboardingAwareCta() {
  const [destination, setDestination] = useState('/onboarding/provider');
  const [label, setLabel] = useState('Build your first integration');

  useEffect(() => {
    const controller = new AbortController();

    void fetch(`${API_BASE_URL}/onboarding/status`, {
      credentials: 'include',
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) return null;
        return (await response.json()) as OnboardingStatus;
      })
      .then((status) => {
        if (!status) return;
        setDestination(status.nextRoute);
        setLabel(status.integrationCount > 0 ? 'Open integrations' : 'Build your first integration');
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') return;
      });

    return () => controller.abort();
  }, []);

  return (
    <a className="morphism-hero-primary" href={destination}>
      {label}
      <ArrowRight aria-hidden="true" size={17} />
    </a>
  );
}
