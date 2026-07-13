import type { IntegrationDetail, IntegrationNextAction, IntegrationStatus } from '@morphism/domain';

export const statusPresentation: Record<
  IntegrationStatus,
  { label: string; tone: 'neutral' | 'warning' | 'danger' | 'info' | 'success' }
> = {
  drafting: { label: 'Drafting', tone: 'neutral' },
  needs_review: { label: 'Needs review', tone: 'warning' },
  tests_failing: { label: 'Tests failing', tone: 'danger' },
  ready_for_live_verification: { label: 'Ready for live verification', tone: 'info' },
  ready: { label: 'Ready', tone: 'success' },
  update_available: { label: 'Update available', tone: 'warning' },
  archived: { label: 'Archived', tone: 'neutral' },
};

export function readinessMessage(
  integration: Pick<
    IntegrationDetail,
    'status' | 'openDecisionCount' | 'blockingFailureCount' | 'approvedVersion'
  >,
) {
  switch (integration.status) {
    case 'drafting':
      return 'Building the first version of your Integration.';
    case 'needs_review':
      return `Morphism built the first version. Review ${integration.openDecisionCount} ${integration.openDecisionCount === 1 ? 'decision' : 'decisions'} before testing.`;
    case 'tests_failing':
      return `${integration.blockingFailureCount} ${integration.blockingFailureCount === 1 ? 'failure blocks' : 'failures block'} approval.`;
    case 'ready_for_live_verification':
      return 'Your Integration is locally verified. A live request still requires confirmation.';
    case 'ready':
      return 'Integration ready.';
    case 'update_available':
      return `A new draft is ready. ${integration.approvedVersion ? `v${integration.approvedVersion}` : 'The approved version'} remains approved.`;
    case 'archived':
      return 'This Integration is archived. Its approved versions remain unchanged.';
  }
}

export const nextActionPresentation: Record<
  IntegrationNextAction,
  { label: string; suffix: string }
> = {
  continue_setup: { label: 'Continue setup', suffix: '/overview' },
  review_decisions: { label: 'Review decisions', suffix: '/decisions' },
  resolve_tests: { label: 'Resolve failures', suffix: '/tests' },
  run_live_verification: { label: 'Review live verification', suffix: '/tests' },
  review_update: { label: 'Review update', suffix: '/versions' },
  approve_version: { label: 'Approve version', suffix: '/versions' },
  create_pull_request: { label: 'Create pull request', suffix: '/export' },
  download_package: { label: 'Download package', suffix: '/export' },
  open: { label: 'Open Integration', suffix: '/overview' },
};

export function integrationActionHref(integrationId: string, action: IntegrationNextAction) {
  return `/integrations/${encodeURIComponent(integrationId)}${nextActionPresentation[action].suffix}`;
}
