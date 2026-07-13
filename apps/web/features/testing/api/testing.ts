import { apiRequest } from '@/features/shared/api/client';

import type { SafeTestResult } from '../components/test-readiness-summary';

type QualityResponse = {
  tests: Array<{ id: string; name: string; status: 'passed' | 'failed' | 'needs_expected'; blocking: boolean; detail: string }>;
  analysis: {
    blocking: boolean;
    issues: Array<{ ruleId: string; code: string; severity: 'error' | 'warning'; message: string; remediation: string }>;
    reconciliation: Array<{ id: string; passed: boolean; severity: 'error' | 'info'; message: string }>;
  };
};

function presentTests(response: QualityResponse): SafeTestResult[] {
  return [
    ...response.tests.map((test) => ({
      id: test.id,
      name: test.name,
      group: 'Contract test bench',
      status: test.status === 'passed' ? ('passed' as const) : test.status === 'failed' ? ('failed' as const) : ('warning' as const),
      blocking: test.blocking,
      detail: test.detail,
    })),
    ...response.analysis.issues.map((issue) => ({
      id: `issue:${issue.ruleId}:${issue.code}`,
      name: issue.code.replaceAll('_', ' '),
      group: 'Validation and policy',
      status: issue.severity === 'error' ? ('failed' as const) : ('warning' as const),
      blocking: issue.severity === 'error',
      detail: `${issue.message} ${issue.remediation}`.trim(),
    })),
    ...response.analysis.reconciliation.map((item) => ({
      id: `reconciliation:${item.id}`,
      name: item.id.replaceAll('_', ' '),
      group: 'Reconciliation',
      status: item.passed ? ('passed' as const) : item.severity === 'error' ? ('failed' as const) : ('warning' as const),
      blocking: !item.passed && item.severity === 'error',
      detail: item.message,
    })),
  ];
}

export const testingApi = {
  runSafeTests: (integrationId: string, signal?: AbortSignal) =>
    apiRequest(`/adapters/${encodeURIComponent(integrationId)}/quality`, {
      ...(signal ? { signal } : {}),
      parse: (value) => presentTests(value as QualityResponse),
    }),
};
