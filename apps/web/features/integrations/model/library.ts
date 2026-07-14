import type { IntegrationNextAction, IntegrationStatus, IntegrationSummary } from '@morphism/domain';

export type IntegrationFilter = 'all' | 'attention' | 'ready' | 'drafts' | 'updates' | 'archived';

const statusGroups: Record<Exclude<IntegrationFilter, 'all'>, ReadonlySet<IntegrationStatus>> = {
  attention: new Set(['needs_review', 'tests_failing', 'ready_for_live_verification']),
  ready: new Set(['ready']),
  drafts: new Set(['drafting']),
  updates: new Set(['update_available']),
  archived: new Set(['archived']),
};

export function integrationLibraryRedirect(status: {
  providerConfigured: boolean;
  integrationCount: number;
}): '/onboarding/provider' | '/integrations/new' | null {
  if (!status.providerConfigured) return '/onboarding/provider';
  if (status.integrationCount === 0) return '/integrations/new';
  return null;
}

export function filterIntegrations(
  integrations: IntegrationSummary[],
  filter: { status: IntegrationFilter; query: string },
): IntegrationSummary[] {
  const query = filter.query.trim().toLocaleLowerCase();
  return integrations.filter((integration) => {
    const inStatus =
      filter.status === 'all' || statusGroups[filter.status].has(integration.status);
    if (!inStatus) return false;
    if (!query) return true;
    return [
      integration.name,
      integration.purpose,
      integration.source?.label,
      integration.source?.format,
      integration.destination?.label,
      integration.destination?.format,
    ]
      .filter(Boolean)
      .some((value) => value!.toLocaleLowerCase().includes(query));
  });
}

export const statusPresentation: Record<IntegrationStatus, { label: string; tone: string }> = {
  drafting: { label: 'Drafting', tone: 'neutral' },
  needs_review: { label: 'Needs review', tone: 'attention' },
  tests_failing: { label: 'Tests failing', tone: 'danger' },
  ready_for_live_verification: { label: 'Ready to verify', tone: 'info' },
  ready: { label: 'Ready', tone: 'success' },
  update_available: { label: 'Update available', tone: 'accent' },
  archived: { label: 'Archived', tone: 'neutral' },
};

export const nextActionPresentation: Record<
  IntegrationNextAction,
  { label: string; path: (id: string) => string }
> = {
  continue_setup: {
    label: 'Continue setup',
    path: (id) => `/integrations/new?integrationId=${encodeURIComponent(id)}`,
  },
  review_decisions: {
    label: 'Review decisions',
    path: (id) => `/integrations/${encodeURIComponent(id)}/decisions`,
  },
  resolve_tests: {
    label: 'Resolve failures',
    path: (id) => `/integrations/${encodeURIComponent(id)}/tests`,
  },
  run_live_verification: {
    label: 'Verify live',
    path: (id) => `/integrations/${encodeURIComponent(id)}/tests?mode=live`,
  },
  review_update: {
    label: 'Review update',
    path: (id) => `/integrations/${encodeURIComponent(id)}/versions`,
  },
  approve_version: {
    label: 'Approve version',
    path: (id) => `/integrations/${encodeURIComponent(id)}/versions?action=approve`,
  },
  create_pull_request: {
    label: 'Create pull request',
    path: (id) => `/integrations/${encodeURIComponent(id)}/export`,
  },
  download_package: {
    label: 'Download package',
    path: (id) => `/integrations/${encodeURIComponent(id)}/export`,
  },
  open: {
    label: 'Open integration',
    path: (id) => `/integrations/${encodeURIComponent(id)}/overview`,
  },
};
