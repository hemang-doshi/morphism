import { ExecutionDetailView } from '@/features/activity/components/execution-detail-view';

export default async function ActivityExecutionPage({
  params,
}: {
  params: Promise<{ executionId: string }>;
}) {
  const { executionId } = await params;
  return <ExecutionDetailView executionId={executionId} />;
}
