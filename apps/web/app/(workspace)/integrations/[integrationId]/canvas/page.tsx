import { Suspense } from 'react';

import { CanvasRoute } from '@/features/canvas/components/canvas-route';

export default async function IntegrationCanvasPage({
  params,
}: {
  params: Promise<{ integrationId: string }>;
}) {
  const { integrationId } = await params;
  return (
    <Suspense fallback={null}>
      <CanvasRoute integrationId={integrationId} />
    </Suspense>
  );
}
