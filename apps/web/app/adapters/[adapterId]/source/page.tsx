import { redirect } from 'next/navigation';

export default async function LegacySourceRedirect({ params }: { params: Promise<{ adapterId: string }> }) {
  const { adapterId } = await params;
  redirect(`/integrations/${encodeURIComponent(adapterId)}/overview#contracts`);
}
