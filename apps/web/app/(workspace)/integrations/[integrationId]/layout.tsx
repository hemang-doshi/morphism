import type { ReactNode } from 'react';

import { WorkspaceFrame } from '@/features/workspace/components/workspace-frame';

export default async function IntegrationLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ integrationId: string }>;
}) {
  const { integrationId } = await params;
  return <WorkspaceFrame integrationId={integrationId}>{children}</WorkspaceFrame>;
}
