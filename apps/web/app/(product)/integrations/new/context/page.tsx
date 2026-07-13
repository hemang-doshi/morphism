import { Suspense } from 'react';

import { ContextRoute } from '@/features/rules/components/context-route';

export default function IntegrationContextPage() {
  return <Suspense fallback={null}><ContextRoute /></Suspense>;
}
