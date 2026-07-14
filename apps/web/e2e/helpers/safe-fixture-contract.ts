export type SafeBrowserFixtureContract = {
  readonly id: 'morphism-e2e-v1';
  readonly implementationState: 'executable-presentation-fixture';
  readonly activation: {
    readonly environment: 'test';
    readonly explicitFlagRequired: true;
    readonly providerTransportGate: {
      readonly nodeEnvironment: 'NODE_ENV=test';
      readonly featureFlag: 'MORPHISM_TEST_PROVIDER_TRANSPORT=1';
      readonly visibleTestLabelRequired: true;
      readonly externalNetworkForbidden: true;
    };
    readonly productionImportForbidden: true;
  };
  readonly mayContain: readonly string[];
  readonly mustNeverContain: readonly string[];
  readonly capabilityRules: {
    readonly providerTransport: 'dual-gated-labeled-in-process-test-success';
    readonly externalCall: 'test-only-staging-success-production-cancel';
    readonly githubPullRequest: 'unsupported';
  };
};

/**
 * The browser fixture supplies deterministic presentation data and explicit
 * provider failure/retry behavior. Provider success is permitted only through
 * the visibly labeled in-process transport when NODE_ENV=test and
 * MORPHISM_TEST_PROVIDER_TRANSPORT=1 are both present; it cannot make an
 * external provider request. The one successful live VerificationRun is bound
 * to the visibly labeled, opt-in staging capability used by Playwright; the
 * production fixture only previews and cancels.
 */
export const SAFE_BROWSER_FIXTURE_CONTRACT = {
  id: 'morphism-e2e-v1',
  implementationState: 'executable-presentation-fixture',
  activation: {
    environment: 'test',
    explicitFlagRequired: true,
    providerTransportGate: {
      nodeEnvironment: 'NODE_ENV=test',
      featureFlag: 'MORPHISM_TEST_PROVIDER_TRANSPORT=1',
      visibleTestLabelRequired: true,
      externalNetworkForbidden: true,
    },
    productionImportForbidden: true,
  },
  mayContain: [
    'synthetic contract names and field shapes',
    'deterministic checksums generated inside the isolated runtime',
    'synthetic redacted local-verification summaries for presentation testing',
    'visibly labeled in-process provider verification success behind both test gates',
    'strict test-only staging VerificationRun success after explicit confirmation',
    'redacted provider/model metadata',
    'test-only staging and production confirmation previews',
  ],
  mustNeverContain: [
    'real API keys or credentials',
    'raw provider prompts, responses, or hidden reasoning',
    'absolute filesystem paths',
    'real customer or production data',
    'production, external-network, or unlabeled provider verification success',
    'production or unlabeled live-call success',
    'fabricated connector or GitHub pull request success',
  ],
  capabilityRules: {
    providerTransport: 'dual-gated-labeled-in-process-test-success',
    externalCall: 'test-only-staging-success-production-cancel',
    githubPullRequest: 'unsupported',
  },
} as const satisfies SafeBrowserFixtureContract;
