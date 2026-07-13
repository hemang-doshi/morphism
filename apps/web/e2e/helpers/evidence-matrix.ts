export type EvidenceState = 'pending-data-fixture' | 'pending-visual-review';

export type VisualCoverageEntry = {
  readonly id: string;
  readonly label: string;
  readonly path: string;
  readonly state: EvidenceState;
  readonly reason: string;
};

export const visualCoverageMatrix: readonly VisualCoverageEntry[] = [
  {
    id: 'landing',
    label: 'Landing',
    path: '/',
    state: 'pending-visual-review',
    reason: 'The route exists, but approved baselines wait for the production shell and final visual review.',
  },
  {
    id: 'provider-onboarding',
    label: 'Provider onboarding',
    path: '/onboarding/provider',
    state: 'pending-visual-review',
    reason: 'The route exists, but provider/error states and final visual review are not stable yet.',
  },
  {
    id: 'integration-library',
    label: 'Integration library',
    path: '/integrations',
    state: 'pending-data-fixture',
    reason: 'Requires the deterministic Integration fixture and final library route.',
  },
  {
    id: 'intent',
    label: 'Creation intent',
    path: '/integrations/new',
    state: 'pending-data-fixture',
    reason: 'Requires a recoverable server draft owned by the isolated browser fixture.',
  },
  {
    id: 'endpoint-confirmation',
    label: 'Endpoint confirmation',
    path: '/integrations/new/confirm',
    state: 'pending-data-fixture',
    reason: 'Requires an interpreted intent fixture; no provider interpretation result is fabricated.',
  },
  {
    id: 'source-contract',
    label: 'Source contract import',
    path: '/integrations/new/source',
    state: 'pending-data-fixture',
    reason: 'Requires a real profiled source fixture in the isolated runtime.',
  },
  {
    id: 'destination-contract',
    label: 'Destination contract import',
    path: '/integrations/new/destination',
    state: 'pending-data-fixture',
    reason: 'Requires a persisted destination schema attached to the recoverable draft.',
  },
  {
    id: 'context',
    label: 'Optional context and rules',
    path: '/integrations/new/context',
    state: 'pending-data-fixture',
    reason: 'Requires the context route and closed rule fixture.',
  },
  {
    id: 'build',
    label: 'Build progress',
    path: '/integrations/new/build',
    state: 'pending-data-fixture',
    reason: 'Requires an in-process test transport and persistent build task; no provider success is fabricated.',
  },
  {
    id: 'overview',
    label: 'Integration overview',
    path: '/integrations/int_fixture',
    state: 'pending-data-fixture',
    reason: 'Requires the deterministic Integration fixture and readiness presenter.',
  },
  {
    id: 'decisions',
    label: 'Decisions',
    path: '/integrations/int_fixture/decisions',
    state: 'pending-data-fixture',
    reason: 'Requires consequential decisions written through to the seeded draft.',
  },
  {
    id: 'canvas',
    label: 'Canvas',
    path: '/integrations/int_fixture/canvas',
    state: 'pending-data-fixture',
    reason: 'Requires synchronized contract and decision fixtures plus semantic-list parity.',
  },
  {
    id: 'tests',
    label: 'Tests',
    path: '/integrations/int_fixture/tests',
    state: 'pending-data-fixture',
    reason: 'Requires a persisted, redacted verification run; no test result is fabricated.',
  },
  {
    id: 'rules',
    label: 'Context and rules',
    path: '/integrations/int_fixture/rules',
    state: 'pending-data-fixture',
    reason: 'Requires a closed TransformNode/ValidationRule fixture and impact state.',
  },
  {
    id: 'versions',
    label: 'Versions',
    path: '/integrations/int_fixture/versions',
    state: 'pending-data-fixture',
    reason: 'Requires immutable published and substantive-draft fixtures.',
  },
  {
    id: 'export',
    label: 'Export',
    path: '/integrations/int_fixture/export',
    state: 'pending-data-fixture',
    reason: 'Requires an approved fixture and real package manifest; GitHub success is never substituted.',
  },
  {
    id: 'connections',
    label: 'Connections',
    path: '/connections',
    state: 'pending-visual-review',
    reason: 'Requires final capability-honest empty-state copy and visual review.',
  },
  {
    id: 'activity',
    label: 'Activity',
    path: '/activity',
    state: 'pending-data-fixture',
    reason: 'Requires redacted execution, verification, AI-call metadata, and audit fixtures.',
  },
  {
    id: 'settings',
    label: 'Settings',
    path: '/settings',
    state: 'pending-visual-review',
    reason: 'Requires final provider/privacy/workspace parity and visual review.',
  },
] as const;

export type JourneyCoverageEntry = {
  readonly id: string;
  readonly label: string;
  readonly state: 'covered-elsewhere' | 'pending-data-fixture' | 'pending-capability-fixture';
  readonly evidence: string;
};

export const journeyCoverageMatrix: readonly JourneyCoverageEntry[] = [
  {
    id: 'fresh-workspace',
    label: 'Fresh workspace through provider, build, decisions, tests, approval, and download',
    state: 'pending-data-fixture',
    evidence: 'Needs isolated runtime seed plus test-only provider transport.',
  },
  {
    id: 'keyboard-decisions',
    label: 'Returning-user keyboard decision resolution',
    state: 'pending-data-fixture',
    evidence: 'Needs seeded needs-review Integration and final Decisions surface.',
  },
  {
    id: 'rule-impact',
    label: 'Timezone rule addition and version impact',
    state: 'pending-data-fixture',
    evidence: 'Needs closed rule parser/materialization fixture.',
  },
  {
    id: 'contract-drift',
    label: 'Contract drift into a new draft',
    state: 'pending-data-fixture',
    evidence: 'Needs raw-permitted drift fixture and immutable approved version.',
  },
  {
    id: 'staging-confirmation',
    label: 'Staging external-call confirmation',
    state: 'pending-capability-fixture',
    evidence: 'Needs the explicit test-only connector capability; production remains unsupported.',
  },
  {
    id: 'production-cancel',
    label: 'Production confirmation cancellation',
    state: 'pending-capability-fixture',
    evidence: 'Needs the same test-only capability with production guard; no external call may run.',
  },
  {
    id: 'preferences',
    label: 'Dark and compact preference persistence',
    state: 'covered-elsewhere',
    evidence: 'apps/web/e2e/preferences.spec.ts',
  },
  {
    id: 'mobile-review',
    label: 'Mobile creation and decision review',
    state: 'pending-data-fixture',
    evidence: 'Needs final creation and Decisions routes under the mobile project.',
  },
  {
    id: 'legacy-redirects',
    label: 'Every legacy redirect',
    state: 'covered-elsewhere',
    evidence: 'apps/web/e2e/legacy-routes.spec.ts (activated only after parity routes exist).',
  },
  {
    id: 'provider-recovery',
    label: 'Provider failure, retry, and session-key restart recovery',
    state: 'pending-capability-fixture',
    evidence: 'Needs the test-only provider transport and restart orchestration.',
  },
] as const;
