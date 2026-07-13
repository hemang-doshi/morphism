import { ExportRoute } from '@/features/export/components/export-route';

export default async function IntegrationExportPage({
  params,
}: {
  params: Promise<{ integrationId: string }>;
}) {
  const { integrationId } = await params;
  return <ExportRoute integrationId={integrationId} />;
}
