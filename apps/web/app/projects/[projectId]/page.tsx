import { redirect } from 'next/navigation';

export default async function LegacyProjectRedirect({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;
  redirect(`/integrations?collection=${encodeURIComponent(projectId)}`);
}
