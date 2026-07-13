import { redirect } from 'next/navigation';

export default async function LegacyMappingRedirect({ params }: { params: Promise<{ adapterId: string }> }) {
  const { adapterId } = await params;
  redirect(`/integrations/${encodeURIComponent(adapterId)}/decisions`);
}
