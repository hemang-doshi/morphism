import { z } from 'zod';

export const contractKindSchema = z.enum([
  'file',
  'openapi',
  'postman',
  'sample_json',
  'json_schema',
  'documentation',
  'live_api',
  'database_schema',
  'generated_code',
]);
export type ContractKind = z.infer<typeof contractKindSchema>;

export const integrationEndpointSummarySchema = z
  .object({
    label: z.string().min(1),
    kind: contractKindSchema,
    format: z.string().min(1).optional(),
    operation: z.string().min(1).optional(),
    environment: z.enum(['development', 'staging', 'production']).optional(),
  })
  .strict();
export type IntegrationEndpointSummary = z.infer<typeof integrationEndpointSummarySchema>;

export const integrationStatusSchema = z.enum([
  'drafting',
  'needs_review',
  'tests_failing',
  'ready_for_live_verification',
  'ready',
  'update_available',
  'archived',
]);
export type IntegrationStatus = z.infer<typeof integrationStatusSchema>;

export const integrationNextActionSchema = z.enum([
  'continue_setup',
  'review_decisions',
  'resolve_tests',
  'run_live_verification',
  'review_update',
  'approve_version',
  'create_pull_request',
  'download_package',
  'open',
]);
export type IntegrationNextAction = z.infer<typeof integrationNextActionSchema>;

export const integrationSummarySchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    purpose: z.string(),
    source: integrationEndpointSummarySchema.nullable(),
    destination: integrationEndpointSummarySchema.nullable(),
    status: integrationStatusSchema,
    nextAction: integrationNextActionSchema,
    openDecisionCount: z.number().int().nonnegative(),
    blockingFailureCount: z.number().int().nonnegative(),
    warningCount: z.number().int().nonnegative(),
    activeDraftVersion: z.string().nullable(),
    approvedVersion: z.string().nullable(),
    lastVerifiedAt: z.string().nullable(),
    lastExportedAt: z.string().nullable(),
    updatedAt: z.string().min(1),
  })
  .strict();
export type IntegrationSummary = z.infer<typeof integrationSummarySchema>;

export const integrationReadinessSchema = z
  .object({
    status: integrationStatusSchema,
    nextAction: integrationNextActionSchema,
    setupComplete: z.boolean(),
    buildInProgress: z.boolean(),
    openDecisionCount: z.number().int().nonnegative(),
    blockingFailureCount: z.number().int().nonnegative(),
    warningCount: z.number().int().nonnegative(),
    hasApprovedVersion: z.boolean(),
    draftHasSubstantiveChanges: z.boolean(),
    liveVerificationAvailable: z.boolean(),
    liveVerificationRequired: z.boolean(),
    liveVerificationPassed: z.boolean(),
  })
  .strict();
export type IntegrationReadiness = z.infer<typeof integrationReadinessSchema>;

export type ReadinessInput = Omit<
  IntegrationReadiness,
  'status' | 'nextAction' | 'warningCount'
> & {
  archived: boolean;
  warningCount?: number;
};

export function deriveIntegrationReadiness(
  input: ReadinessInput,
): Pick<IntegrationReadiness, 'status' | 'nextAction'> {
  if (input.archived) return { status: 'archived', nextAction: 'open' };
  if (!input.setupComplete || input.buildInProgress)
    return { status: 'drafting', nextAction: 'continue_setup' };
  if (input.openDecisionCount > 0)
    return { status: 'needs_review', nextAction: 'review_decisions' };
  if (input.blockingFailureCount > 0)
    return { status: 'tests_failing', nextAction: 'resolve_tests' };
  if (input.hasApprovedVersion && input.draftHasSubstantiveChanges)
    return { status: 'update_available', nextAction: 'review_update' };
  if (
    input.liveVerificationAvailable &&
    input.liveVerificationRequired &&
    !input.liveVerificationPassed
  )
    return {
      status: 'ready_for_live_verification',
      nextAction: 'run_live_verification',
    };
  return {
    status: 'ready',
    nextAction: input.hasApprovedVersion ? 'download_package' : 'approve_version',
  };
}

function normalizeContractForComparison(value: unknown, path: string[] = []): unknown {
  if (Array.isArray(value)) return value.map((item) => normalizeContractForComparison(item, path));
  if (!value || typeof value !== 'object') return value;
  const normalized: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    if (
      path.length === 0 &&
      ['createdAt', 'updatedAt', 'created_at', 'updated_at'].includes(key)
    )
      continue;
    if (
      path.length === 1 &&
      path[0] === 'metadata' &&
      ['status', 'version'].includes(key)
    )
      continue;
    if (path.length === 1 && path[0] === 'approvals' && key === 'records') continue;
    if (
      path.length === 1 &&
      path[0] === 'quality' &&
      key === 'reconciliation_exceptions'
    )
      continue;
    normalized[key] = normalizeContractForComparison(child, [...path, key]);
  }
  return normalized;
}

export function hasSubstantiveContractChanges(previous: unknown, current: unknown): boolean {
  return (
    JSON.stringify(normalizeContractForComparison(previous)) !==
    JSON.stringify(normalizeContractForComparison(current))
  );
}

export const onboardingStatusSchema = z
  .object({
    providerConfigured: z.boolean(),
    providerCount: z.number().int().nonnegative(),
    integrationCount: z.number().int().nonnegative(),
    hasRecoverableCreationDraft: z.boolean(),
    nextRoute: z.enum(['/onboarding/provider', '/integrations/new', '/integrations']),
  })
  .strict();
export type OnboardingStatus = z.infer<typeof onboardingStatusSchema>;

export const draftRuleSchema = z
  .object({
    id: z.string().min(1),
    text: z.string().min(1),
  })
  .strict();
export type DraftRule = z.infer<typeof draftRuleSchema>;

export const integrationCreationDraftSchema = z
  .object({
    id: z.string().min(1),
    goal: z.string(),
    sourceDescriptor: integrationEndpointSummarySchema.nullable(),
    destinationDescriptor: integrationEndpointSummarySchema.nullable(),
    sourceArtifactId: z.string().nullable(),
    targetSchemaId: z.string().nullable(),
    contextRules: z.array(draftRuleSchema),
    currentStep: z.enum(['intent', 'confirm', 'source', 'destination', 'context', 'build']),
    createdIntegrationId: z.string().nullable(),
    updatedAt: z.string().min(1),
  })
  .strict();
export type IntegrationCreationDraft = z.infer<typeof integrationCreationDraftSchema>;

const fieldReferenceSchema = z
  .object({ path: z.string().min(1), label: z.string().min(1) })
  .strict();
const decisionOptionSchema = z
  .object({
    id: z.string().min(1),
    label: z.string().min(1),
    description: z.string(),
    recommended: z.boolean().default(false),
  })
  .strict();
const evidenceItemSchema = z
  .object({ label: z.string().min(1), value: z.string() })
  .strict();
const consequenceSchema = z
  .object({ optionId: z.string().min(1), description: z.string().min(1) })
  .strict();
const affectedArtifactSchema = z
  .object({ kind: z.enum(['mapping', 'test', 'rule', 'code']), id: z.string().min(1) })
  .strict();
const decisionAnswerSchema = z
  .object({
    type: z.enum(['string', 'number', 'boolean']),
    enum: z.array(z.unknown()).max(100).optional(),
  })
  .strict();

export const integrationDecisionSchema = z
  .object({
    id: z.string().min(1),
    integrationId: z.string().min(1),
    title: z.string().min(1),
    question: z.string().min(1),
    category: z.enum([
      'business_ambiguity',
      'missing_context',
      'semantic_conflict',
      'required_field',
      'risk',
      'validation_conflict',
    ]),
    severity: z.enum(['blocking', 'warning']),
    status: z.enum(['open', 'resolved', 'skipped']),
    recommendation: decisionOptionSchema.nullable(),
    options: z.array(decisionOptionSchema),
    sourceRefs: z.array(fieldReferenceSchema),
    destinationRefs: z.array(fieldReferenceSchema),
    evidence: z.array(evidenceItemSchema),
    consequences: z.array(consequenceSchema),
    affectedArtifacts: z.array(affectedArtifactSchema),
    canPromoteToRule: z.boolean(),
    answerSchema: decisionAnswerSchema.optional(),
  })
  .strict();
export type IntegrationDecision = z.infer<typeof integrationDecisionSchema>;

export const decisionResolutionSchema = z
  .object({
    optionId: z.string().min(1),
    promoteToRule: z.boolean().default(false),
    expectedDraftChecksum: z.string().min(1),
    answer: z.unknown().optional(),
  })
  .strict();
export type DecisionResolution = z.infer<typeof decisionResolutionSchema>;

export const integrationDecisionStateSchema = z
  .object({
    items: z.array(integrationDecisionSchema),
    draftChecksum: z.string().startsWith('sha256:'),
  })
  .strict();
export type IntegrationDecisionState = z.infer<typeof integrationDecisionStateSchema>;

export const decisionResolutionResultSchema = z
  .object({
    applied: z.boolean(),
    decision: integrationDecisionSchema.nullable(),
    draftChecksum: z.string().startsWith('sha256:'),
  })
  .strict();
export type DecisionResolutionResult = z.infer<typeof decisionResolutionResultSchema>;

export const decisionResolutionConflictSchema = z
  .object({
    code: z.literal('DRAFT_CHECKSUM_CONFLICT'),
    current: z
      .object({
        decision: integrationDecisionSchema.nullable(),
        draftChecksum: z.string().startsWith('sha256:'),
      })
      .strict(),
    attemptedResolution: decisionResolutionSchema,
  })
  .strict();
export type DecisionResolutionConflict = z.infer<typeof decisionResolutionConflictSchema>;

export const integrationRuleSchema = z
  .object({
    id: z.string().min(1),
    integrationId: z.string().min(1),
    text: z.string().min(1),
    structured: z.record(z.string(), z.unknown()).nullable(),
    status: z.enum(['draft', 'active', 'needs_confirmation', 'archived']),
    origin: z.enum(['user', 'decision']),
    sourceDecisionId: z.string().nullable(),
    revision: z.number().int().positive(),
    createdAt: z.string().min(1),
    updatedAt: z.string().min(1),
  })
  .strict();
export type IntegrationRule = z.infer<typeof integrationRuleSchema>;

export const verificationCheckSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    status: z.enum(['passed', 'failed', 'needs_expected']),
    blocking: z.boolean(),
    detail: z.string(),
  })
  .strict();
export type VerificationCheck = z.infer<typeof verificationCheckSchema>;

export const verificationSummarySchema = z
  .object({
    total: z.number().int().nonnegative(),
    passed: z.number().int().nonnegative(),
    failed: z.number().int().nonnegative(),
    warnings: z.number().int().nonnegative(),
    checks: z.array(verificationCheckSchema),
  })
  .strict()
  .superRefine((summary, context) => {
    if (summary.total !== summary.checks.length) {
      context.addIssue({
        code: 'custom',
        message: 'Verification total must match the number of checks.',
        path: ['total'],
      });
    }
    for (const [key, status] of [
      ['passed', 'passed'],
      ['failed', 'failed'],
      ['warnings', 'needs_expected'],
    ] as const) {
      if (summary[key] !== summary.checks.filter((check) => check.status === status).length) {
        context.addIssue({
          code: 'custom',
          message: `Verification ${key} count must match its checks.`,
          path: [key],
        });
      }
    }
  });
export type VerificationSummary = z.infer<typeof verificationSummarySchema>;

export const verificationRunSchema = z
  .object({
    id: z.string().min(1),
    integrationId: z.string().min(1),
    contractChecksum: z.string().regex(/^sha256:[a-f0-9]{64}$/),
    kind: z.enum(['local', 'live']),
    environment: z.enum(['development', 'staging', 'production']).nullable(),
    status: z.enum(['queued', 'running', 'passed', 'failed', 'cancelled']),
    summary: verificationSummarySchema,
    createdAt: z.string().min(1),
    completedAt: z.string().nullable(),
  })
  .strict();
export type VerificationRun = z.infer<typeof verificationRunSchema>;

export const integrationActivityItemSchema = z
  .object({
    id: z.string().min(1),
    integrationId: z.string().min(1),
    kind: z.enum(['audit', 'execution', 'verification', 'ai']),
    title: z.string().min(1),
    summary: z.string(),
    status: z.string().nullable(),
    createdAt: z.string().min(1),
  })
  .strict();
export type IntegrationActivityItem = z.infer<typeof integrationActivityItemSchema>;

export const contractCapabilitySchema = z
  .object({
    kind: contractKindSchema,
    direction: z.enum(['source', 'destination', 'both']),
    status: z.enum(['available', 'experimental', 'unavailable']),
    inputMethods: z.array(z.string()),
    requiresConnection: z.boolean(),
    recommendedRank: z.number().int().nonnegative(),
    description: z.string(),
  })
  .strict();

export const integrationCapabilitiesSchema = z
  .object({
    contracts: z.array(contractCapabilitySchema),
    githubPullRequest: z.literal(false),
    liveVerification: z.literal(false),
    packageDownload: z.literal(true),
  })
  .strict();
export type IntegrationCapabilities = z.infer<typeof integrationCapabilitiesSchema>;

export const externalCallPreviewSchema = z
  .object({
    environment: z.enum(['development', 'staging', 'production']),
    method: z.string().min(1),
    endpoint: z.string().min(1),
    payload: z.unknown(),
    credentialLabel: z.string().min(1),
    credentialStorage: z.enum(['session', 'environment', 'encrypted']),
    sideEffect: z.string().min(1),
    confirmationToken: z.string().min(1),
    expiresAt: z.string().min(1),
  })
  .strict();
export type ExternalCallPreview = z.infer<typeof externalCallPreviewSchema>;

export const exportManifestSchema = z
  .object({
    integrationId: z.string().min(1),
    contractVersion: z.string().min(1),
    contractChecksum: z.string().min(1),
    language: z.literal('typescript'),
    files: z.array(z.object({ path: z.string().min(1), checksum: z.string().min(1) }).strict()),
  })
  .strict();
export type ExportManifest = z.infer<typeof exportManifestSchema>;

export const packageResponseSchema = z
  .object({
    filename: z.string().min(1),
    mediaType: z.literal('application/zip'),
    checksum: z.string().min(1),
  })
  .strict();
export type PackageResponse = z.infer<typeof packageResponseSchema>;

export const integrationDetailSchema = integrationSummarySchema.extend({
  readiness: integrationReadinessSchema,
  capabilities: integrationCapabilitiesSchema,
});
export type IntegrationDetail = z.infer<typeof integrationDetailSchema>;
