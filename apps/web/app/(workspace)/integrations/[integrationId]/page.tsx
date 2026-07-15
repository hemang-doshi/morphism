import { redirect } from 'next/navigation';

export default async function IntegrationRedirect({
  params,
}: {
  params: Promise<{ integrationId: string }>;
}) {
  const { integrationId } = await params;
  redirect(`/integrations/${encodeURIComponent(integrationId)}/overview`);
}
