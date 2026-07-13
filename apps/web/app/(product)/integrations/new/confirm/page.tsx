import { Suspense } from 'react';

import { ConfirmationRoute } from '@/features/onboarding/components/confirmation-route';

export default function ConfirmIntegrationPage() {
  return <Suspense fallback={null}><ConfirmationRoute /></Suspense>;
}
