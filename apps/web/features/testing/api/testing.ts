import { apiRequest } from '@/features/shared/api/client';
import {
  externalCallPreviewSchema,
  integrationDetailSchema,
  verificationRunSchema,
} from '@morphism/domain';

import type { SafeTestResult } from '../components/test-readiness-summary';

export type VerificationPresentation = {
  contractChecksum: string;
  completedAt: string | null;
  status: 'queued' | 'running' | 'passed' | 'failed' | 'cancelled';
  tests: SafeTestResult[];
};

function presentVerification(value: unknown): VerificationPresentation {
  const run = verificationRunSchema.parse(value);
  return {
    contractChecksum: run.contractChecksum,
    completedAt: run.completedAt,
    status: run.status,
    tests: run.summary.checks.map((test) => ({
      id: test.id,
      name: test.name,
      group: 'Contract test bench',
      status: test.status === 'passed' ? ('passed' as const) : test.status === 'failed' ? ('failed' as const) : ('warning' as const),
      blocking: test.blocking,
      detail: test.detail,
    })),
  };
}

function presentCurrentVerification(value: unknown): VerificationPresentation | null {
  const currentLocalRun = verificationRunSchema
    .array()
    .parse(value)
    .find((run) => run.kind === 'local');
  return currentLocalRun ? presentVerification(currentLocalRun) : null;
}

export const testingApi = {
  currentSafeTests: (integrationId: string, signal?: AbortSignal) =>
    apiRequest(`/integrations/${encodeURIComponent(integrationId)}/verification?current=true`, {
      ...(signal ? { signal } : {}),
      parse: presentCurrentVerification,
    }),
  runSafeTests: (integrationId: string, signal?: AbortSignal) =>
    apiRequest(`/integrations/${encodeURIComponent(integrationId)}/verification`, {
      method: 'POST',
      ...(signal ? { signal } : {}),
      parse: presentVerification,
    }),
  integrationName: (integrationId: string, signal?: AbortSignal) =>
    apiRequest(`/integrations/${encodeURIComponent(integrationId)}`, {
      ...(signal ? { signal } : {}),
      parse: (value) => integrationDetailSchema.parse(value).name,
    }),
  previewLiveVerification: (
    integrationId: string,
    environment: 'staging' | 'production',
  ) =>
    apiRequest(`/integrations/${encodeURIComponent(integrationId)}/live-verification/preview`, {
      method: 'POST',
      body: { environment },
      parse: (value) => externalCallPreviewSchema.parse(value),
    }),
  confirmLiveVerification: (integrationId: string, confirmationToken: string) =>
    apiRequest(`/integrations/${encodeURIComponent(integrationId)}/live-verification`, {
      method: 'POST',
      body: { confirmationToken },
      parse: (value) => verificationRunSchema.parse(value),
    }),
};
