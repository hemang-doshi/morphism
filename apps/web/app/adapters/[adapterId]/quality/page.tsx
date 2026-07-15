import { redirect } from 'next/navigation';

export default async function LegacyQualityRedirect({ params }: { params: Promise<{ adapterId: string }> }) {
  const { adapterId } = await params;
  redirect(`/integrations/${encodeURIComponent(adapterId)}/tests`);
}
