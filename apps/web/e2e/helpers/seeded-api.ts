import type { Page, Route } from '@playwright/test';

const API_ORIGIN = process.env.MORPHISM_E2E_API_ORIGIN ?? 'http://127.0.0.1:4400';
const WEB_ORIGIN = process.env.MORPHISM_E2E_WEB_ORIGIN ?? 'http://127.0.0.1:3300';
const API_PATTERN = `${API_ORIGIN}/api/v1/**`;
const FIXED_TIME = '2026-07-14T08:30:00.000Z';
const NEXT_TIME = '2026-07-14T09:15:00.000Z';
const INTEGRATION_ID = 'adp_sample';
const DRAFT_CHECKSUM = `sha256:${'d'.repeat(64)}`;

const capabilities = {
  contracts: [
    {
      kind: 'file',
      direction: 'source',
      status: 'available',
      inputMethods: ['csv', 'tsv', 'xlsx', 'json', 'ndjson'],
      requiresConnection: false,
      recommendedRank: 1,
      description: 'Import a local structured data file.',
    },
    {
      kind: 'json_schema',
      direction: 'destination',
      status: 'available',
      inputMethods: ['paste', 'visual_builder'],
      requiresConnection: false,
      recommendedRank: 1,
      description: 'Import or construct a destination JSON Schema.',
    },
    {
      kind: 'generated_code',
      direction: 'destination',
      status: 'available',
      inputMethods: ['typescript_package'],
      requiresConnection: false,
      recommendedRank: 10,
      description: 'Download the approved TypeScript Integration package.',
    },
  ],
  githubPullRequest: false,
  liveVerification: false,
  packageDownload: true,
} as const;

const integrationSummary = {
  id: INTEGRATION_ID,
  name: 'Supplier catalogue to Marketplace Product',
  purpose: 'Normalize supplier catalogue rows into the marketplace product contract.',
  source: { label: 'Supplier catalogue', kind: 'file', format: 'XLSX' },
  destination: { label: 'Marketplace Product', kind: 'json_schema', format: 'JSON Schema' },
  status: 'needs_review',
  nextAction: 'review_decisions',
  openDecisionCount: 2,
  blockingFailureCount: 0,
  warningCount: 1,
  activeDraftVersion: '1.3.0-draft',
  approvedVersion: '1.2.0',
  lastVerifiedAt: FIXED_TIME,
  lastExportedAt: FIXED_TIME,
  updatedAt: NEXT_TIME,
} as const;

const readiness = {
  status: 'needs_review',
  nextAction: 'review_decisions',
  setupComplete: true,
  buildInProgress: false,
  openDecisionCount: 2,
  blockingFailureCount: 0,
  warningCount: 1,
  hasApprovedVersion: true,
  draftHasSubstantiveChanges: true,
  liveVerificationAvailable: false,
  liveVerificationRequired: false,
  liveVerificationPassed: false,
} as const;

const integrationDetail = { ...integrationSummary, readiness, capabilities } as const;

const workspaceSession = {
  workspace: {
    id: 'org_local',
    name: 'Morphism',
    mode: 'personal',
    policy: { approval: 'self' },
  },
  actor: {
    id: 'usr_local',
    email: 'local@morphism.dev',
    displayName: 'Local owner',
    role: 'owner',
    rawDataAccess: true,
  },
} as const;

const creationDraft = {
  id: 'icd_sample',
  goal: 'Transform supplier catalogue rows into marketplace products.',
  sourceDescriptor: { label: 'Supplier catalogue', kind: 'file', format: 'XLSX' },
  destinationDescriptor: {
    label: 'Marketplace Product',
    kind: 'json_schema',
    format: 'JSON Schema',
  },
  sourceArtifactId: 'src_sample',
  targetSchemaId: 'tgt_sample',
  contextRules: [{ id: 'draft-rule-currency', text: 'Normalize currency to ISO 4217.' }],
  currentStep: 'build',
  createdIntegrationId: INTEGRATION_ID,
  updatedAt: NEXT_TIME,
} as const;

const decisions = [
  {
    id: 'mapping:currency',
    integrationId: INTEGRATION_ID,
    title: 'Confirm the currency source',
    question: 'Should currency_code populate price.currency?',
    category: 'semantic_conflict',
    severity: 'blocking',
    status: 'open',
    recommendation: {
      id: 'accept',
      label: 'Accept recommendation',
      description: 'Map currency_code directly and validate it against ISO 4217.',
      recommended: true,
    },
    options: [
      {
        id: 'accept',
        label: 'Accept recommendation',
        description: 'Use the proposed direct mapping.',
        recommended: true,
      },
      {
        id: 'defer',
        label: 'Keep unresolved',
        description: 'Leave this decision open and block approval.',
        recommended: false,
      },
    ],
    sourceRefs: [{ path: 'currency_code', label: 'currency_code' }],
    destinationRefs: [{ path: 'price.currency', label: 'price.currency' }],
    evidence: [
      { label: 'Compatible types', value: 'string → string' },
      { label: 'Observed format', value: 'Three-letter uppercase code' },
    ],
    consequences: [
      { optionId: 'accept', description: 'The active draft mapping and safe tests change.' },
      { optionId: 'defer', description: 'Version approval remains blocked.' },
    ],
    affectedArtifacts: [
      { kind: 'mapping', id: 'map_currency' },
      { kind: 'test', id: 'currency_enum' },
    ],
    canPromoteToRule: true,
  },
  {
    id: 'mapping:sku',
    integrationId: INTEGRATION_ID,
    title: 'Resolve missing product identifier',
    question: 'Which source field is the durable destination SKU?',
    category: 'required_field',
    severity: 'blocking',
    status: 'open',
    recommendation: null,
    options: [
      {
        id: 'supplier_sku',
        label: 'Use supplier_sku',
        description: 'Treat the supplier SKU as the destination identifier.',
        recommended: false,
      },
      {
        id: 'defer',
        label: 'Keep unresolved',
        description: 'Leave the required target unresolved.',
        recommended: false,
      },
    ],
    sourceRefs: [
      { path: 'supplier_sku', label: 'supplier_sku' },
      { path: 'legacy_id', label: 'legacy_id' },
    ],
    destinationRefs: [{ path: 'sku', label: 'sku' }],
    evidence: [{ label: 'Destination requirement', value: 'sku is required and unique' }],
    consequences: [
      { optionId: 'supplier_sku', description: 'Generated code uses supplier_sku as sku.' },
      { optionId: 'defer', description: 'The draft cannot be approved.' },
    ],
    affectedArtifacts: [
      { kind: 'mapping', id: 'map_sku' },
      { kind: 'code', id: 'adapter.ts' },
    ],
    canPromoteToRule: false,
  },
] as const;

const activeRule = {
  id: 'rule_currency',
  integrationId: INTEGRATION_ID,
  text: 'Normalize currency to ISO 4217 uppercase codes.',
  structured: { kind: 'transform', operation: 'uppercase', target: 'price.currency' },
  status: 'active',
  origin: 'user',
  sourceDecisionId: null,
  revision: 1,
  createdAt: FIXED_TIME,
  updatedAt: FIXED_TIME,
} as const;

const execution = {
  id: 'exe_sample',
  contractVersionId: 'ctv_published',
  status: 'completed',
  production: false,
  outputFormat: 'json',
  inputFilename: 'supplier_catalogue_v1.xlsx',
  inputChecksum: 'sha256:inputfixture',
  outputChecksum: 'sha256:outputfixture',
  acceptedRows: 498,
  rejectedRows: 2,
  error: null,
  startedAt: FIXED_TIME,
  completedAt: NEXT_TIME,
  expiresAt: '2026-07-21T09:15:00.000Z',
  traceId: 'trace_fixture_redacted',
  createdAt: FIXED_TIME,
  progress: 100,
  cancellationRequested: false,
  artifacts: { output: true, report: true, html: true, lineage: true, rejected: true },
} as const;

const auditEvents = [
  {
    id: 'aud_publish',
    actorId: 'usr_local',
    action: 'contract.published',
    subjectType: 'contract_version',
    subjectId: 'ctv_published',
    eventHash: 'sha256:auditfixturepublish',
    createdAt: NEXT_TIME,
  },
  {
    id: 'aud_ai_failed',
    actorId: 'usr_local',
    action: 'ai_analysis.failed',
    subjectType: 'adapter',
    subjectId: INTEGRATION_ID,
    eventHash: 'sha256:auditfixtureai',
    createdAt: FIXED_TIME,
  },
] as const;

const versionWorkspace = {
  versions: [
    {
      id: 'ctv_draft',
      status: 'draft',
      semanticVersion: null,
      checksum: 'sha256:draftchecksum',
      createdAt: NEXT_TIME,
      publishedAt: null,
    },
    {
      id: 'ctv_published',
      status: 'published',
      semanticVersion: '1.2.0',
      checksum: 'sha256:publishedchecksum',
      createdAt: FIXED_TIME,
      publishedAt: FIXED_TIME,
    },
  ],
  review: {
    draftId: 'ctv_draft',
    draftChecksum: 'sha256:draftchecksum',
    changes: [
      {
        kind: 'mapping',
        path: 'mappings.price.currency',
        change: 'changed',
        breaking: false,
        summary: 'Normalize the currency code before destination validation.',
      },
      {
        kind: 'field',
        path: 'target.sku',
        change: 'changed',
        breaking: true,
        summary: 'The required product identifier source is not confirmed.',
      },
    ],
    recommendation: {
      change: 'major',
      version: '2.0.0',
      reasons: ['Changes a required destination identifier and may break existing consumers.'],
    },
    approvals: [],
    clarifications: [{ id: 'clar_sku', status: 'open' }],
    quality: { tests: [], blocking: false, reconciliation: [], exceptions: [] },
  },
} as const;

type FixtureOptions = {
  providerFailureScenario?: boolean;
  unverifiedOnboarding?: boolean;
};

export type SeededApiController = {
  readonly integrationId: typeof INTEGRATION_ID;
  readonly providerVerificationAttempts: () => number;
  readonly liveConfirmationAttempts: () => number;
};

function jsonHeaders() {
  return {
    'access-control-allow-credentials': 'true',
    'access-control-allow-headers': 'content-type',
    'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS',
    'access-control-allow-origin': WEB_ORIGIN,
    'content-type': 'application/json; charset=utf-8',
  };
}

async function respond(route: Route, body: unknown, status = 200) {
  await route.fulfill({ status, headers: jsonHeaders(), body: JSON.stringify(body) });
}

export async function installSeededApi(
  page: Page,
  options: FixtureOptions = {},
): Promise<SeededApiController> {
  let configuredProvider = false;
  let verificationAttempts = 0;
  let liveConfirmationAttempts = 0;

  await page.route(API_PATTERN, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = decodeURIComponent(url.pathname.replace(/^\/api\/v1/, ''));
    const method = request.method();

    if (method === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: jsonHeaders() });
      return;
    }

    if (path === '/auth/session' && method === 'GET') {
      await respond(route, workspaceSession);
      return;
    }
    if (path === '/onboarding/status' && method === 'GET') {
      await respond(
        route,
        options.unverifiedOnboarding
          ? {
              providerConfigured: false,
              providerCount: 0,
              integrationCount: 0,
              hasRecoverableCreationDraft: false,
              nextRoute: '/onboarding/provider',
            }
          : {
              providerConfigured: true,
              providerCount: 1,
              integrationCount: 1,
              hasRecoverableCreationDraft: true,
              nextRoute: '/integrations',
            },
      );
      return;
    }
    if (path === '/integrations' && method === 'GET') {
      await respond(route, [integrationSummary]);
      return;
    }
    if (path === `/integrations/${INTEGRATION_ID}` && method === 'GET') {
      await respond(route, integrationDetail);
      return;
    }
    if (path === `/integrations/${INTEGRATION_ID}/creation-draft` && method === 'GET') {
      await respond(route, creationDraft);
      return;
    }
    if (path === `/integrations/${INTEGRATION_ID}/creation-draft` && method === 'PATCH') {
      await respond(route, creationDraft);
      return;
    }
    if (path === `/integrations/${INTEGRATION_ID}/activity` && method === 'GET') {
      await respond(route, [
        {
          id: 'activity_publish',
          integrationId: INTEGRATION_ID,
          kind: 'audit',
          title: 'Version 1.2.0 approved',
          summary: 'The immutable TypeScript package is available for download.',
          status: 'published',
          createdAt: NEXT_TIME,
        },
        {
          id: 'activity_test',
          integrationId: INTEGRATION_ID,
          kind: 'verification',
          title: 'Safe tests passed',
          summary: 'Deterministic checks completed against the published checksum.',
          status: 'passed',
          createdAt: FIXED_TIME,
        },
      ]);
      return;
    }
    if (path === `/integrations/${INTEGRATION_ID}/decisions` && method === 'GET') {
      await respond(route, { items: decisions, draftChecksum: 'sha256:decisionfixture' });
      return;
    }
    if (path.startsWith(`/integrations/${INTEGRATION_ID}/decisions/`) && method === 'PATCH') {
      const decisionId = path.slice(`/integrations/${INTEGRATION_ID}/decisions/`.length);
      const decision = decisions.find((item) => item.id === decisionId) ?? decisions[0];
      await respond(route, {
        applied: true,
        decision: { ...decision, status: 'resolved' },
        draftChecksum: 'sha256:decisionfixtureafter',
      });
      return;
    }
    if (path === `/integrations/${INTEGRATION_ID}/rules` && method === 'GET') {
      await respond(route, [activeRule]);
      return;
    }
    if (path === `/integrations/${INTEGRATION_ID}/rules/preview` && method === 'POST') {
      await respond(route, {
        environment: 'development',
        method: 'POST',
        endpoint: 'https://api.openai.com/v1/responses',
        payload: {
          purpose: 'integration_rule_interpretation',
          integrationId: INTEGRATION_ID,
          ruleText: '[minimized rule text shown in the editor]',
        },
        credentialLabel: 'OpenAI · gpt-5-mini',
        credentialStorage: 'session',
        sideEffect: 'Provider usage may be billed; only the displayed minimized rule is sent.',
        confirmationToken: 'test-only-rule-confirmation',
        expiresAt: '2026-07-14T09:20:00.000Z',
      });
      return;
    }
    if (path === `/integrations/${INTEGRATION_ID}/rules` && method === 'POST') {
      const body = request.postDataJSON() as { text?: string };
      await respond(route, {
        ...activeRule,
        id: 'rule_new',
        text: body.text ?? 'New rule',
        structured: { kind: 'transform', operation: 'timezone', target: 'published_at' },
        status: 'needs_confirmation',
        revision: 1,
        createdAt: NEXT_TIME,
        updatedAt: NEXT_TIME,
      }, 201);
      return;
    }
    if (path === `/integrations/${INTEGRATION_ID}/rules/rule_new` && method === 'PATCH') {
      await respond(route, {
        ...activeRule,
        id: 'rule_new',
        text: 'Interpret supplier timestamps as America/Los_Angeles before converting to UTC.',
        structured: {
          kind: 'transform',
          operation: 'timezone',
          sourceTimezone: 'America/Los_Angeles',
          targetTimezone: 'UTC',
        },
        revision: 2,
        updatedAt: NEXT_TIME,
      });
      return;
    }
    if (path === `/adapters/${INTEGRATION_ID}/quality` && method === 'GET') {
      await respond(route, {
        tests: [
          {
            id: 'mapping-completeness',
            name: 'Mapping completeness',
            status: 'passed',
            blocking: true,
            detail: 'All currently confirmed destination fields are mapped.',
          },
          {
            id: 'deterministic-rerun',
            name: 'Deterministic rerun',
            status: 'passed',
            blocking: true,
            detail: 'Repeated local runs produced the same checksum.',
          },
        ],
        analysis: { blocking: false, issues: [], reconciliation: [] },
      });
      return;
    }
    if (path === `/integrations/${INTEGRATION_ID}/verification` && method === 'POST') {
      await respond(
        route,
        {
          id: 'verification_fixture',
          integrationId: INTEGRATION_ID,
          contractChecksum: DRAFT_CHECKSUM,
          kind: 'local',
          environment: null,
          status: 'passed',
          summary: {
            total: 2,
            passed: 2,
            failed: 0,
            warnings: 0,
            checks: [
              {
                id: 'mapping-completeness',
                name: 'Mapping completeness',
                status: 'passed',
                blocking: true,
                detail: 'All currently confirmed destination fields are mapped.',
              },
              {
                id: 'deterministic-rerun',
                name: 'Deterministic rerun',
                status: 'passed',
                blocking: true,
                detail: 'Repeated local runs produced the same checksum.',
              },
            ],
          },
          createdAt: FIXED_TIME,
          completedAt: NEXT_TIME,
        },
        201,
      );
      return;
    }
    if (
      path === `/integrations/${INTEGRATION_ID}/live-verification/preview` &&
      method === 'POST'
    ) {
      const body = request.postDataJSON() as { environment?: unknown };
      const environment = body.environment === 'production' ? 'production' : 'staging';
      await respond(route, {
        environment,
        method: 'POST',
        endpoint: `https://${environment}.catalogue.example.test/products/verify`,
        payload: {
          sku: '[masked]',
          dryRun: environment === 'staging',
        },
        credentialLabel: `${environment === 'production' ? 'Production' : 'Staging'} catalogue test fixture`,
        credentialStorage: 'encrypted',
        sideEffect:
          environment === 'production'
            ? 'Creates one disposable product in the production fixture.'
            : 'Creates one disposable product in the isolated staging fixture.',
        confirmationToken: `test-only-${environment}-confirmation`,
        expiresAt: '2026-07-14T09:20:00.000Z',
      });
      return;
    }
    if (path === `/integrations/${INTEGRATION_ID}/live-verification` && method === 'POST') {
      const body = request.postDataJSON() as { confirmationToken?: unknown };
      if (body.confirmationToken !== 'test-only-staging-confirmation') {
        await respond(route, { error: 'The test-only live confirmation token is invalid.' }, 409);
        return;
      }
      liveConfirmationAttempts += 1;
      await respond(
        route,
        {
          id: 'verification_live_staging_fixture',
          integrationId: INTEGRATION_ID,
          contractChecksum: DRAFT_CHECKSUM,
          kind: 'live',
          environment: 'staging',
          status: 'passed',
          summary: {
            total: 1,
            passed: 1,
            failed: 0,
            warnings: 0,
            checks: [
              {
                id: 'response-contract',
                name: 'Response contract',
                status: 'passed',
                blocking: true,
                detail: 'The isolated staging fixture matched the destination contract.',
              },
            ],
          },
          createdAt: FIXED_TIME,
          completedAt: NEXT_TIME,
        },
        201,
      );
      return;
    }
    if (path === `/adapters/${INTEGRATION_ID}/versions` && method === 'GET') {
      await respond(route, versionWorkspace);
      return;
    }
    if (path === `/integrations/${INTEGRATION_ID}/capabilities` && method === 'GET') {
      await respond(route, capabilities);
      return;
    }
    if (path === `/integrations/${INTEGRATION_ID}/export/manifest` && method === 'GET') {
      await respond(route, {
        integrationId: INTEGRATION_ID,
        contractVersion: '1.2.0',
        contractChecksum: 'sha256:publishedchecksum',
        language: 'typescript',
        files: [
          { path: 'src/adapter.ts', checksum: 'sha256:adapterfixture' },
          { path: 'tests/adapter.test.ts', checksum: 'sha256:testfixture' },
          { path: 'package.json', checksum: 'sha256:packagefixture' },
          { path: 'README.md', checksum: 'sha256:readmefixture' },
        ],
      });
      return;
    }
    if (path === '/executions' && method === 'GET') {
      await respond(route, [execution]);
      return;
    }
    if (path === '/audit' && method === 'GET') {
      await respond(route, { chainValid: true, events: auditEvents });
      return;
    }
    if (path === '/security/status' && method === 'GET') {
      await respond(route, {
        mode: 'ephemeral',
        retentionAvailable: false,
        rawPersistenceDefault: false,
      });
      return;
    }
    if (path === '/ai/providers' && method === 'GET') {
      await respond(
        route,
        options.providerFailureScenario && configuredProvider
          ? [
              {
                id: 'provider_failure_fixture',
                provider: 'openai',
                model: 'gpt-5-mini',
                endpointHost: 'api.openai.com',
                retentionWarning: 'Synthetic browser failure fixture. No Integration data is sent.',
                secretStatus: 'session',
                runtimeMode: 'session',
                encryptedPersistenceAvailable: false,
                updatedAt: FIXED_TIME,
              },
            ]
          : [],
      );
      return;
    }
    if (path === '/ai/providers' && method === 'POST' && options.providerFailureScenario) {
      configuredProvider = true;
      await respond(
        route,
        {
          id: 'provider_failure_fixture',
          provider: 'openai',
          model: 'gpt-5-mini',
          endpointHost: 'api.openai.com',
          secretStatus: 'session',
        },
        201,
      );
      return;
    }
    if (
      path === '/ai/providers/provider_failure_fixture/test-preview' &&
      method === 'POST' &&
      options.providerFailureScenario
    ) {
      await respond(route, {
        environment: 'development',
        method: 'POST',
        endpoint: 'https://api.openai.com/v1/responses',
        payload: {
          purpose: 'provider_connection_test',
          integrationDataIncluded: false,
          prompt: '[fixed Morphism connection verification]',
        },
        credentialLabel: 'OpenAI test credential',
        credentialStorage: 'session',
        sideEffect: 'Provider usage may be billed; no Integration data is included.',
        confirmationToken: 'test-only-expiring-confirmation',
        expiresAt: '2026-07-14T09:20:00.000Z',
      });
      return;
    }
    if (
      path === '/ai/providers/provider_failure_fixture/test' &&
      method === 'POST' &&
      options.providerFailureScenario
    ) {
      verificationAttempts += 1;
      await respond(
        route,
        {
          error:
            'The in-process provider transport is not configured for this browser run. Re-enter the session key and retry.',
        },
        503,
      );
      return;
    }

    await route.continue();
  });

  return {
    integrationId: INTEGRATION_ID,
    providerVerificationAttempts: () => verificationAttempts,
    liveConfirmationAttempts: () => liveConfirmationAttempts,
  };
}
