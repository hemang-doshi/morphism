import { createHash, randomUUID } from 'node:crypto';
import {
  copyFileSync,
  createReadStream,
  existsSync,
  mkdirSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { resolve } from 'node:path';
import type { FastifyInstance, FastifyRequest } from 'fastify';

import { contractSchema, mappingSchema } from '@morphism/contract';
import type { Contract, JsonValue } from '@morphism/contract';
import { compileAdapterBundle, writeAdapterBundle } from '@morphism/compiler';
import { externalCallPreviewSchema } from '@morphism/domain';
import {
  applyIntegrationBuildResult,
  attachTargetSchema,
  attachSourceToDraft,
  actorForSession,
  appendAudit,
  createAuthSession,
  createClarification,
  createDriftDraft,
  createExecution,
  createIntegrationVerificationRun,
  clearAIProviderEncryptedSecret,
  createAdapter,
  createAICall,
  createProject,
  createSourceArtifact,
  createSupportBundle,
  deleteAuthSession,
  deleteAIHistory,
  deleteAIProviderConfig,
  deleteProject,
  deleteExecution,
  finishAICall,
  getAdapter,
  getContractVersion,
  getExecution,
  getExecutionByIdempotencyKey,
  getAIProviderConfig,
  getIntegrationCreationDraft,
  getProject,
  getSourceArtifact,
  getUserForLogin,
  getWorkspaceSettings,
  listAuditEvents,
  listAICalls,
  listAIProviderConfigs,
  listMappingMemory,
  listProjects,
  listClarifications,
  listContractApprovals,
  listContractVersions,
  listExecutions,
  listWorkspaceMembers,
  exportProjectBundle,
  importProjectBundle,
  publishContractVersion,
  recordContractApproval,
  requestContractApproval,
  saveClarificationAnswers,
  saveAIProviderConfig,
  saveMappingDraft,
  saveQualityConfig,
  saveWorkspaceMember,
  saveWorkspaceSettings,
  cancelExecution,
  createAIAnalysisTask,
  executionArtifactPaths,
  findActiveAIAnalysisTask,
  getAIAnalysisTask,
  type AIProviderConfigRecord,
  type AIAnalysisTaskRecord,
  type WorkspaceActor,
  type WorkspaceRole,
  updateProject,
  updateSourceField,
  morphismHome,
} from '@morphism/database';
import {
  contractChecksum,
  detectDrift,
  diffContracts,
  exportClarificationPacket,
  recommendVersion,
  validateClarificationAnswers,
  type ClarificationItem,
  type DriftProfile,
} from '@morphism/governance';
import { suggestMappings, type MatchSourceField, type MappingMemory } from '@morphism/matcher';
import { SOURCE_LIMITS } from '@morphism/parsers';
import {
  acceptFixtureExpected,
  analysePreview,
  runTestBench,
  suggestEdgeCaseFixtures,
  targetValidationRules,
  type QualityConfig,
  type QualityFixture,
  type SampledRow,
} from '@morphism/pipeline';
import {
  assertSafeCustomEndpoint,
  combineAIWithDeterministic,
  interpretIntegrationIntent,
  interpretIntegrationRule,
  preparePrivacyPreview,
  providerEndpoint,
  PROVIDER_ATTEMPT_TIMEOUT_MS,
  resolveModelCapabilities,
  runMappingAI,
  testProviderConnection,
  type ProfileFieldForAI,
  type ProviderConfig,
} from '@morphism/provider-sdk';
import {
  buildTargetFromFields,
  importJsonSchema,
  inferTargetFromSample,
  type TargetField,
} from '@morphism/schema';
import {
  decryptProviderSecret,
  encryptProviderSecret,
  masterKeyFromEnvironment,
  safeFileName,
} from '@morphism/security';
import {
  deleteSessionProviderSecret,
  environmentProviderSecret,
  getSessionProviderSecret,
  setSessionProviderSecret,
} from './provider-secrets.js';
import { AIAnalysisTaskManager } from './ai-analysis.js';
import { providerConfigurationRevision } from './provider-revision.js';
import {
  clearSessionCookie,
  hashPassword,
  newSessionToken,
  sessionCookie,
  sessionTokenFromCookie,
  sessionTokenHash,
  verifyPassword,
} from './auth.js';
import {
  presentSourceForBrowser,
  presentExecutionForBrowser,
  sanitizeClarificationForBrowser,
  sanitizeContractForBrowser,
  presentTargetForBrowser,
  sanitizeJsonSchemaForBrowser,
  sanitizeTestResultsForBrowser,
} from './privacy.js';
import { registerIntegrationRoutes } from './integration-routes.js';
import { latestIntegrationBuildTask } from './integration-service.js';
import { contractForWorkspace, qualityConfigFromDraft } from './workspace-contract.js';

const objectBody = { type: 'object', additionalProperties: false } as const;
const fail = (statusCode: number, message: string) =>
  Object.assign(new Error(message), { statusCode });
const expose = (error: Error) => Object.assign(error, { expose: true });
const requestActors = new WeakMap<FastifyRequest, WorkspaceActor>();
const actor = (request: FastifyRequest): WorkspaceActor => {
  const value = requestActors.get(request);
  if (!value) throw fail(401, 'Authentication is required.');
  return value;
};
type TargetMode = 'json_schema' | 'sample' | 'visual';

async function normalizeTarget(mode: TargetMode, value: unknown) {
  try {
    return mode === 'json_schema'
      ? importJsonSchema(value)
      : mode === 'sample'
        ? inferTargetFromSample(value)
        : buildTargetFromFields(value as TargetField[]);
  } catch (error) {
    throw fail(400, error instanceof Error ? error.message : 'Target schema is invalid.');
  }
}

async function providerConfig(record: AIProviderConfigRecord): Promise<ProviderConfig> {
  const config = record.config;
  return {
    id: record.id,
    provider: record.provider as ProviderConfig['provider'],
    model: record.model,
    ...(record.endpoint ? { endpoint: record.endpoint } : {}),
    ...(typeof config.organisationId === 'string' ? { organisationId: config.organisationId } : {}),
    ...(typeof config.projectId === 'string' ? { projectId: config.projectId } : {}),
    ...(typeof config.inputPricePerMillion === 'number'
      ? { inputPricePerMillion: config.inputPricePerMillion }
      : {}),
    ...(typeof config.outputPricePerMillion === 'number'
      ? { outputPricePerMillion: config.outputPricePerMillion }
      : {}),
    privacyAcknowledged: config.privacyAcknowledged === true,
    customEndpointAcknowledged: config.customEndpointAcknowledged === true,
    retentionWarning:
      typeof config.retentionWarning === 'string'
        ? config.retentionWarning
        : 'Review the configured provider retention policy before sending.',
  };
}
function providerSecret(record: AIProviderConfigRecord): string | undefined {
  const session = getSessionProviderSecret(record.id);
  if (session) return session;
  const environment = environmentProviderSecret(record.provider);
  if (environment) return environment;
  if (record.encryptedSecret) {
    const key = masterKeyFromEnvironment();
    if (!key)
      throw fail(
        409,
        'Persisted provider key cannot be opened because MORPHISM_MASTER_KEY is unavailable.',
      );
    return decryptProviderSecret(Buffer.from(record.encryptedSecret, 'base64'), key);
  }
  return undefined;
}
async function mappingBusinessContext(integrationId: string) {
  const draft = await getIntegrationCreationDraft(integrationId);
  if (!draft) return undefined;
  const rules = draft.contextRules.flatMap((rule) =>
    typeof rule.text === 'string' && rule.text.trim() ? [rule.text.trim()] : [],
  );
  const goal = draft.goal.trim();
  return goal || rules.length ? { ...(goal ? { goal } : {}), ...(rules.length ? { rules } : {}) } : undefined;
}
async function providerConnectionFailure(error: unknown): Promise<string> {
  const details =
    typeof error === 'object' && error !== null
      ? (error as { statusCode?: unknown })
      : {};
  const status = typeof details.statusCode === 'number' ? ` (HTTP ${details.statusCode})` : '';
  return `Provider connection test failed${status}. Check the provider, model, endpoint, and credential, then retry.`;
}
async function publicProvider(record: AIProviderConfigRecord) {
  const config = await providerConfig(record);
  const safeEndpoint = config.endpoint
    ? (() => {
        const url = new URL(config.endpoint);
        url.username = '';
        url.password = '';
        url.search = '';
        url.hash = '';
        return url.toString();
      })()
    : undefined;
  const secretStatus = getSessionProviderSecret(record.id)
    ? 'session'
    : environmentProviderSecret(record.provider)
      ? 'environment'
      : record.encryptedSecret
        ? 'encrypted'
        : 'missing';
  return {
    ...config,
    ...(safeEndpoint ? { endpoint: safeEndpoint } : {}),
    endpointHost: new URL(providerEndpoint(config)).host,
    secretStatus,
    runtimeMode:
      record.provider === 'gemini'
        ? 'Gemini model limits are discovered before testing and analysis.'
        : 'Runtime capacity is managed by the configured provider.',
    encryptedPersistenceAvailable: Boolean(masterKeyFromEnvironment()),
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

async function providerTestCall(record: AIProviderConfigRecord) {
  const endpoint = new URL(providerEndpoint(await providerConfig(record)));
  endpoint.username = '';
  endpoint.password = '';
  endpoint.search = '';
  endpoint.hash = '';
  const credentialStorage = getSessionProviderSecret(record.id)
    ? ('session' as const)
    : environmentProviderSecret(record.provider)
      ? ('environment' as const)
      : record.encryptedSecret
        ? ('encrypted' as const)
        : null;
  if (!credentialStorage) throw fail(409, 'Provider key is not configured.');
  return {
    environment: 'development' as const,
    method: 'POST',
    endpoint: endpoint.toString(),
    payload: {
      purpose: 'provider_connection_test',
      integrationDataIncluded: false,
      prompt: '[fixed Morphism connection verification]',
    },
    credentialLabel: `${record.provider} · ${record.model}`,
    credentialStorage,
    sideEffect:
      'Sends a minimal connection verification request; no Integration data is included.',
  };
}
async function providerRevisionIsVerified(record: AIProviderConfigRecord, secret: string): Promise<boolean> {
  const revision = providerConfigurationRevision(record, secret);
  return (await listAICalls()).some((call) => {
    if (
      call.provider_config_id !== record.id ||
      call.task !== 'connection_test' ||
      call.status !== 'received'
    )
      return false;
    const metadata = JSON.parse(String(call.metadata_json)) as Record<string, unknown>;
    return metadata.providerConfigRevision === revision;
  });
}
async function localVerificationChecks(integrationId: string) {
  const workspace = await getAdapter(integrationId);
  if (!workspace) throw fail(404, 'Integration not found.');
  const target = workspace.target as { schema_json?: string } | null;
  if (!target?.schema_json)
    throw fail(409, 'Local verification requires a destination contract.');
  const source = workspace.sources.find((item) => item.status === 'ready' && item.profile);
  if (!source?.profile) throw fail(409, 'Local verification requires a profiled source.');
  const fields = importJsonSchema(JSON.parse(target.schema_json)).fields;
  const profile = source.profile as { previewRows?: SampledRow[] };
  return runTestBench(
    contractForWorkspace(workspace),
    fields,
    qualityConfigFromDraft(workspace.draft),
    profile.previewRows ?? [],
  );
}

async function publicAIAnalysisTask(task: AIAnalysisTaskRecord) {
  return {
    id: task.id,
    status: task.status,
    stage: task.stage,
    attemptCount: task.attemptCount,
    retryAt: task.retryAt,
    failure: task.failureCode
      ? { code: task.failureCode, message: task.failureMessage ?? 'AI analysis failed.' }
      : null,
    result: task.status === 'completed' ? task.result : null,
    createdAt: task.createdAt,
    updatedAt: task.updatedAt,
    completedAt: task.completedAt,
  };
}

async function permittedRoles(url: string, method: string): Promise<WorkspaceRole[] | undefined> {
  const path = url.split('?', 1)[0]!;
  if (path.startsWith('/api/v1/auth/logout'))
    return ['owner', 'admin', 'mapper', 'reviewer', 'operator', 'viewer'];
  if (path.startsWith('/api/v1/workspace')) return ['owner', 'admin'];
  if (path.startsWith('/api/v1/integrations')) {
    if (path.includes('/export/')) return ['owner', 'admin', 'operator'];
    if (method === 'GET') return undefined;
    if (path.includes('/versions/approve')) return ['owner', 'admin', 'reviewer'];
    if (path.includes('/versions/publish')) return ['owner', 'admin'];
    if (path.includes('/versions/request-approval')) return ['owner', 'admin', 'mapper'];
    if (method === 'DELETE') return ['owner', 'admin'];
    return ['owner', 'admin', 'mapper'];
  }
  if (path.startsWith('/api/v1/ai/tasks')) return ['owner', 'admin', 'mapper'];
  if (path.startsWith('/api/v1/ai/')) return ['owner', 'admin'];
  if (path.includes('/approve')) return ['owner', 'admin', 'reviewer'];
  if (path.includes('/publish')) return ['owner', 'admin'];
  if (path.includes('/request-approval')) return ['owner', 'admin', 'mapper'];
  if (path.includes('/execute') || path.includes('/export') || path.startsWith('/api/v1/executions'))
    return ['owner', 'admin', 'operator'];
  if (path.startsWith('/api/v1/projects')) return ['owner', 'admin'];
  if (
    path.includes('/sources') ||
    path.includes('/target-schema') ||
    path.includes('/mappings') ||
    path.includes('/suggestions') ||
    path.includes('/quality') ||
    path.includes('/reconciliation-exceptions') ||
    path.includes('/clarifications') ||
    path.includes('/drift')
  )
    return ['owner', 'admin', 'mapper'];
  if (method !== 'GET') return ['owner', 'admin'];
  return undefined;
}

async function effectiveApprovals(
  approvals: Awaited<ReturnType<typeof listContractApprovals>>,
  checksum: string,
): Promise<Awaited<ReturnType<typeof listContractApprovals>>> {
  const latest = new Map<string, (typeof approvals)[number]>();
  for (const approval of approvals.filter((item) => item.contractChecksum === checksum))
    latest.set(approval.actorId, approval);
  return [...latest.values()];
}

async function approvalSatisfied(
  mode: 'personal' | 'team',
  policy: 'self' | 'one_reviewer' | 'four_eyes',
  authorId: string,
  approvals: Awaited<ReturnType<typeof listContractApprovals>>,
): Promise<boolean> {
  const approved = approvals.filter((item) => item.decision === 'approved');
  if (approvals.some((item) => item.decision === 'rejected')) return false;
  if (mode === 'personal' || policy === 'self') return approved.some((item) => item.selfApproval);
  const reviewers = approved.filter((item) =>
    ['owner', 'admin', 'reviewer'].includes(item.actorRole),
  );
  if (policy === 'four_eyes') return reviewers.some((item) => item.actorId !== authorId);
  return reviewers.some((item) => item.actorId !== authorId);
}

async function assertExpectedDraftChecksum(request: FastifyRequest, current: Contract): Promise<string> {
  const expected = (request.query as { expectedDraftChecksum?: unknown }).expectedDraftChecksum;
  const actual = contractChecksum(current);
  if (expected === undefined) return actual;
  if (typeof expected !== 'string' || !expected)
    throw fail(400, 'Expected draft checksum is invalid.');
  if (expected !== actual)
    throw fail(409, 'The active draft changed. Reload Versions before continuing.');
  return actual;
}

async function assertActiveDraft(
  workspace: NonNullable<Awaited<ReturnType<typeof getAdapter>>>,
  contractId: string,
): Promise<void> {
  if (workspace.adapter.activeDraftVersionId !== contractId)
    throw fail(409, 'The active draft changed. Reload Versions before continuing.');
}

async function clarificationItemsForPacket(
  records: Awaited<ReturnType<typeof listClarifications>>,
): Promise<ClarificationItem[]> {
  return records.map((item) => ({
    id: item.id,
    question: item.question,
    reason: item.reason,
    ...(item.mappingRuleId ? { mappingRuleId: item.mappingRuleId } : {}),
    responseSchema: item.responseSchema as ClarificationItem['responseSchema'],
    context: item.context as Record<string, JsonValue>,
    sensitivity: item.sensitivity,
  })) as ClarificationItem[];
}

async function csvCell(value: string): Promise<string> {
  const safe = /^[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

export type RouteDependencies = {
  runMappingAI: typeof runMappingAI;
  testProviderConnection: typeof testProviderConnection;
  resolveModelCapabilities: typeof resolveModelCapabilities;
  interpretIntegrationIntent: typeof interpretIntegrationIntent;
  interpretIntegrationRule: typeof interpretIntegrationRule;
};

export async function registerRoutes(
  app: FastifyInstance,
  dependencies: Partial<RouteDependencies> = {},
) {
  const executeMappingAI = dependencies.runMappingAI ?? runMappingAI;
  const executeConnectionTest = dependencies.testProviderConnection ?? testProviderConnection;
  const resolveCapabilities = dependencies.resolveModelCapabilities ?? resolveModelCapabilities;
  const executeIntentInterpretation =
    dependencies.interpretIntegrationIntent ?? interpretIntegrationIntent;
  const executeRuleInterpretation =
    dependencies.interpretIntegrationRule ?? interpretIntegrationRule;
  const externalConfirmations = new Map<
    string,
    {
      actorId: string;
      providerConfigId: string;
      providerRevision: string;
      callFingerprint: string;
      expiresAt: number;
    }
  >();
  const analysisTasks = new AIAnalysisTaskManager(async ({ task, signal }) => {
    const workspace = await getAdapter(task.adapterId);
    if (!workspace) throw fail(404, 'Adapter no longer exists.');
    const record = await getAIProviderConfig(task.providerConfigId);
    if (!record) throw fail(404, 'Provider configuration no longer exists.');
    const config = await providerConfig(record);
    if (!config.privacyAcknowledged)
      throw fail(409, 'Provider privacy warning has not been acknowledged.');
    const source = workspace.sources.find((item) => item.status === 'ready' && item.profile);
    const target = workspace.target as { schema_json?: string } | null;
    if (!source?.profile || !target?.schema_json)
      throw fail(409, 'AI suggestions require a profiled source and target schema.');
    const storedExclusions = task.exclusions as {
      excludedFields?: unknown;
      excludedSamples?: unknown;
      integrationBuild?: { expectedDraftChecksum?: unknown };
    };
    const excludedFields = Array.isArray(storedExclusions.excludedFields)
      ? storedExclusions.excludedFields.filter((value): value is string => typeof value === 'string')
      : undefined;
    const excludedSamples =
      storedExclusions.excludedSamples && typeof storedExclusions.excludedSamples === 'object'
        ? (storedExclusions.excludedSamples as Record<string, number[]>)
        : undefined;
    const sourceFields = (source.profile as { fields: ProfileFieldForAI[] }).fields;
    const targetFields = importJsonSchema(JSON.parse(target.schema_json)).fields;
    const preview = preparePrivacyPreview({
      config,
      sourceFields,
      targetFields,
      businessContext: await mappingBusinessContext(task.adapterId),
      ...(excludedFields ? { excludedFields } : {}),
      ...(excludedSamples ? { excludedSamples } : {}),
    });
    if (preview.contextFingerprint !== task.previewFingerprint)
      throw fail(409, 'Privacy Preview changed. Review and approve the current payload.');

    // The key is deliberately resolved only at the attempt boundary; no task
    // record or retry payload can contain it.
    const secret = providerSecret(record);
    if (!secret) throw fail(409, 'Provider key is not configured.');
    const capabilities = await resolveCapabilities(config, secret, { signal });
    const runtime = {
      ...(capabilities.outputTokenLimit
        ? { maxOutputTokens: capabilities.outputTokenLimit }
        : {}),
      abortSignal: signal,
    };
    const callId = await createAICall({
      projectId: workspace.project.id,
      providerConfigId: record.id,
      task: 'mapping_suggestions',
      promptTemplateVersion: preview.promptTemplateVersion,
      contextFingerprint: preview.contextFingerprint,
      tokenEstimate: preview.estimatedInputTokens,
      status: 'approved',
      metadata: {
        endpointHost: preview.endpointHost,
        fieldCount: preview.fields.length,
        excludedCount: preview.excluded.length,
        rawValuesIncluded: false,
      },
    });
    let callFinished = false;
    try {
      const sourceNames = new Set(sourceFields.map((field) => field.name));
      const targetNames = new Set(
        targetFields.filter((field) => field.type !== 'object').map((field) => field.path),
      );
      const result = await executeMappingAI({
        config,
        secret,
        preview,
        sourceNames,
        targetNames,
        runtime,
      });
      const deterministic = suggestMappings(
        (source.profile as { fields: MatchSourceField[] }).fields,
        targetFields,
        await listMappingMemory(task.adapterId) as MappingMemory[],
      );
      const proposals = combineAIWithDeterministic(result.response, deterministic);
      const parsedProposals = mappingSchema.array().safeParse(proposals);
      if (!parsedProposals.success)
        throw fail(502, 'Provider analysis produced an invalid mapping draft.');
      await finishAICall(callId, {
        status: 'received',
        responseFingerprint: result.responseFingerprint,
        metadata: {
          endpointHost: preview.endpointHost,
          inputTokens: result.usage.inputTokens,
          outputTokens: result.usage.outputTokens,
          proposalCount: proposals.length,
          clarificationCount: result.response.clarifications.length,
          rawValuesIncluded: false,
        },
      });
      callFinished = true;
      const provenance = {
        provider: config.provider,
        model: config.model,
        endpointHost: preview.endpointHost,
        promptTemplateVersion: preview.promptTemplateVersion,
        contextFingerprint: preview.contextFingerprint,
        responseFingerprint: result.responseFingerprint,
        timestamp: new Date().toISOString(),
        user: task.createdBy,
        acceptedProposalIds: [],
        rejectedProposalIds: [],
      };
      let application:
        | {
            draftChecksum: string;
            proposalCount: number;
            clarificationCount: number;
            verificationRunId: string;
          }
        | undefined;
      const expectedDraftChecksum = storedExclusions.integrationBuild?.expectedDraftChecksum;
      if (typeof expectedDraftChecksum === 'string') {
        const applied = await applyIntegrationBuildResult({
          integrationId: task.adapterId,
          taskId: task.id,
          expectedDraftChecksum,
          proposals: parsedProposals.data,
          clarifications: result.response.clarifications,
          provenance: {
            provider: config.provider,
            model: config.model,
            promptTemplate: preview.promptTemplateVersion,
            contextFingerprint: preview.contextFingerprint,
            responseFingerprint: result.responseFingerprint,
          },
          actorId: task.createdBy,
        });
        if (applied.kind === 'not_found') throw fail(404, 'Integration no longer exists.');
        if (applied.kind === 'conflict')
          throw fail(
            409,
            'The Integration draft changed while Morphism was building. Review the latest draft and build again.',
          );
        const checks = await localVerificationChecks(task.adapterId);
        const failed = checks.filter((check) => check.status === 'failed');
        const warnings = checks.filter((check) => check.status === 'needs_expected');
        const verification = await createIntegrationVerificationRun({
          integrationId: task.adapterId,
          kind: 'local',
          status: failed.some((check) => check.blocking) ? 'failed' : 'passed',
          summary: {
            total: checks.length,
            passed: checks.filter((check) => check.status === 'passed').length,
            failed: failed.length,
            warnings: warnings.length,
            checks: checks.map((check) => ({
              id: check.id,
              name: check.name,
              status: check.status,
              blocking: check.blocking,
              detail: check.detail,
            })),
          },
          actorId: task.createdBy,
        });
        if (!verification) throw fail(404, 'Integration no longer exists.');
        application = {
          draftChecksum: applied.draftChecksum,
          proposalCount: applied.proposalCount,
          clarificationCount: applied.clarificationCount,
          verificationRunId: verification.id,
        };
      }
      return {
        proposals: parsedProposals.data,
        clarifications: result.response.clarifications,
        provenance,
        usage: result.usage,
        ...(application ? { application } : {}),
      };
    } catch (error) {
      if (!callFinished)
        await finishAICall(callId, {
          status: 'failed',
          metadata: {
            endpointHost: preview.endpointHost,
            rawValuesIncluded: false,
            errorCode: error instanceof Error ? error.name : 'PROVIDER_ERROR',
          },
        });
      throw error;
    }
  });

  app.post(
    '/api/v1/auth/login',
    {
      schema: {
        body: {
          ...objectBody,
          required: ['email', 'password'],
          properties: {
            email: { type: 'string', minLength: 3, maxLength: 320 },
            password: { type: 'string', minLength: 12, maxLength: 200 },
          },
        },
      },
    },
    async (request, reply) => {
      if ((await getWorkspaceSettings()).mode !== 'team')
        throw fail(409, 'Login is disabled in personal mode.');
      const body = request.body as { email: string; password: string };
      const user = await getUserForLogin(body.email);
      if (!user || !verifyPassword(body.password, user.passwordHash))
        throw fail(401, 'Email or password is incorrect.');
      const token = newSessionToken();
      const maxAge = 12 * 60 * 60;
      await createAuthSession(
        user.id,
        sessionTokenHash(token),
        new Date(Date.now() + maxAge * 1000).toISOString(),
      );
      return reply.header('set-cookie', sessionCookie(token, maxAge)).send({
        actor: {
          id: user.id,
          email: user.email,
          displayName: user.displayName,
          role: user.role,
          rawDataAccess: user.rawDataAccess,
        },
        expiresInSeconds: maxAge,
      });
    },
  );

  app.addHook('preHandler', async (request) => {
    if (request.url.startsWith('/api/v1/auth/login')) return;
    const settings = await getWorkspaceSettings();
    let current: WorkspaceActor | undefined;
    if (settings.mode === 'personal')
      current = (await listWorkspaceMembers()).find((item) => item.role === 'owner');
    else {
      const token = sessionTokenFromCookie(request.headers.cookie);
      current = token ? await actorForSession(sessionTokenHash(token)) : undefined;
    }
    if (!current) throw fail(401, 'Authentication is required.');
    requestActors.set(request, current);
    if (
      !current.rawDataAccess &&
      (request.url.includes('/sources') ||
        request.url.includes('/quality') ||
        request.url.includes('/suggestions') ||
        request.url.includes('/drift') ||
        request.url.includes('/artifacts/'))
    )
      throw fail(403, 'Raw-data access is required for this action.');
    const roles = await permittedRoles(request.url, request.method);
    if (roles && !roles.includes(current.role))
      throw fail(403, `${current.role} cannot perform this action.`);
    if (request.method === 'GET') return;
  });

  app.get('/api/v1/auth/session', async (request) => ({
    workspace: await getWorkspaceSettings(),
    actor: actor(request),
  }));

  await registerIntegrationRoutes(app, {
    actor,
    providerRevision: (record) => {
      try {
        const secret = providerSecret(record);
        return secret ? providerConfigurationRevision(record, secret) : undefined;
      } catch {
        return undefined;
      }
    },
    verifiedProvider: async () => {
      for (const record of await listAIProviderConfigs()) {
        let secret: string | undefined;
        try {
          secret = providerSecret(record);
        } catch {
          continue;
        }
        if (!secret) continue;
        const revision = providerConfigurationRevision(record, secret);
        if (!await providerRevisionIsVerified(record, secret)) continue;
        const credentialStorage = getSessionProviderSecret(record.id)
          ? ('session' as const)
          : environmentProviderSecret(record.provider)
            ? ('environment' as const)
            : record.encryptedSecret
              ? ('encrypted' as const)
              : undefined;
        if (!credentialStorage) continue;
        return {
          record,
          config: await providerConfig(record),
          secret,
          revision,
          credentialStorage,
        };
      }
      return undefined;
    },
    interpretIntent: executeIntentInterpretation,
    interpretRule: executeRuleInterpretation,
    runLocalVerification: localVerificationChecks,
  });
  app.post('/api/v1/auth/logout', async (request, reply) => {
    const token = sessionTokenFromCookie(request.headers.cookie);
    if (token) await deleteAuthSession(sessionTokenHash(token));
    return reply.header('set-cookie', clearSessionCookie()).send({ loggedOut: true });
  });

  app.get('/api/v1/workspace', async () => ({
    workspace: await getWorkspaceSettings(),
    members: await listWorkspaceMembers(),
  }));
  app.patch(
    '/api/v1/workspace',
    {
      schema: {
        body: {
          ...objectBody,
          required: ['name', 'mode', 'approval'],
          properties: {
            name: { type: 'string', minLength: 1, maxLength: 100 },
            mode: { enum: ['personal', 'team'] },
            approval: { enum: ['self', 'one_reviewer', 'four_eyes'] },
          },
        },
      },
    },
    async (request) => {
      const body = request.body as {
        name: string;
        mode: 'personal' | 'team';
        approval: 'self' | 'one_reviewer' | 'four_eyes';
      };
      if (body.mode === 'team' && body.approval === 'self')
        throw fail(400, 'Team mode requires one reviewer or four-eyes approval.');
      if (body.mode === 'personal' && body.approval !== 'self')
        throw fail(400, 'Personal mode uses self approval.');
      try {
        return await saveWorkspaceSettings({ ...body, actorId: actor(request).id });
      } catch (reason) {
        throw fail(
          409,
          reason instanceof Error ? reason.message : 'Workspace policy could not be changed.',
        );
      }
    },
  );
  app.post(
    '/api/v1/workspace/members',
    {
      schema: {
        body: {
          ...objectBody,
          required: ['email', 'displayName', 'password', 'role', 'rawDataAccess'],
          properties: {
            email: { type: 'string', minLength: 3, maxLength: 320 },
            displayName: { type: 'string', minLength: 1, maxLength: 100 },
            password: { type: 'string', minLength: 12, maxLength: 200 },
            role: { enum: ['owner', 'admin', 'mapper', 'reviewer', 'operator', 'viewer'] },
            rawDataAccess: { type: 'boolean' },
          },
        },
      },
    },
    async (request, reply) => {
      const body = request.body as {
        email: string;
        displayName: string;
        password: string;
        role: WorkspaceRole;
        rawDataAccess: boolean;
      };
      return reply.status(201).send(
        await saveWorkspaceMember({
          ...body,
          passwordHash: hashPassword(body.password),
          actorId: actor(request).id,
        }),
      );
    },
  );
  app.get(
    '/api/v1/projects',
    { schema: { querystring: { type: 'object', properties: { archived: { type: 'boolean' } } } } },
    async (request) => await listProjects((request.query as { archived?: boolean }).archived ?? false),
  );
  app.post(
    '/api/v1/projects',
    {
      schema: {
        body: {
          ...objectBody,
          required: ['name'],
          properties: {
            name: { type: 'string', minLength: 1, maxLength: 100 },
            description: { type: 'string', maxLength: 1000 },
            partnerName: { type: 'string', maxLength: 100 },
          },
        },
      },
    },
    async (request, reply) =>
      reply
        .status(201)
        .send(
          await createProject(
            request.body as { name: string; description?: string; partnerName?: string },
          ),
        ),
  );
  app.get('/api/v1/projects/:projectId', async (request) => {
    const result = await getProject((request.params as { projectId: string }).projectId);
    if (!result) throw fail(404, 'Project not found.');
    return result;
  });
  app.patch(
    '/api/v1/projects/:projectId',
    {
      schema: {
        body: {
          ...objectBody,
          properties: {
            name: { type: 'string', minLength: 1, maxLength: 100 },
            description: { type: 'string', maxLength: 1000 },
            partnerName: { type: 'string', maxLength: 100 },
            action: { enum: ['archive', 'restore'] },
          },
        },
      },
    },
    async (request) => {
      const result = await updateProject(
        (request.params as { projectId: string }).projectId,
        request.body as {
          name?: string;
          description?: string;
          partnerName?: string;
          action?: 'archive' | 'restore';
        },
      );
      if (!result) throw fail(404, 'Project not found.');
      return result;
    },
  );
  app.delete(
    '/api/v1/projects/:projectId',
    {
      schema: {
        body: {
          ...objectBody,
          required: ['confirmation'],
          properties: { confirmation: { const: 'DELETE' } },
        },
      },
    },
    async (request, reply) => {
      if ((request.body as { confirmation: string }).confirmation !== 'DELETE')
        throw fail(400, 'Type DELETE to confirm project deletion.');
      if (!await deleteProject((request.params as { projectId: string }).projectId))
        throw fail(404, 'Project not found.');
      return reply.status(204).send();
    },
  );
  app.post(
    '/api/v1/projects/:projectId/adapters',
    {
      schema: {
        body: {
          ...objectBody,
          required: ['name'],
          properties: {
            name: { type: 'string', minLength: 1, maxLength: 100 },
            description: { type: 'string', maxLength: 1000 },
          },
        },
      },
    },
    async (request, reply) => {
      const adapter = await createAdapter(
        (request.params as { projectId: string }).projectId,
        request.body as { name: string; description?: string },
      );
      if (!adapter) throw fail(404, 'Project not found.');
      return reply.status(201).send(adapter);
    },
  );
  app.get('/api/v1/adapters/:adapterId', async (request) => {
    const result = await getAdapter((request.params as { adapterId: string }).adapterId);
    if (!result) throw fail(404, 'Adapter not found.');
    const rawDataAccess = actor(request).rawDataAccess;
    const target = result.target
      ? presentTargetForBrowser(
          result.target as { schema_json?: string },
          rawDataAccess,
        )
      : null;
    return {
      ...result,
      sources: result.sources.map((source) =>
        presentSourceForBrowser(source, rawDataAccess),
      ),
      target,
      draft: sanitizeContractForBrowser(result.draft, rawDataAccess),
      targetFields: target?.schema_json
        ? (await normalizeTarget('json_schema', JSON.parse(target.schema_json))).fields
        : [],
    };
  });
  app.post(
    '/api/v1/adapters/:adapterId/sources',
    {
      schema: {
        consumes: ['multipart/form-data'],
        querystring: {
          type: 'object',
          properties: { selectedSheet: { type: 'string' }, retain: { type: 'boolean' } },
        },
      },
    },
    async (request, reply) => {
      const adapterId = (request.params as { adapterId: string }).adapterId;
      if (!await getAdapter(adapterId)) throw fail(404, 'Adapter not found.');
      if (!request.isMultipart()) throw fail(400, 'Expected a multipart file upload.');
      const query = request.query as { selectedSheet?: string; retain?: boolean };
      if (query.retain && !masterKeyFromEnvironment())
        throw fail(409, 'Retention requires MORPHISM_MASTER_KEY; ephemeral mode is active.');
      const part = await request.file();
      if (!part) throw fail(400, 'Choose one source file.');
      const bytes = await part.toBuffer();
      const extension = part.filename.toLowerCase().split('.').at(-1) ?? '';
      const formatLimit =
        extension === 'xlsx' ? SOURCE_LIMITS.xlsxBytes : SOURCE_LIMITS.ordinaryBytes;
      if (bytes.length > formatLimit)
        throw fail(413, `This format is limited to ${Math.round(formatLimit / 1024 / 1024)} MB.`);
      const filename = safeFileName(part.filename);
      const tempPath = resolve(morphismHome(), 'temp', `upload_${randomUUID()}`);
      writeFileSync(tempPath, bytes, { flag: 'wx', mode: 0o600 });
      const artifact = await createSourceArtifact({
        adapterId,
        filename,
        format: extension,
        checksum: `sha256:${createHash('sha256').update(bytes).digest('hex')}`,
        sizeBytes: bytes.length,
        ...(query.selectedSheet ? { selectedSheet: query.selectedSheet } : {}),
        retain: query.retain ?? false,
        tempPath,
        mimeType: part.mimetype,
      });
      await attachSourceToDraft(adapterId, artifact.id);
      return reply
        .status(202)
        .send(presentSourceForBrowser(artifact, actor(request).rawDataAccess));
    },
  );
  app.get('/api/v1/sources/:sourceId', async (request) => {
    const result = await getSourceArtifact((request.params as { sourceId: string }).sourceId);
    if (!result) throw fail(404, 'Source artifact not found.');
    return presentSourceForBrowser(result, actor(request).rawDataAccess);
  });
  app.patch(
    '/api/v1/sources/:sourceId/fields/:fieldName',
    {
      schema: {
        body: {
          ...objectBody,
          properties: {
            inferredType: { enum: ['null', 'string', 'integer', 'decimal', 'boolean', 'date'] },
            sensitiveKinds: {
              type: 'array',
              maxItems: 8,
              items: { type: 'string', maxLength: 40 },
            },
            description: { type: 'string', maxLength: 500 },
            neverShareable: { type: 'boolean' },
          },
        },
      },
    },
    async (request) => {
      const params = request.params as { sourceId: string; fieldName: string };
      const result = await updateSourceField(
        params.sourceId,
        params.fieldName,
        request.body as {
          inferredType?: string;
          sensitiveKinds?: string[];
          description?: string;
          neverShareable?: boolean;
        },
      );
      if (!result) throw fail(404, 'Source field not found.');
      return presentSourceForBrowser(result, actor(request).rawDataAccess);
    },
  );
  app.get('/api/v1/security/status', async () => ({
    mode: masterKeyFromEnvironment() ? 'encrypted' : 'ephemeral',
    retentionAvailable: Boolean(masterKeyFromEnvironment()),
    rawPersistenceDefault: false,
  }));
  app.get('/api/v1/ai/providers', async () => (await listAIProviderConfigs()).map(publicProvider));
  app.post(
    '/api/v1/ai/providers',
    {
      schema: {
        body: {
          ...objectBody,
          required: ['provider', 'model', 'privacyAcknowledged'],
          properties: {
            id: { type: 'string', maxLength: 100 },
            provider: {
              enum: ['openai', 'anthropic', 'gemini', 'mistral', 'openai_compatible'],
            },
            model: { type: 'string', minLength: 1, maxLength: 200 },
            endpoint: { type: 'string', maxLength: 500 },
            apiKey: { type: 'string', minLength: 1, maxLength: 10000 },
            organisationId: { type: 'string', maxLength: 200 },
            projectId: { type: 'string', maxLength: 200 },
            inputPricePerMillion: { type: 'number', minimum: 0, maximum: 100000 },
            outputPricePerMillion: { type: 'number', minimum: 0, maximum: 100000 },
            privacyAcknowledged: { type: 'boolean' },
            customEndpointAcknowledged: { type: 'boolean' },
            retentionWarning: { type: 'string', maxLength: 1000 },
            persistSecret: { type: 'boolean' },
          },
        },
      },
    },
    async (request, reply) => {
      const body = request.body as {
        id?: string;
        provider: ProviderConfig['provider'];
        model: string;
        endpoint?: string;
        apiKey?: string;
        organisationId?: string;
        projectId?: string;
        inputPricePerMillion?: number;
        outputPricePerMillion?: number;
        privacyAcknowledged: boolean;
        customEndpointAcknowledged?: boolean;
        retentionWarning?: string;
        persistSecret?: boolean;
      };
      if (!body.privacyAcknowledged)
        throw fail(400, 'Acknowledge the provider privacy warning before saving.');
      if (body.provider === 'openai_compatible') {
        if (!body.endpoint || !body.customEndpointAcknowledged)
          throw fail(400, 'Custom endpoints require an exact URL and explicit acknowledgement.');
        try {
          const endpoint = new URL(body.endpoint);
          if (endpoint.search || endpoint.hash)
            throw new Error('Provider endpoint query strings and fragments are not allowed.');
          await assertSafeCustomEndpoint(body.endpoint);
        } catch {
          throw fail(400, 'Provider endpoint is invalid or unsafe.');
        }
      } else if (body.endpoint)
        throw fail(400, 'Custom endpoints are available only for OpenAI-compatible providers.');
      const key = masterKeyFromEnvironment();
      if (body.persistSecret && body.apiKey && !key)
        throw fail(409, 'Persistent provider keys require MORPHISM_MASTER_KEY.');
      const encryptedSecret =
        body.persistSecret && body.apiKey && key
          ? encryptProviderSecret(body.apiKey, key).toString('base64')
          : undefined;
      const record = await saveAIProviderConfig({
        ...(body.id ? { id: body.id } : {}),
        provider: body.provider,
        model: body.model,
        ...(body.endpoint ? { endpoint: body.endpoint } : {}),
        ...(encryptedSecret ? { encryptedSecret } : {}),
        config: {
          organisationId: body.organisationId,
          projectId: body.projectId,
          inputPricePerMillion: body.inputPricePerMillion,
          outputPricePerMillion: body.outputPricePerMillion,
          privacyAcknowledged: true,
          customEndpointAcknowledged: body.customEndpointAcknowledged ?? false,
          retentionWarning:
            body.retentionWarning ??
            'Review the configured provider retention policy before sending.',
        },
      });
      if (body.apiKey) {
        if (body.persistSecret) {
          deleteSessionProviderSecret(record.id);
        } else {
          await clearAIProviderEncryptedSecret(record.id);
          setSessionProviderSecret(record.id, body.apiKey);
        }
      }
      return reply
        .status(body.id ? 200 : 201)
        .send(await publicProvider((await getAIProviderConfig(record.id))!));
    },
  );
  app.delete('/api/v1/ai/providers/:configId', async (request, reply) => {
    const configId = (request.params as { configId: string }).configId;
    deleteSessionProviderSecret(configId);
    if (!await deleteAIProviderConfig(configId)) throw fail(404, 'Provider configuration not found.');
    return reply.status(204).send();
  });
  app.post('/api/v1/ai/providers/:configId/test-preview', async (request) => {
    const configId = (request.params as { configId: string }).configId;
    const record = await getAIProviderConfig(configId);
    if (!record) throw fail(404, 'Provider configuration not found.');
    const secret = providerSecret(record);
    if (!secret) throw fail(409, 'Provider key is not configured.');
    const call = await providerTestCall(record);
    const token = `${randomUUID()}${randomUUID()}`;
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const expiresAt = Date.now() + 120_000;
    const currentActor = actor(request);
    for (const [hash, confirmation] of externalConfirmations)
      if (confirmation.expiresAt <= Date.now()) externalConfirmations.delete(hash);
    externalConfirmations.set(tokenHash, {
      actorId: currentActor.id,
      providerConfigId: record.id,
      providerRevision: providerConfigurationRevision(record, secret),
      callFingerprint: contractChecksum(call),
      expiresAt,
    });
    await appendAudit(
      'external_call.previewed',
      'ai_provider_config',
      record.id,
      { callFingerprint: contractChecksum(call), expiresAt: new Date(expiresAt).toISOString() },
      currentActor.id,
    );
    return externalCallPreviewSchema.parse({
      ...call,
      confirmationToken: token,
      expiresAt: new Date(expiresAt).toISOString(),
    });
  });
  app.post(
    '/api/v1/ai/providers/:configId/test',
    {
      schema: {
        body: {
          ...objectBody,
          required: ['confirmationToken'],
          properties: { confirmationToken: { type: 'string', minLength: 1, maxLength: 200 } },
        },
      },
    },
    async (request) => {
      const configId = (request.params as { configId: string }).configId;
      const record = await getAIProviderConfig(configId);
      if (!record) throw fail(404, 'Provider configuration not found.');
      const confirmationToken = (request.body as { confirmationToken: string })
        .confirmationToken;
      const tokenHash = createHash('sha256').update(confirmationToken).digest('hex');
      const confirmation = externalConfirmations.get(tokenHash);
      externalConfirmations.delete(tokenHash);
      const secret = providerSecret(record);
      if (!secret) throw fail(409, 'Provider key is not configured.');
      const call = await providerTestCall(record);
      if (
        !confirmation ||
        confirmation.expiresAt <= Date.now() ||
        confirmation.actorId !== actor(request).id ||
        confirmation.providerConfigId !== record.id ||
        confirmation.providerRevision !== providerConfigurationRevision(record, secret) ||
        confirmation.callFingerprint !== contractChecksum(call)
      )
        throw fail(
          409,
          'External-call confirmation is missing, expired, replayed, or no longer current.',
        );
      await appendAudit(
        'external_call.confirmed',
        'ai_provider_config',
        record.id,
        { callFingerprint: contractChecksum(call) },
        actor(request).id,
      );
      const callId = await createAICall({
        providerConfigId: record.id,
        task: 'connection_test',
        promptTemplateVersion: 'connection-v1',
        contextFingerprint: 'sha256:no-project-data',
        tokenEstimate: 48,
        status: 'approved',
        metadata: {
          endpointHost: new URL(providerEndpoint(await providerConfig(record))).host,
          fieldCount: 0,
          excludedCount: 0,
          rawValuesIncluded: false,
        },
      });
      try {
        const abortSignal = AbortSignal.timeout(PROVIDER_ATTEMPT_TIMEOUT_MS);
        const capabilities = await resolveCapabilities(await providerConfig(record), secret, {
          signal: abortSignal,
        });
        const result = await executeConnectionTest({
          config: await providerConfig(record),
          secret,
          runtime: {
            ...(capabilities.outputTokenLimit
              ? { maxOutputTokens: capabilities.outputTokenLimit }
              : {}),
            abortSignal,
          },
        });
        await finishAICall(callId, {
          status: 'received',
          metadata: {
            endpointHost: new URL(providerEndpoint(await providerConfig(record))).host,
            fieldCount: 0,
            excludedCount: 0,
            rawValuesIncluded: false,
            providerConfigUpdatedAt: record.updatedAt,
            providerConfigRevision: providerConfigurationRevision(record, secret),
            inputTokens: result.inputTokens,
            outputTokens: result.outputTokens,
          },
        });
        return { ok: true };
      } catch (error) {
        await finishAICall(callId, {
          status: 'failed',
          metadata: {
            endpointHost: new URL(providerEndpoint(await providerConfig(record))).host,
            rawValuesIncluded: false,
            providerConfigUpdatedAt: record.updatedAt,
            providerConfigRevision: providerConfigurationRevision(record, secret),
            errorCode: error instanceof Error ? error.name : 'PROVIDER_ERROR',
          },
        });
        throw expose(fail(502, await providerConnectionFailure(error)));
      }
    },
  );
  app.get('/api/v1/ai/calls', async () =>
    (await listAICalls()).map((row) => ({
      ...row,
      metadata: JSON.parse(String(row.metadata_json)),
      metadata_json: undefined,
    })),
  );
  app.delete(
    '/api/v1/ai/calls',
    {
      schema: {
        body: {
          ...objectBody,
          required: ['confirmation'],
          properties: { confirmation: { const: 'DELETE AI HISTORY' } },
        },
      },
    },
    async (request) => {
      if ((request.body as { confirmation: string }).confirmation !== 'DELETE AI HISTORY')
        throw fail(400, 'Type DELETE AI HISTORY to confirm.');
      return { deleted: await deleteAIHistory() };
    },
  );
  app.post(
    '/api/v1/target-schema/normalize',
    {
      schema: {
        body: {
          ...objectBody,
          required: ['mode', 'value'],
          properties: { mode: { enum: ['json_schema', 'sample', 'visual'] }, value: {} },
        },
      },
    },
    async (request) => {
      const body = request.body as { mode: TargetMode; value: unknown };
      const normalized = await normalizeTarget(body.mode, body.value);
      const schema = sanitizeJsonSchemaForBrowser(
        normalized.schema,
        actor(request).rawDataAccess,
      );
      return importJsonSchema(schema);
    },
  );
  app.post(
    '/api/v1/adapters/:adapterId/target-schema',
    {
      schema: {
        body: {
          ...objectBody,
          required: ['name', 'mode', 'value'],
          properties: {
            name: { type: 'string', minLength: 1, maxLength: 100 },
            mode: { enum: ['json_schema', 'sample', 'visual'] },
            value: {},
          },
        },
      },
    },
    async (request, reply) => {
      const body = request.body as { name: string; mode: TargetMode; value: unknown };
      const normalized = await normalizeTarget(body.mode, body.value);
      const saved = await attachTargetSchema((request.params as { adapterId: string }).adapterId, {
        name: body.name,
        schema: normalized.schema,
      });
      if (!saved) throw fail(404, 'Adapter not found.');
      const rawDataAccess = actor(request).rawDataAccess;
      const schema = sanitizeJsonSchemaForBrowser(normalized.schema, rawDataAccess);
      return reply.status(201).send({
        target: presentTargetForBrowser(saved, rawDataAccess),
        fields: importJsonSchema(schema).fields,
      });
    },
  );
  app.post('/api/v1/adapters/:adapterId/suggestions/heuristic', async (request) => {
    const adapterId = (request.params as { adapterId: string }).adapterId;
    const workspace = await getAdapter(adapterId);
    if (!workspace) throw fail(404, 'Adapter not found.');
    const source = workspace.sources.find((item) => item.status === 'ready' && item.profile);
    const target = workspace.target as { schema_json?: string } | null;
    if (!source?.profile || !target?.schema_json)
      throw fail(409, 'Profile a source and define a target before generating suggestions.');
    const fields = importJsonSchema(JSON.parse(target.schema_json)).fields;
    return {
      suggestions: suggestMappings(
        (source.profile as { fields: MatchSourceField[] }).fields,
        fields,
        await listMappingMemory(adapterId) as MappingMemory[],
      ),
      generatedAt: new Date().toISOString(),
      provider: 'deterministic',
    };
  });
  const aiRequestSchema = {
    schema: {
      body: {
        ...objectBody,
        required: ['providerConfigId'],
        properties: {
          providerConfigId: { type: 'string', minLength: 1, maxLength: 100 },
          previewFingerprint: { type: 'string', maxLength: 100 },
          excludedFields: {
            type: 'array',
            maxItems: 500,
            items: { type: 'string', maxLength: 300 },
          },
          excludedSamples: {
            type: 'object',
            additionalProperties: {
              type: 'array',
              maxItems: 5,
              items: { type: 'integer', minimum: 0, maximum: 4 },
            },
          },
        },
      },
    },
  } as const;
  app.get('/api/v1/integrations/:integrationId/build', async (request) => {
    const integrationId = (request.params as { integrationId: string }).integrationId;
    if (!await getAdapter(integrationId)) throw fail(404, 'Integration not found.');
    const task = await latestIntegrationBuildTask(integrationId);
    return { task: task ? await publicAIAnalysisTask(task) : null };
  });
  app.post('/api/v1/integrations/:integrationId/build', async (request, reply) => {
    const integrationId = (request.params as { integrationId: string }).integrationId;
    const body = request.body as {
      providerConfigId?: unknown;
      previewFingerprint?: unknown;
      excludedFields?: unknown;
      excludedSamples?: unknown;
    };
    if (typeof body?.providerConfigId !== 'string' || !body.providerConfigId)
      throw fail(400, 'Provider configuration is required.');
    if (typeof body.previewFingerprint !== 'string' || !body.previewFingerprint)
      throw fail(400, 'Approve the exact Privacy Preview before building.');
    const excludedFields = Array.isArray(body.excludedFields)
      ? body.excludedFields.filter((value): value is string => typeof value === 'string')
      : undefined;
    const excludedSamples =
      body.excludedSamples && typeof body.excludedSamples === 'object'
        ? (body.excludedSamples as Record<string, number[]>)
        : undefined;
    const workspace = await getAdapter(integrationId);
    if (!workspace) throw fail(404, 'Integration not found.');
    const record = await getAIProviderConfig(body.providerConfigId);
    if (!record) throw fail(404, 'Provider configuration not found.');
    const config = await providerConfig(record);
    if (!config.privacyAcknowledged)
      throw fail(409, 'Provider privacy warning has not been acknowledged.');
    const secret = providerSecret(record);
    if (!secret || !await providerRevisionIsVerified(record, secret))
      throw fail(409, 'Verify this provider configuration before building an Integration.');
    const source = workspace.sources.find((item) => item.status === 'ready' && item.profile);
    const target = workspace.target as { schema_json?: string } | null;
    if (!source?.profile || !target?.schema_json)
      throw fail(409, 'A profiled source and destination contract are required before building.');
    const preview = preparePrivacyPreview({
      config,
      sourceFields: (source.profile as { fields: ProfileFieldForAI[] }).fields,
      targetFields: importJsonSchema(JSON.parse(target.schema_json)).fields,
      businessContext: await mappingBusinessContext(integrationId),
      ...(excludedFields ? { excludedFields } : {}),
      ...(excludedSamples ? { excludedSamples } : {}),
    });
    if (preview.contextFingerprint !== body.previewFingerprint)
      throw fail(409, 'Privacy Preview changed. Review and approve the current payload.');
    const duplicate = await findActiveAIAnalysisTask({
      adapterId: integrationId,
      providerConfigId: record.id,
      previewFingerprint: preview.contextFingerprint,
    });
    if (
      duplicate &&
      duplicate.exclusions.integrationBuild &&
      typeof duplicate.exclusions.integrationBuild === 'object'
    )
      return reply.status(202).send({ taskId: duplicate.id, duplicate: true });
    const task = await createAIAnalysisTask({
      adapterId: integrationId,
      providerConfigId: record.id,
      previewFingerprint: preview.contextFingerprint,
      exclusions: {
        ...(excludedFields ? { excludedFields } : {}),
        ...(excludedSamples ? { excludedSamples } : {}),
        integrationBuild: {
          expectedDraftChecksum: contractChecksum(workspace.draft),
        },
      },
      traceId: request.id,
      createdBy: actor(request).id,
    });
    analysisTasks.start(task.id);
    return reply.status(202).send({ taskId: task.id, duplicate: false });
  });
  app.post(
    '/api/v1/adapters/:adapterId/suggestions/ai/preview',
    aiRequestSchema,
    async (request) => {
      const adapterId = (request.params as { adapterId: string }).adapterId;
      const body = request.body as {
        providerConfigId: string;
        excludedFields?: string[];
        excludedSamples?: Record<string, number[]>;
      };
      const workspace = await getAdapter(adapterId);
      if (!workspace) throw fail(404, 'Adapter not found.');
      const record = await getAIProviderConfig(body.providerConfigId);
      if (!record) throw fail(404, 'Provider configuration not found.');
      const config = await providerConfig(record);
      if (!config.privacyAcknowledged)
        throw fail(409, 'Provider privacy warning has not been acknowledged.');
      const source = workspace.sources.find((item) => item.status === 'ready' && item.profile);
      const target = workspace.target as { schema_json?: string } | null;
      if (!source?.profile || !target?.schema_json)
        throw fail(409, 'AI suggestions require a profiled source and target schema.');
      return {
        preview: preparePrivacyPreview({
          config,
          sourceFields: (source.profile as { fields: ProfileFieldForAI[] }).fields,
          targetFields: importJsonSchema(JSON.parse(target.schema_json)).fields,
          businessContext: await mappingBusinessContext(adapterId),
          ...(body.excludedFields ? { excludedFields: body.excludedFields } : {}),
          ...(body.excludedSamples ? { excludedSamples: body.excludedSamples } : {}),
        }),
      };
    },
  );
  app.post('/api/v1/adapters/:adapterId/suggestions/ai/run', aiRequestSchema, async (request, reply) => {
    const adapterId = (request.params as { adapterId: string }).adapterId;
    const body = request.body as {
      providerConfigId: string;
      previewFingerprint?: string;
      excludedFields?: string[];
      excludedSamples?: Record<string, number[]>;
    };
    if (!body.previewFingerprint)
      throw fail(400, 'Approve the exact Privacy Preview before sending.');
    const workspace = await getAdapter(adapterId);
    if (!workspace) throw fail(404, 'Adapter not found.');
    const record = await getAIProviderConfig(body.providerConfigId);
    if (!record) throw fail(404, 'Provider configuration not found.');
    const config = await providerConfig(record);
    if (!config.privacyAcknowledged)
      throw fail(409, 'Provider privacy warning has not been acknowledged.');
    const source = workspace.sources.find((item) => item.status === 'ready' && item.profile);
    const target = workspace.target as { schema_json?: string } | null;
    if (!source?.profile || !target?.schema_json)
      throw fail(409, 'AI suggestions require a profiled source and target schema.');
    const sourceFields = (source.profile as { fields: ProfileFieldForAI[] }).fields;
    const targetFields = importJsonSchema(JSON.parse(target.schema_json)).fields;
    const preview = preparePrivacyPreview({
      config,
      sourceFields,
      targetFields,
      businessContext: await mappingBusinessContext(adapterId),
      ...(body.excludedFields ? { excludedFields: body.excludedFields } : {}),
      ...(body.excludedSamples ? { excludedSamples: body.excludedSamples } : {}),
    });
    if (preview.contextFingerprint !== body.previewFingerprint)
      throw fail(409, 'Privacy Preview changed. Review and approve the current payload.');
    const duplicate = await findActiveAIAnalysisTask({
      adapterId,
      providerConfigId: record.id,
      previewFingerprint: preview.contextFingerprint,
    });
    if (duplicate) return reply.status(202).send({ taskId: duplicate.id, duplicate: true });
    const task = await createAIAnalysisTask({
      adapterId,
      providerConfigId: record.id,
      previewFingerprint: preview.contextFingerprint,
      exclusions: {
        ...(body.excludedFields ? { excludedFields: body.excludedFields } : {}),
        ...(body.excludedSamples ? { excludedSamples: body.excludedSamples } : {}),
      },
      traceId: request.id,
      createdBy: actor(request).id,
    });
    analysisTasks.start(task.id);
    return reply.status(202).send({ taskId: task.id });
  });
  app.get('/api/v1/ai/tasks/:taskId', async (request) => {
    const task = await getAIAnalysisTask((request.params as { taskId: string }).taskId);
    if (!task) throw fail(404, 'AI analysis task not found.');
    return { ...await publicAIAnalysisTask(task), traceId: task.traceId };
  });
  app.post('/api/v1/ai/tasks/:taskId/cancel', async (request) => {
    const task = await analysisTasks.cancel((request.params as { taskId: string }).taskId);
    if (!task) throw fail(404, 'AI analysis task not found.');
    return { id: task.id, status: task.status, stage: task.stage };
  });
  app.get('/api/v1/adapters/:adapterId/quality', async (request) => {
    const adapterId = (request.params as { adapterId: string }).adapterId;
    const workspace = await getAdapter(adapterId);
    if (!workspace) throw fail(404, 'Adapter not found.');
    const source = workspace.sources.find((item) => item.status === 'ready' && item.profile);
    const target = workspace.target as { schema_json?: string } | null;
    if (!source?.profile || !target?.schema_json)
      throw fail(409, 'Quality analysis requires a profiled source and target schema.');
    const profile = source.profile as { previewRows?: SampledRow[] };
    if (!profile.previewRows?.length)
      throw fail(409, 'This profile predates safe preview samples. Re-profile the source.');
    const targetFields = importJsonSchema(JSON.parse(target.schema_json)).fields;
    const contract = contractForWorkspace(workspace);
    const config = qualityConfigFromDraft(workspace.draft);
    return {
      config,
      recommendedValidations: targetValidationRules(targetFields),
      analysis: analysePreview(contract, profile.previewRows, targetFields, config),
      tests: runTestBench(contract, targetFields, config, profile.previewRows),
      targetFields,
      previewLimit: 1_000,
      defaultPageSize: 100,
    };
  });
  app.patch(
    '/api/v1/adapters/:adapterId/quality',
    {
      schema: {
        body: {
          ...objectBody,
          required: ['failurePolicy', 'validations', 'reconciliation', 'fixtures'],
          properties: {
            failurePolicy: { enum: ['quarantine', 'reject', 'fail_job'] },
            validations: { type: 'array', maxItems: 500, items: { type: 'object' } },
            reconciliation: { type: 'array', maxItems: 200, items: { type: 'object' } },
            fixtures: { type: 'array', maxItems: 200, items: { type: 'object' } },
            exceptions: { type: 'array', maxItems: 200, items: { type: 'object' } },
          },
        },
      },
    },
    async (request) => {
      const adapterId = (request.params as { adapterId: string }).adapterId;
      const workspace = await getAdapter(adapterId);
      if (!workspace) throw fail(404, 'Adapter not found.');
      const input = request.body as QualityConfig;
      input.exceptions ??= qualityConfigFromDraft(workspace.draft).exceptions ?? [];
      for (const fixture of input.fixtures) {
        if (
          typeof fixture.id !== 'string' ||
          !fixture.id ||
          typeof fixture.name !== 'string' ||
          !Array.isArray(fixture.input) ||
          fixture.input.length > 100 ||
          (fixture.expected !== undefined && !Array.isArray(fixture.expected))
        )
          throw fail(400, 'Fixtures require an ID, name, and at most 100 input rows.');
      }
      const current = contractForWorkspace(workspace);
      const candidate = contractSchema.safeParse({
        ...current,
        validations: input.validations,
        reconciliation: input.reconciliation,
      });
      if (!candidate.success)
        throw fail(400, `Invalid quality rule: ${candidate.error.issues[0]?.message}.`);
      const saved = await saveQualityConfig(adapterId, input);
      if (!saved) throw fail(404, 'Adapter not found.');
      return { config: input, savedAt: new Date().toISOString() };
    },
  );

  app.post(
    '/api/v1/contracts/:contractId/reconciliation-exceptions',
    {
      schema: {
        body: {
          ...objectBody,
          required: ['reconciliationId', 'reason'],
          properties: {
            reconciliationId: { type: 'string', minLength: 1, maxLength: 200 },
            reason: { type: 'string', minLength: 1, maxLength: 2000 },
          },
        },
      },
    },
    async (request, reply) => {
      const contractId = (request.params as { contractId: string }).contractId;
      const record = await getContractVersion(contractId);
      if (!record || !['draft', 'in_review'].includes(record.status))
        throw fail(404, 'Mutable contract draft not found.');
      const workspace = await getAdapter(record.adapterId);
      if (!workspace || workspace.adapter.activeDraftVersionId !== contractId)
        throw fail(409, 'Exception must belong to the active draft version.');
      const body = request.body as { reconciliationId: string; reason: string };
      const config = qualityConfigFromDraft(workspace.draft);
      if (!config.reconciliation.some((item) => item.id === body.reconciliationId))
        throw fail(404, 'Reconciliation rule not found.');
      const exception = {
        id: `rex_${randomUUID().replaceAll('-', '')}`,
        reconciliation_id: body.reconciliationId,
        reason: body.reason,
        status: 'requested' as const,
        requested_by: actor(request).id,
        requested_at: new Date().toISOString(),
      };
      await saveQualityConfig(record.adapterId, {
        ...config,
        exceptions: [...(config.exceptions ?? []), exception],
      });
      await appendAudit(
        'reconciliation_exception.requested',
        'contract_version',
        contractId,
        { exceptionId: exception.id, reconciliationId: body.reconciliationId, reasonPresent: true },
        actor(request).id,
      );
      return reply.status(201).send(exception);
    },
  );

  app.post(
    '/api/v1/contracts/:contractId/reconciliation-exceptions/:exceptionId/approve',
    {
      schema: {
        body: {
          ...objectBody,
          required: ['decision', 'comment'],
          properties: {
            decision: { enum: ['approved', 'rejected'] },
            comment: { type: 'string', minLength: 1, maxLength: 2000 },
          },
        },
      },
    },
    async (request) => {
      const params = request.params as { contractId: string; exceptionId: string };
      const record = await getContractVersion(params.contractId);
      if (!record || !['draft', 'in_review'].includes(record.status))
        throw fail(404, 'Mutable contract draft not found.');
      const workspace = await getAdapter(record.adapterId);
      if (!workspace || workspace.adapter.activeDraftVersionId !== params.contractId)
        throw fail(409, 'Exception must belong to the active draft version.');
      const config = qualityConfigFromDraft(workspace.draft);
      const existing = config.exceptions?.find((item) => item.id === params.exceptionId);
      if (!existing) throw fail(404, 'Reconciliation exception not found.');
      const body = request.body as { decision: 'approved' | 'rejected'; comment: string };
      const updated = {
        ...existing,
        status: body.decision,
        approved_by: actor(request).id,
        approved_at: new Date().toISOString(),
      };
      await saveQualityConfig(record.adapterId, {
        ...config,
        exceptions: config.exceptions!.map((item) => (item.id === updated.id ? updated : item)),
      });
      await appendAudit(
        `reconciliation_exception.${body.decision}`,
        'contract_version',
        params.contractId,
        {
          exceptionId: updated.id,
          reconciliationId: updated.reconciliation_id,
          commentPresent: true,
        },
        actor(request).id,
      );
      return updated;
    },
  );
  app.post('/api/v1/adapters/:adapterId/quality/fixtures/generate', async (request) => {
    const adapterId = (request.params as { adapterId: string }).adapterId;
    const workspace = await getAdapter(adapterId);
    if (!workspace) throw fail(404, 'Adapter not found.');
    const source = workspace.sources.find((item) => item.status === 'ready' && item.profile);
    const target = workspace.target as { schema_json?: string } | null;
    const profile = source?.profile as { previewRows?: SampledRow[] } | undefined;
    if (!profile?.previewRows?.[0] || !target?.schema_json)
      throw fail(409, 'Edge-case generation requires safe preview samples and a target.');
    return {
      suggestions: suggestEdgeCaseFixtures(
        contractForWorkspace(workspace),
        importJsonSchema(JSON.parse(target.schema_json)).fields,
        profile.previewRows[0].values,
      ),
    };
  });
  app.post(
    '/api/v1/adapters/:adapterId/quality/fixtures/:fixtureId/accept-expected',
    {
      schema: {
        body: {
          ...objectBody,
          required: ['confirmation'],
          properties: { confirmation: { const: 'ACCEPT EXPECTED OUTPUT' } },
        },
      },
    },
    async (request) => {
      const params = request.params as { adapterId: string; fixtureId: string };
      const workspace = await getAdapter(params.adapterId);
      if (!workspace) throw fail(404, 'Adapter not found.');
      const config = qualityConfigFromDraft(workspace.draft);
      const fixture = config.fixtures.find((item) => item.id === params.fixtureId);
      if (!fixture) throw fail(404, 'Fixture not found.');
      let accepted: QualityFixture;
      try {
        accepted = acceptFixtureExpected(contractForWorkspace(workspace), fixture);
      } catch (error) {
        throw fail(409, error instanceof Error ? error.message : 'Fixture execution failed.');
      }
      const next = {
        ...config,
        fixtures: config.fixtures.map((item) => (item.id === accepted.id ? accepted : item)),
      };
      await saveQualityConfig(params.adapterId, next);
      return { fixture: accepted, savedAt: new Date().toISOString() };
    },
  );
  app.patch(
    '/api/v1/adapters/:adapterId/mappings',
    {
      schema: {
        body: {
          ...objectBody,
          required: ['mappings', 'ignoredSources'],
          properties: {
            mappings: { type: 'array', maxItems: 1000, items: { type: 'object' } },
            ignoredSources: {
              type: 'array',
              maxItems: 500,
              items: {
                type: 'object',
                required: ['name'],
                properties: {
                  name: { type: 'string', minLength: 1, maxLength: 300 },
                  reason: { type: 'string', maxLength: 500 },
                },
              },
            },
          },
        },
      },
    },
    async (request) => {
      const adapterId = (request.params as { adapterId: string }).adapterId;
      const workspace = await getAdapter(adapterId);
      if (!workspace) throw fail(404, 'Adapter not found.');
      const body = request.body as {
        mappings: Array<Record<string, unknown>>;
        ignoredSources: Array<{ name: string; reason?: string }>;
      };
      const source = workspace.sources.find((item) => item.status === 'ready' && item.profile);
      const target = workspace.target as { schema_json?: string } | null;
      if (!source?.profile || !target?.schema_json)
        throw fail(409, 'Mapping requires a profiled source and target schema.');
      const sourceFields = (source.profile as { fields: MatchSourceField[] }).fields;
      const sourceNames = new Set(sourceFields.map((field) => field.name));
      const targetNames = new Set(
        importJsonSchema(JSON.parse(target.schema_json))
          .fields.filter((field) => field.type !== 'object')
          .map((field) => field.path),
      );
      const statuses = new Set([
        'unmapped',
        'suggested',
        'approved',
        'rejected',
        'needs_clarification',
        'invalid',
        'intentionally_ignored',
        'deprecated',
      ]);
      for (const mapping of body.mappings) {
        if (
          !mappingSchema.safeParse(mapping).success ||
          typeof mapping.target !== 'string' ||
          !targetNames.has(mapping.target) ||
          !Array.isArray(mapping.sources) ||
          mapping.sources.some((name) => typeof name !== 'string' || !sourceNames.has(name)) ||
          typeof mapping.status !== 'string' ||
          !statuses.has(mapping.status)
        )
          throw fail(400, `Invalid mapping for ${String(mapping.target ?? 'unknown target')}.`);
      }
      for (const ignored of body.ignoredSources) {
        const field = sourceFields.find((item) => item.name === ignored.name);
        if (!field) throw fail(400, `Unknown ignored source field ${ignored.name}.`);
        if (
          (field.candidateIdentifier ||
            field.neverShareable ||
            field.sensitiveKinds?.some((kind) => kind === 'restricted' || kind === 'financial')) &&
          !ignored.reason?.trim()
        )
          throw fail(400, `A reason is required to ignore ${ignored.name}.`);
      }
      const current = contractForWorkspace(workspace);
      await assertExpectedDraftChecksum(request, current);
      const saved = await saveMappingDraft(adapterId, body, actor(request).id, {
        activeDraftVersionId: workspace.adapter.activeDraftVersionId,
        expectedDraftChecksum: contractChecksum(workspace.draft),
      });
      if (!saved) throw fail(404, 'Adapter not found.');
      return {
        draft: sanitizeContractForBrowser(saved, actor(request).rawDataAccess),
        savedAt: new Date().toISOString(),
      };
    },
  );

  app.get('/api/v1/adapters/:adapterId/versions', async (request) => {
    const adapterId = (request.params as { adapterId: string }).adapterId;
    const workspace = await getAdapter(adapterId);
    if (!workspace) throw fail(404, 'Adapter not found.');
    const versions = await listContractVersions(adapterId);
    const draftRecord = versions.find((item) => item.id === workspace.adapter.activeDraftVersionId);
    const published = versions.find(
      (item) => item.id === workspace.adapter.latestPublishedVersionId,
    );
    const current = contractForWorkspace(workspace);
    const previous = published ? contractSchema.safeParse(published.contract) : null;
    const changes = diffContracts(previous?.success ? (previous.data as Contract) : null, current);
    const recommendation = recommendVersion(published?.semanticVersion ?? null, changes);
    const target = workspace.target as { schema_json?: string } | null;
    const source = workspace.sources.find((item) => item.status === 'ready' && item.profile);
    const profile = source?.profile as { previewRows?: SampledRow[] } | undefined;
    const targetFields = target?.schema_json
      ? importJsonSchema(JSON.parse(target.schema_json)).fields
      : [];
    const qualityConfig = qualityConfigFromDraft(workspace.draft);
    const qualityTests = targetFields.length
      ? runTestBench(current, targetFields, qualityConfig, profile?.previewRows ?? [])
      : [];
    const qualityAnalysis =
      targetFields.length && profile?.previewRows?.length
        ? analysePreview(current, profile.previewRows, targetFields, qualityConfig)
        : null;
    const rawDataAccess = actor(request).rawDataAccess;
    return {
      versions: versions.map((version) => ({
        ...version,
        contract: sanitizeContractForBrowser(version.contract, rawDataAccess),
      })),
      review: {
        draftId: draftRecord?.id,
        draftChecksum: contractChecksum(current),
        changes,
        recommendation,
        approvals: draftRecord ? await listContractApprovals(draftRecord.id) : [],
        clarifications: draftRecord
          ? (await listClarifications(draftRecord.id)).map((clarification) =>
              sanitizeClarificationForBrowser(clarification, rawDataAccess),
            )
          : [],
        quality: {
          tests: sanitizeTestResultsForBrowser(qualityTests, rawDataAccess),
          blocking:
            qualityTests.some((item) => item.blocking && item.status !== 'passed') ||
            Boolean(qualityAnalysis?.blocking),
          reconciliation:
            qualityAnalysis?.reconciliation.map((item) => ({
              id: item.id,
              passed: item.passed,
              severity: item.severity,
            })) ?? [],
          exceptions: qualityConfig.exceptions ?? [],
        },
      },
    };
  });

  app.post('/api/v1/contracts/:contractId/request-approval', async (request) => {
    const contractId = (request.params as { contractId: string }).contractId;
    const record = await getContractVersion(contractId);
    if (!record) throw fail(404, 'Contract draft not found.');
    const workspace = await getAdapter(record.adapterId);
    if (!workspace) throw fail(404, 'Adapter not found.');
    await assertActiveDraft(workspace, contractId);
    const checksum = await assertExpectedDraftChecksum(request, contractForWorkspace(workspace));
    if (!await requestContractApproval(contractId, actor(request).id))
      throw fail(409, 'Only a mutable draft can enter review.');
    return {
      contractId,
      status: 'in_review',
      checksum,
    };
  });

  app.post(
    '/api/v1/contracts/:contractId/approve',
    {
      schema: {
        body: {
          ...objectBody,
          required: ['decision', 'comment'],
          properties: {
            decision: { enum: ['approved', 'rejected'] },
            comment: { type: 'string', maxLength: 2000 },
          },
        },
      },
    },
    async (request) => {
      const contractId = (request.params as { contractId: string }).contractId;
      const body = request.body as { decision: 'approved' | 'rejected'; comment: string };
      const record = await getContractVersion(contractId);
      if (!record || !['draft', 'in_review'].includes(record.status))
        throw fail(404, 'Mutable contract draft not found.');
      const workspace = await getAdapter(record.adapterId);
      if (!workspace) throw fail(404, 'Adapter not found.');
      await assertActiveDraft(workspace, contractId);
      const checksum = await assertExpectedDraftChecksum(request, contractForWorkspace(workspace));
      if (body.decision === 'rejected' && !body.comment.trim())
        throw fail(400, 'A rejection reason is required.');
      const currentActor = actor(request);
      const settings = await getWorkspaceSettings();
      const selfApproval = settings.mode === 'personal' || record.createdBy === currentActor.id;
      if (
        settings.mode === 'team' &&
        settings.policy.approval === 'four_eyes' &&
        selfApproval &&
        body.decision === 'approved'
      )
        throw fail(403, 'Four-eyes policy requires an approver other than the draft author.');
      return await recordContractApproval({
        contractId,
        actorId: currentActor.id,
        actorRole: currentActor.role,
        decision: body.decision,
        comment: body.comment,
        contractChecksum: checksum,
        selfApproval,
      });
    },
  );

  app.post(
    '/api/v1/contracts/:contractId/publish',
    {
      schema: {
        body: {
          ...objectBody,
          required: ['semanticVersion', 'confirmedChange'],
          properties: {
            semanticVersion: { type: 'string', pattern: '^\\d+\\.\\d+\\.\\d+$' },
            confirmedChange: { enum: ['patch', 'minor', 'major'] },
            overrideReason: { type: 'string', maxLength: 2000 },
          },
        },
      },
    },
    async (request) => {
      const contractId = (request.params as { contractId: string }).contractId;
      const body = request.body as {
        semanticVersion: string;
        confirmedChange: 'patch' | 'minor' | 'major';
        overrideReason?: string;
      };
      const record = await getContractVersion(contractId);
      if (!record || !['draft', 'in_review'].includes(record.status))
        throw fail(404, 'Mutable contract draft not found.');
      const workspace = await getAdapter(record.adapterId);
      if (!workspace) throw fail(404, 'Adapter not found.');
      await assertActiveDraft(workspace, contractId);
      const current = contractForWorkspace(workspace);
      await assertExpectedDraftChecksum(request, current);
      const versions = await listContractVersions(record.adapterId);
      const latest = versions.find(
        (item) => item.id === workspace.adapter.latestPublishedVersionId,
      );
      const latestParsed = latest ? contractSchema.safeParse(latest.contract) : null;
      const changes = diffContracts(
        latestParsed?.success ? (latestParsed.data as Contract) : null,
        current,
      );
      const recommendation = recommendVersion(latest?.semanticVersion ?? null, changes);
      if (
        (body.semanticVersion !== recommendation.version ||
          body.confirmedChange !== recommendation.change) &&
        !body.overrideReason?.trim()
      )
        throw fail(
          409,
          'A reason is required to override the recommended semantic version impact.',
        );
      if (versions.some((item) => item.semanticVersion === body.semanticVersion))
        throw fail(409, `Version ${body.semanticVersion} already exists.`);
      const target = workspace.target as { schema_json?: string } | null;
      if (!target?.schema_json) throw fail(409, 'Publication requires a target schema.');
      const targetFields = importJsonSchema(JSON.parse(target.schema_json)).fields;
      const config = qualityConfigFromDraft(workspace.draft);
      const tests = runTestBench(current, targetFields, config);
      const failedTests = tests.filter((item) => item.blocking && item.status !== 'passed');
      if (failedTests.length)
        throw fail(
          409,
          `Publication blocked by tests: ${failedTests.map((item) => item.name).join(', ')}.`,
        );
      const unresolved = (current.target.required_fields ?? []).filter(
        (field) =>
          !current.mappings.some(
            (mapping) => mapping.target === field && mapping.status === 'approved',
          ),
      );
      if (unresolved.length)
        throw fail(
          409,
          `Publication has ${unresolved.length} unresolved required mapping${unresolved.length === 1 ? '' : 's'}.`,
        );
      const openClarifications = (await listClarifications(contractId)).filter(
        (item) => item.status === 'open',
      );
      if (openClarifications.length)
        throw fail(
          409,
          `Publication has ${openClarifications.length} unresolved clarification${openClarifications.length === 1 ? '' : 's'}.`,
        );
      const draftChecksum = contractChecksum(current);
      const approvals = await effectiveApprovals(await listContractApprovals(contractId), draftChecksum);
      const settings = await getWorkspaceSettings();
      if (!await approvalSatisfied(settings.mode, settings.policy.approval, record.createdBy, approvals))
        throw fail(409, `Approval policy ${settings.policy.approval} is not satisfied.`);
      const publishedContract: Contract = {
        ...current,
        metadata: { ...current.metadata, version: body.semanticVersion, status: 'published' },
        approvals: {
          policy: settings.policy.approval,
          records: approvals
            .filter((item) => item.decision === 'approved')
            .map((item) => ({
              actor: item.actorId,
              role: item.actorRole,
              decision: item.decision,
              timestamp: item.createdAt,
            })),
        },
        compatibility: {
          ...current.compatibility,
          recommended_change: recommendation.change,
          confirmed_change: body.confirmedChange,
          runtime_major: 1,
        },
      };
      const result = await publishContractVersion({
        contractId,
        semanticVersion: body.semanticVersion,
        contract: publishedContract as unknown as Record<string, unknown>,
        actorId: actor(request).id,
        expectedDraftChecksum: contractChecksum(workspace.draft),
      });
      if (!result) throw fail(409, 'Contract publication raced with another change.');
      const rawDataAccess = actor(request).rawDataAccess;
      return {
        published: {
          ...result.published,
          contract: sanitizeContractForBrowser(result.published.contract, rawDataAccess),
        },
        draft: {
          ...result.draft,
          contract: sanitizeContractForBrowser(result.draft.contract, rawDataAccess),
        },
        recommendation,
        tests: sanitizeTestResultsForBrowser(tests, rawDataAccess),
        selfApproved: approvals.some((item) => item.selfApproval),
      };
    },
  );

  app.post(
    '/api/v1/contracts/:contractId/clarifications',
    {
      schema: {
        body: {
          ...objectBody,
          required: ['question', 'reason', 'responseSchema', 'context', 'sensitivity'],
          properties: {
            mappingRuleId: { type: 'string', maxLength: 200 },
            question: { type: 'string', minLength: 1, maxLength: 2000 },
            reason: { type: 'string', minLength: 1, maxLength: 2000 },
            responseSchema: { type: 'object' },
            context: { type: 'object' },
            sensitivity: { enum: ['public', 'internal', 'restricted'] },
          },
        },
      },
    },
    async (request, reply) => {
      const contractId = (request.params as { contractId: string }).contractId;
      const record = await getContractVersion(contractId);
      if (!record || !['draft', 'in_review'].includes(record.status))
        throw fail(404, 'Mutable contract draft not found.');
      const body = request.body as {
        mappingRuleId?: string;
        question: string;
        reason: string;
        responseSchema: { type?: string; enum?: unknown[] };
        context: Record<string, unknown>;
        sensitivity: 'public' | 'internal' | 'restricted';
      };
      if (!['string', 'number', 'boolean'].includes(body.responseSchema.type ?? ''))
        throw fail(400, 'Clarification response type must be string, number, or boolean.');
      const clarification = await createClarification({
        contractId,
        ...(body.mappingRuleId ? { mappingRuleId: body.mappingRuleId } : {}),
        question: body.question,
        reason: body.reason,
        responseSchema: body.responseSchema,
        context: body.context,
        sensitivity: body.sensitivity,
        actorId: actor(request).id,
      });
      return reply.status(201).send(
        sanitizeClarificationForBrowser(clarification, actor(request).rawDataAccess),
      );
    },
  );

  app.get('/api/v1/contracts/:contractId/clarifications', async (request) =>
    (await listClarifications((request.params as { contractId: string }).contractId)).map(
      (clarification) =>
        sanitizeClarificationForBrowser(clarification, actor(request).rawDataAccess),
    ),
  );

  app.get('/api/v1/contracts/:contractId/clarifications/export', async (request, reply) => {
    const contractId = (request.params as { contractId: string }).contractId;
    const format = ((request.query as { format?: string }).format ?? 'html') as
      'html' | 'markdown' | 'json';
    if (!['html', 'markdown', 'json'].includes(format)) throw fail(400, 'Unknown packet format.');
    const record = await getContractVersion(contractId);
    if (!record) throw fail(404, 'Contract not found.');
    const items = await clarificationItemsForPacket(
      (await listClarifications(contractId)).map((clarification) =>
        sanitizeClarificationForBrowser(clarification, actor(request).rawDataAccess),
      ),
    );
    await appendAudit(
      'clarification.exported',
      'contract_version',
      contractId,
      { format, itemCount: items.length },
      actor(request).id,
    );
    const media =
      format === 'html'
        ? 'text/html'
        : format === 'markdown'
          ? 'text/markdown'
          : 'application/json';
    return reply
      .type(`${media}; charset=utf-8`)
      .send(
        exportClarificationPacket(
          String(
            (record.contract.metadata as { name?: string } | undefined)?.name ??
              'Morphism clarifications',
          ),
          items,
          format,
        ),
      );
  });

  app.post(
    '/api/v1/contracts/:contractId/clarifications/import',
    { schema: { body: { type: 'object', required: ['answers'] } } },
    async (request) => {
      const contractId = (request.params as { contractId: string }).contractId;
      const records = await listClarifications(contractId);
      const draft = await getContractVersion(contractId);
      if (!draft) throw fail(404, 'Contract draft not found.');
      const expectedDecisionStateChecksum = contractChecksum({
        draft: draft.contract,
        clarifications: records.map((item) => ({
          id: item.id,
          status: item.status,
          answeredAt: item.answeredAt,
          answer: item.answer,
        })),
      });
      const answers = validateClarificationAnswers(
        await clarificationItemsForPacket(records),
        request.body,
      );
      const saved = await saveClarificationAnswers(contractId, answers, actor(request).id, {
        expectedDecisionStateChecksum,
      });
      return {
        clarifications: saved.map((clarification) =>
          sanitizeClarificationForBrowser(clarification, actor(request).rawDataAccess),
        ),
        suggestions: answers.map((answer) => ({
          clarificationId: answer.id,
          answer: answer.answer,
          status: 'suggested',
          automaticallyApplied: false,
        })),
      };
    },
  );

  app.post(
    '/api/v1/contracts/:contractId/drift',
    {
      schema: {
        body: {
          ...objectBody,
          required: ['sourceArtifactId'],
          properties: { sourceArtifactId: { type: 'string', minLength: 1 } },
        },
      },
    },
    async (request) => {
      const contractId = (request.params as { contractId: string }).contractId;
      const published = await getContractVersion(contractId);
      if (!published || !['published', 'superseded'].includes(published.status))
        throw fail(404, 'Published contract not found.');
      if (!published.sourceArtifactId)
        throw fail(409, 'Published contract has no source profile baseline.');
      const previous = await getSourceArtifact(published.sourceArtifactId);
      const sourceId = (request.body as { sourceArtifactId: string }).sourceArtifactId;
      const current = await getSourceArtifact(sourceId);
      if (!previous?.profile || !current?.profile || current.status !== 'ready')
        throw fail(409, 'Drift requires ready baseline and comparison profiles.');
      const parsed = contractSchema.parse(published.contract);
      const report = detectDrift(
        previous.profile as DriftProfile,
        current.profile as DriftProfile,
        [...new Set(parsed.mappings.flatMap((mapping) => mapping.sources))],
      );
      const draft = await createDriftDraft({
        publishedContractId: contractId,
        sourceArtifactId: sourceId,
        report,
        actorId: actor(request).id,
      });
      if (!draft) throw fail(409, 'Published contract changed before drift analysis completed.');
      return { report, draft, publishedUnchanged: contractChecksum(parsed) === published.checksum };
    },
  );

  app.post(
    '/api/v1/contracts/:contractId/execute',
    {
      schema: {
        consumes: ['multipart/form-data'],
        querystring: {
          type: 'object',
          properties: {
            format: { enum: ['json', 'ndjson', 'csv'] },
            lineage: { type: 'boolean' },
            selectedSheet: { type: 'string', maxLength: 200 },
          },
        },
      },
    },
    async (request, reply) => {
      const contractId = (request.params as { contractId: string }).contractId;
      if (!await getContractVersion(contractId)) throw fail(404, 'Contract version not found.');
      const idempotencyKey = request.headers['idempotency-key'];
      if (Array.isArray(idempotencyKey) || (idempotencyKey && idempotencyKey.length > 200)) {
        throw fail(400, 'Idempotency-Key must be at most 200 characters.');
      }
      if (idempotencyKey) {
        const existing = await getExecutionByIdempotencyKey(idempotencyKey);
        if (existing) return reply.status(202).send(presentExecutionForBrowser(existing));
      }
      if (!request.isMultipart()) throw fail(400, 'Expected a multipart execution input.');
      const part = await request.file();
      if (!part) throw fail(400, 'Choose an input file.');
      const bytes = await part.toBuffer();
      const filename = safeFileName(part.filename);
      const query = request.query as {
        format?: 'json' | 'ndjson' | 'csv';
        lineage?: boolean;
        selectedSheet?: string;
      };
      const tempPath = resolve(morphismHome(), 'temp', `execution_${randomUUID()}`);
      writeFileSync(tempPath, bytes, { flag: 'wx', mode: 0o600 });
      const execution = await createExecution({
        contractVersionId: contractId,
        inputPath: tempPath,
        inputFilename: filename,
        mimeType: part.mimetype,
        ...(query.selectedSheet ? { selectedSheet: query.selectedSheet } : {}),
        outputFormat: query.format ?? 'json',
        includeLineage: query.lineage ?? true,
        ...(idempotencyKey ? { idempotencyKey } : {}),
        actorId: actor(request).id,
      });
      if (!execution) {
        unlinkSync(tempPath);
        throw fail(404, 'Contract version not found.');
      }
      return reply.status(202).send(presentExecutionForBrowser(execution));
    },
  );

  app.get('/api/v1/executions', async (request) =>
    (await listExecutions(Number((request.query as { limit?: string }).limit ?? 100))).map(
      presentExecutionForBrowser,
    ),
  );
  app.get('/api/v1/executions/:executionId', async (request) => {
    const result = await getExecution((request.params as { executionId: string }).executionId);
    if (!result) throw fail(404, 'Execution not found.');
    return presentExecutionForBrowser(result);
  });
  app.post('/api/v1/executions/:executionId/cancel', async (request) => {
    const executionId = (request.params as { executionId: string }).executionId;
    if (!cancelExecution(executionId, actor(request).id))
      throw fail(409, 'Only queued or running executions can be cancelled.');
    return { executionId, cancellationRequested: true };
  });
  app.post(
    '/api/v1/executions/:executionId/rerun-failed',
    {
      schema: {
        body: {
          ...objectBody,
          required: ['contractVersionId'],
          properties: {
            contractVersionId: { type: 'string', minLength: 1 },
            format: { enum: ['json', 'ndjson', 'csv'] },
            lineage: { type: 'boolean' },
          },
        },
      },
    },
    async (request, reply) => {
      const source = await getExecution((request.params as { executionId: string }).executionId);
      if (!source?.rejectedPath || !existsSync(source.rejectedPath))
        throw fail(409, 'This execution has no retained failed rows.');
      const body = request.body as {
        contractVersionId: string;
        format?: 'json' | 'ndjson' | 'csv';
        lineage?: boolean;
      };
      const inputPath = resolve(morphismHome(), 'temp', `rerun_${randomUUID()}.json`);
      copyFileSync(source.rejectedPath, inputPath);
      const execution = await createExecution({
        contractVersionId: body.contractVersionId,
        inputPath,
        inputFilename: `${source.id}.rejected.json`,
        mimeType: 'application/json',
        outputFormat: body.format ?? source.outputFormat,
        includeLineage: body.lineage ?? true,
        actorId: actor(request).id,
      });
      if (!execution) {
        unlinkSync(inputPath);
        throw fail(404, 'Rerun contract version not found.');
      }
      await appendAudit(
        'execution.failed_rows_rerun',
        'execution',
        execution.id,
        { sourceExecutionId: source.id, contractVersionId: body.contractVersionId },
        actor(request).id,
      );
      return reply.status(202).send(presentExecutionForBrowser(execution));
    },
  );
  app.get('/api/v1/executions/:executionId/artifacts/:kind', async (request, reply) => {
    const params = request.params as { executionId: string; kind: string };
    const execution = await getExecution(params.executionId);
    if (!execution) throw fail(404, 'Execution not found.');
    const artifacts: Record<string, { path: string | null; type: string; name: string }> = {
      output: {
        path: execution.outputPath,
        type:
          execution.outputFormat === 'csv'
            ? 'text/csv'
            : execution.outputFormat === 'ndjson'
              ? 'application/x-ndjson'
              : 'application/json',
        name: `output.${execution.outputFormat}`,
      },
      report: { path: execution.reportJsonPath, type: 'application/json', name: 'report.json' },
      html: { path: execution.reportHtmlPath, type: 'text/html', name: 'report.html' },
      lineage: {
        path: execution.lineagePath,
        type: 'application/x-ndjson',
        name: 'lineage.ndjson',
      },
      rejected: {
        path: execution.rejectedPath,
        type: 'application/json',
        name: 'rejected.input.json',
      },
    };
    const artifact = artifacts[params.kind];
    if (!artifact?.path || !existsSync(artifact.path)) throw fail(404, 'Artifact not found.');
    return reply
      .type(artifact.type)
      .header('content-disposition', `attachment; filename="${artifact.name}"`)
      .send(createReadStream(artifact.path));
  });
  app.delete('/api/v1/executions/:executionId', async (request, reply) => {
    const executionId = (request.params as { executionId: string }).executionId;
    const paths = await executionArtifactPaths(executionId);
    if (!paths) throw fail(404, 'Execution not found.');
    paths.forEach((path) => {
      try {
        unlinkSync(path);
      } catch {
        /* already removed */
      }
    });
    if (!await deleteExecution(executionId, actor(request).id)) throw fail(404, 'Execution not found.');
    return reply.status(204).send();
  });

  app.post('/api/v1/contracts/:contractId/export', async (request, reply) => {
    const contractId = (request.params as { contractId: string }).contractId;
    const record = await getContractVersion(contractId);
    if (!record || record.status !== 'published')
      throw fail(409, 'Only a published contract can export a production adapter.');
    const parsed = contractSchema.safeParse(record.contract);
    if (!parsed.success)
      throw fail(409, 'Published contract is not portable under the current runtime.');
    const files = await compileAdapterBundle(parsed.data as Contract);
    const exportId = `bundle_${randomUUID().replaceAll('-', '')}`;
    const directory = resolve(morphismHome(), 'exports', exportId);
    mkdirSync(directory, { recursive: true, mode: 0o700 });
    writeAdapterBundle(directory, files);
    await appendAudit(
      'contract.exported',
      'contract_version',
      contractId,
      { exportId, fileCount: files.length, contractChecksum: record.checksum },
      actor(request).id,
    );
    return reply.status(201).send({
      exportId,
      contractId,
      checksum: record.checksum,
      files: files.map((file) => file.path),
    });
  });

  app.get('/api/v1/projects/:projectId/export', async (request, reply) => {
    const projectId = (request.params as { projectId: string }).projectId;
    const query = request.query as { includeProfileValues?: string | boolean };
    const includeProfileValues =
      query.includeProfileValues === true || query.includeProfileValues === 'true';
    if (includeProfileValues && !actor(request).rawDataAccess)
      throw fail(403, 'Raw-data access is required for value-bearing project exports.');
    const bundle = await exportProjectBundle(projectId, { includeProfileValues });
    if (!bundle) throw fail(404, 'Project not found.');
    return reply
      .type('application/json')
      .header('content-disposition', `attachment; filename="${projectId}.morphism.json"`)
      .send(bundle);
  });

  app.post(
    '/api/v1/projects/import',
    {
      bodyLimit: 20 * 1024 * 1024,
      schema: { body: { type: 'object', additionalProperties: true } },
    },
    async (request, reply) => {
      try {
        return reply.status(201).send(await importProjectBundle(request.body, actor(request).id));
      } catch (error) {
        throw fail(400, error instanceof Error ? error.message : 'Project bundle import failed.');
      }
    },
  );

  app.get('/api/v1/support-bundle', async (request, reply) =>
    reply
      .type('application/json')
      .header('content-disposition', 'attachment; filename="morphism-support-bundle.json"')
      .send(await createSupportBundle(actor(request).id)),
  );

  app.get('/api/v1/audit', async (request, reply) => {
    const query = request.query as {
      action?: string;
      subjectId?: string;
      before?: string;
      limit?: string;
      format?: 'json' | 'csv';
    };
    const result = await listAuditEvents({
      ...(query.action ? { action: query.action } : {}),
      ...(query.subjectId ? { subjectId: query.subjectId } : {}),
      ...(query.before ? { before: query.before } : {}),
      limit: Math.min(500, Math.max(1, Number(query.limit ?? 100))),
    });
    if (query.format !== 'csv') return result;
    const rows = [
      ['id', 'created_at', 'actor_id', 'action', 'subject_type', 'subject_id', 'metadata_json'],
      ...result.events.map((event) => [
        event.id,
        event.createdAt,
        event.actorId,
        event.action,
        event.subjectType,
        event.subjectId,
        JSON.stringify(event.metadata),
      ]),
    ];
    return reply
      .type('text/csv; charset=utf-8')
      .send(rows.map((row) => row.map(csvCell).join(',')).join('\r\n'));
  });
}
