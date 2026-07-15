import { Suspense } from 'react';

import { DecisionsRoute } from '@/features/decisions/components/decisions-route';

export default async function IntegrationDecisionsPage({
  params,
}: {
  params: Promise<{ integrationId: string }>;
}) {
  const { integrationId } = await params;
  return (
    <Suspense fallback={null}>
      <DecisionsRoute integrationId={integrationId} />
    </Suspense>
  );
}
