export type SafeBrowserFixtureContract = {
  readonly id: 'morphism-e2e-v1';
  readonly implementationState: 'contract-only';
  readonly activation: {
    readonly environment: 'test';
    readonly explicitFlagRequired: true;
    readonly productionImportForbidden: true;
  };
  readonly mayContain: readonly string[];
  readonly mustNeverContain: readonly string[];
  readonly capabilityRules: {
    readonly providerTransport: 'in-process-test-only';
    readonly externalCall: 'preview-and-confirmation-only-until-fixture-exists';
    readonly githubPullRequest: 'unsupported';
  };
};

/**
 * This is an executable boundary contract, not a fake provider or seeded success response.
 * A later test transport must satisfy it before pending data journeys can be activated.
 */
export const SAFE_BROWSER_FIXTURE_CONTRACT = {
  id: 'morphism-e2e-v1',
  implementationState: 'contract-only',
  activation: {
    environment: 'test',
    explicitFlagRequired: true,
    productionImportForbidden: true,
  },
  mayContain: [
    'synthetic contract names and field shapes',
    'deterministic checksums generated inside the isolated runtime',
    'redacted provider/model metadata',
    'test-only staging and production confirmation previews',
  ],
  mustNeverContain: [
    'real API keys or credentials',
    'raw provider prompts, responses, or hidden reasoning',
    'absolute filesystem paths',
    'real customer or production data',
    'fabricated GitHub pull request, live call, provider verification, or test success',
  ],
  capabilityRules: {
    providerTransport: 'in-process-test-only',
    externalCall: 'preview-and-confirmation-only-until-fixture-exists',
    githubPullRequest: 'unsupported',
  },
} as const satisfies SafeBrowserFixtureContract;
