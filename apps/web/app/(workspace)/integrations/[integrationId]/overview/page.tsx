import { OverviewRoute } from '@/features/workspace/components/overview-route';

export default async function IntegrationOverviewPage({
  params,
}: {
  params: Promise<{ integrationId: string }>;
}) {
  const { integrationId } = await params;
  return <OverviewRoute integrationId={integrationId} />;
}
