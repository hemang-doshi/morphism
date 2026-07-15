import { VersionsRoute } from '@/features/versions/components/versions-route';

export default async function IntegrationVersionsPage({ params }: { params: Promise<{ integrationId: string }> }) {
  const { integrationId } = await params;
  return <VersionsRoute integrationId={integrationId} />;
}
