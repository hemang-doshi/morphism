import { Suspense } from 'react';

import { IntentRoute } from '@/features/onboarding/components/intent-route';

export default function NewIntegrationPage() {
  return <Suspense fallback={null}><IntentRoute /></Suspense>;
}
