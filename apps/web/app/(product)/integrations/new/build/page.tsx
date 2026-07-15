import { Suspense } from 'react';

import { BuildRoute } from '@/features/onboarding/components/build-route';

export default function IntegrationBuildPage() {
  return <Suspense fallback={null}><BuildRoute /></Suspense>;
}
