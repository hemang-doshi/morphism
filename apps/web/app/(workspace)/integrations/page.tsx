import { Suspense } from 'react';

import { IntegrationLibrary } from '@/features/integrations/components/integration-library';

export default function IntegrationsPage() {
  return (
    <Suspense fallback={null}>
      <IntegrationLibrary />
    </Suspense>
  );
}
