import { RulesWorkspace } from '@/features/rules/components/rules-workspace';

export default async function IntegrationRulesPage({
  params,
}: {
  params: Promise<{ integrationId: string }>;
}) {
  const { integrationId } = await params;
  return <RulesWorkspace integrationId={integrationId} />;
}
