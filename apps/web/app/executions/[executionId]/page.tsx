import { redirect } from 'next/navigation';

export default async function LegacyExecutionDetailRedirect({
  params,
}: {
  params: Promise<{ executionId: string }>;
}) {
  const { executionId } = await params;
  redirect(`/activity/executions/${encodeURIComponent(executionId)}`);
}
