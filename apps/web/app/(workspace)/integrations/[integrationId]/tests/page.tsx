import { TestsRoute } from '@/features/testing/components/tests-route';

export default async function IntegrationTestsPage({ params }: { params: Promise<{ integrationId: string }> }) {
  const { integrationId } = await params;
  return <TestsRoute integrationId={integrationId} />;
}
