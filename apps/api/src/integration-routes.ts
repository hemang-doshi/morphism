import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, createWriteStream, mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import JSZip from 'jszip';

import { compileAdapterBundle } from '@morphism/compiler';
import { contractSchema, type Contract, type TransformNode, type ValidationRule } from '@morphism/contract';
import {
  appendAudit,
  appendIntegrationAIProvenance,
  createAICall,
  createClarification,
  createIntegrationRule,
  createIntegrationVerificationRun,
  deleteDraftIntegration,
  deleteIntegrationCreationDraft,
  deleteIntegrationRule,
  finishAICall,
  getAdapter,
  getContractVersion,
  getIntegrationRule,
  getIntegrationRecord,
  listClarifications,
  listIntegrationRules,
  listIntegrationVerificationRuns,
  morphismHome,
  saveIntegrationCreationDraft,
  updateIntegration,
  updateIntegrationRule,
  type AIProviderConfigRecord,
  type CreationDraftStep,
  type IntegrationRuleRecord,
  type WorkspaceActor,
} from '@morphism/database';
import {
  decisionResolutionConflictSchema,
  decisionResolutionResultSchema,
  decisionResolutionSchema,
  draftRuleSchema,
  externalCallPreviewSchema,
  exportManifestSchema,
  integrationEndpointSummarySchema,
  integrationRuleSchema,
  verificationRunSchema,
} from '@morphism/domain';
import { contractChecksum } from '@morphism/governance';
import {
  providerEndpoint,
  type IntegrationIntentInterpretation,
  type IntegrationRuleInterpretation,
  type InterpretationProvenance,
  type ProviderConfig,
} from '@morphism/provider-sdk';
import { importJsonSchema } from '@morphism/schema';
import { detectSensitiveValue } from '@morphism/security';

import { IntegrationConfirmationStore } from './integration-confirmations.js';
import { sanitizeContractForBrowser } from './privacy.js';
import { contractForWorkspace } from './workspace-contract.js';
import {
  createIntegration,
  integrationActivity,
  integrationCapabilities,
  integrationDecisionState,
  integrationDetail,
  integrationReadiness,
  listIntegrationSummaries,
  onboardingStatus,
  publicCreationDraft,
  resolveIntegrationDecision,
} from './integration-service.js';

const fail = (statusCode: number, message: string) =>
  Object.assign(new Error(message), { statusCode });

function objectBody(value: unknown, message: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw fail(400, message);
  return value as Record<string, unknown>;
}

type ProviderContext = {
  record: AIProviderConfigRecord;
  config: ProviderConfig;
  secret: string;
  revision: string;
  credentialStorage: 'session' | 'environment' | 'encrypted';
};

type IntentResult = {
  interpretation: IntegrationIntentInterpretation;
  usage: { inputTokens: number; outputTokens: number };
  provenance: InterpretationProvenance;
};

type RuleResult = {
  interpretation: IntegrationRuleInterpretation;
  usage: { inputTokens: number; outputTokens: number };
  provenance: InterpretationProvenance;
};

export type IntegrationRouteDependencies = {
  actor: (request: FastifyRequest) => WorkspaceActor;
  providerRevision: (record: AIProviderConfigRecord) => string | undefined;
  verifiedProvider: () => ProviderContext | undefined;
  interpretIntent: (input: {
    config: ProviderConfig;
    secret: string;
    goal: string;
  }) => Promise<IntentResult>;
  interpretRule: (input: {
    config: ProviderConfig;
    secret: string;
    text: string;
  }) => Promise<RuleResult>;
  runLocalVerification: (integrationId: string) => Array<{
    id: string;
    name: string;
    status: 'passed' | 'failed' | 'needs_expected';
    blocking: boolean;
    detail: string;
  }>;
};

function boundedText(
  body: Record<string, unknown>,
  key: string,
  label: string,
  minimum: number,
  maximum: number,
): string {
  const value = body[key];
  if (typeof value !== 'string' || value.trim().length < minimum)
    throw fail(400, `${label} is required.`);
  if (value.trim().length > maximum) throw fail(400, `${label} is too long.`);
  return value.trim();
}

function assertSecretFreeForProvider(value: string, label: string): void {
  if (detectSensitiveValue(value, label).some((item) => item.blocksExternalTransmission))
    throw fail(
      400,
      `${label} appears to contain a secret. Remove credentials before sending it to a provider.`,
    );
}

function intentDecisionIdentity(kind: 'assumption' | 'clarification', text: string): string {
  return `intent_${kind}_${createHash('sha256').update(text).digest('hex').slice(0, 24)}`;
}

function persistIntentDecisions(
  integrationId: string,
  interpretation: IntegrationIntentInterpretation,
  actorId: string,
): void {
  const integration = getIntegrationRecord(integrationId);
  if (!integration) throw fail(404, 'Integration not found.');
  const existing = new Set(
    listClarifications(integration.activeDraftVersionId).flatMap((item) =>
      item.mappingRuleId ? [item.mappingRuleId] : [],
    ),
  );
  for (const assumption of interpretation.assumptions) {
    const identity = intentDecisionIdentity('assumption', assumption);
    if (existing.has(identity)) continue;
    createClarification({
      contractId: integration.activeDraftVersionId,
      mappingRuleId: identity,
      question: `Confirm this assumption: ${assumption}`,
      reason: 'This provider-derived assumption can change how the Integration is built.',
      context: { origin: 'intent_interpretation' },
      responseSchema: { type: 'boolean' },
      sensitivity: 'internal',
      actorId,
    });
    existing.add(identity);
  }
  for (const clarification of interpretation.clarifications) {
    const identity = intentDecisionIdentity('clarification', clarification);
    if (existing.has(identity)) continue;
    createClarification({
      contractId: integration.activeDraftVersionId,
      mappingRuleId: identity,
      question: clarification,
      reason: 'Morphism needs this context before the Integration can be approved.',
      context: { origin: 'intent_interpretation' },
      responseSchema: { type: 'string' },
      sensitivity: 'internal',
      actorId,
    });
    existing.add(identity);
  }
}

function providerRequestEndpoint(config: ProviderConfig): string {
  const endpoint = new URL(providerEndpoint(config));
  endpoint.username = '';
  endpoint.password = '';
  endpoint.search = '';
  endpoint.hash = '';
  const base = endpoint.toString().replace(/\/$/, '');
  if (config.provider === 'openai') return `${base}/responses`;
  if (config.provider === 'anthropic') return `${base}/v1/messages`;
  if (config.provider === 'gemini')
    return `${base}/v1beta/models/${encodeURIComponent(config.model.replace(/^models\//, ''))}:generateContent`;
  return `${base}/chat/completions`;
}

function publicRule(rule: IntegrationRuleRecord) {
  return integrationRuleSchema.parse({
    id: rule.id,
    integrationId: rule.integrationId,
    text: rule.naturalLanguage,
    structured: rule.structured,
    status: rule.status,
    origin: rule.origin,
    sourceDecisionId: rule.sourceDecisionId,
    revision: rule.revision,
    createdAt: rule.createdAt,
    updatedAt: rule.updatedAt,
  });
}

function publicVerification(run: ReturnType<typeof listIntegrationVerificationRuns>[number]) {
  return verificationRunSchema.parse({
    id: run.id,
    integrationId: run.integrationId,
    contractChecksum: run.contractChecksum,
    kind: run.kind,
    environment: run.environment,
    status: run.status,
    summary: run.summary,
    createdAt: run.createdAt,
    completedAt: run.completedAt,
  });
}

function transformSources(node: TransformNode): string[] {
  const result = new Set<string>();
  const visit = (value: unknown) => {
    if (!value || typeof value !== 'object') return;
    if (Array.isArray(value)) {
      for (const item of value) visit(item);
      return;
    }
    const record = value as Record<string, unknown>;
    if (record.op === 'field' && typeof record.name === 'string') result.add(record.name);
    for (const child of Object.values(record)) visit(child);
  };
  visit(node);
  return [...result];
}

function validationFieldReferences(rule: ValidationRule): string[] {
  const record = rule as unknown as Record<string, unknown>;
  return ['left', 'right', 'before', 'after'].flatMap((key) =>
    typeof record[key] === 'string' ? [String(record[key])] : [],
  );
}

function ruleStructure(
  integrationId: string,
  interpretation: IntegrationRuleInterpretation,
) {
  const workspace = getAdapter(integrationId);
  if (!workspace) throw fail(404, 'Integration not found.');
  const source = workspace.sources.find((item) => item.status === 'ready' && item.profile);
  const sourceNames = new Set(
    ((source?.profile as { fields?: Array<{ name?: unknown }> } | null)?.fields ?? [])
      .flatMap((field) => (typeof field.name === 'string' ? [field.name] : [])),
  );
  const target = workspace.target as { schema_json?: string } | null;
  const targetNames = new Set(
    target?.schema_json
      ? importJsonSchema(JSON.parse(target.schema_json)).fields
          .filter((field) => field.type !== 'object')
          .map((field) => field.path)
      : [],
  );
  const structured = interpretation.structured;
  if (!targetNames.has(structured.target))
    throw fail(409, `Rule references unknown destination field ${structured.target}.`);
  if (structured.kind === 'validation') {
    const unknown = validationFieldReferences(structured.rule).find(
      (field) => !targetNames.has(field),
    );
    if (unknown) throw fail(409, `Rule references unknown destination field ${unknown}.`);
    return {
      kind: 'validation' as const,
      target: structured.target,
      validation: structured.rule as unknown as Record<string, unknown>,
      severity: structured.severity,
    };
  }
  const sources = transformSources(structured.transform);
  const unknown = sources.find((field) => !sourceNames.has(field));
  if (unknown) throw fail(409, `Rule references unknown source field ${unknown}.`);
  return {
    kind: 'transform' as const,
    target: structured.target,
    sources,
    transform: structured.transform as unknown as Record<string, unknown>,
    reversible: 'partial' as const,
  };
}

function fileChecksum(contents: Uint8Array): string {
  return `sha256:${createHash('sha256').update(contents).digest('hex')}`;
}

function packagePath(path: string): string {
  if (
    !path ||
    path.startsWith('/') ||
    path.includes('\\') ||
    path.includes('//') ||
    /^[A-Za-z]:/.test(path) ||
    path.split('/').some((part) => !part || part === '.' || part === '..')
  )
    throw fail(500, 'Generated package contains an unsafe path.');
  return path;
}

export async function registerIntegrationRoutes(
  app: FastifyInstance,
  dependencies: IntegrationRouteDependencies,
) {
  const confirmations = new IntegrationConfirmationStore();
  const actorId = (request: FastifyRequest) => dependencies.actor(request).id;
  const provider = () => {
    const value = dependencies.verifiedProvider();
    if (!value)
      throw fail(409, 'A currently usable and verified provider is required for this request.');
    return value;
  };
  const confirmationBinding = (
    request: FastifyRequest,
    integrationId: string,
    value: ProviderContext,
    operation: 'intent' | 'rule',
    requestFingerprint: string,
  ) => ({
    actorId: actorId(request),
    integrationId,
    providerConfigId: value.record.id,
    providerRevision: value.revision,
    operation,
    requestFingerprint,
  });
  const persistLocalVerification = (integrationId: string, request: FastifyRequest) => {
    const checks = dependencies.runLocalVerification(integrationId);
    const failed = checks.filter((check) => check.status === 'failed');
    const warnings = checks.filter((check) => check.status === 'needs_expected');
    const run = createIntegrationVerificationRun({
      integrationId,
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
      actorId: actorId(request),
    });
    if (!run) throw fail(404, 'Integration not found.');
    return publicVerification(run);
  };
  const persistLocalVerificationIfReady = (
    integrationId: string,
    request: FastifyRequest,
  ) => {
    const workspace = getAdapter(integrationId);
    const sourceReady = workspace?.sources.some(
      (source) => source.status === 'ready' && Boolean(source.profile),
    );
    const targetReady = Boolean(
      (workspace?.target as { schema_json?: string } | null)?.schema_json,
    );
    if (!sourceReady || !targetReady) return undefined;
    return persistLocalVerification(integrationId, request);
  };
  const compiledPackage = async (
    integrationId: string,
    options: { includeValues: boolean; rawDataAccess: boolean },
  ) => {
    const integration = getIntegrationRecord(integrationId);
    if (!integration) throw fail(404, 'Integration not found.');
    if (options.includeValues && !options.rawDataAccess)
      throw fail(403, 'Raw-data access is required for a value-bearing package.');
    if (!integration.latestPublishedVersionId)
      throw fail(409, 'Approve an immutable version before exporting this Integration.');
    const version = getContractVersion(integration.latestPublishedVersionId);
    if (!version || version.status !== 'published' || !version.semanticVersion)
      throw fail(409, 'The approved Integration version is unavailable.');
    const parsed = contractSchema.safeParse(version.contract);
    if (!parsed.success) throw fail(409, 'The approved Integration contract is invalid.');
    const exportContract = contractSchema.parse(
      sanitizeContractForBrowser(parsed.data, options.includeValues),
    ) as Contract;
    const files = (await compileAdapterBundle(exportContract)).map((file) => ({
      ...file,
      path: packagePath(file.path),
    }));
    return {
      integration,
      version,
      files,
      contractChecksum: contractChecksum(exportContract),
      valueBearing: options.includeValues,
    };
  };
  const exportOptions = (request: FastifyRequest) => {
    const includeValues = (request.query as { includeValues?: unknown }).includeValues;
    if (includeValues !== undefined && includeValues !== 'true' && includeValues !== 'false')
      throw fail(400, 'Value-bearing export option is invalid.');
    return {
      includeValues: includeValues === 'true',
      rawDataAccess: dependencies.actor(request).rawDataAccess,
    };
  };
  app.get('/api/v1/onboarding/status', async () =>
    onboardingStatus(dependencies.providerRevision),
  );

  app.get('/api/v1/integrations', async (request) => {
    const collection = (request.query as { collection?: unknown }).collection;
    if (collection !== undefined && (typeof collection !== 'string' || collection.length > 120))
      throw fail(400, 'Collection filter is invalid.');
    return listIntegrationSummaries(typeof collection === 'string' ? collection : undefined);
  });
  app.post('/api/v1/integrations', async (request, reply) => {
    if (!onboardingStatus(dependencies.providerRevision).providerConfigured)
      throw fail(409, 'Verify a provider before creating an Integration.');
    const body = objectBody(request.body, 'Integration details are required.');
    if (typeof body.name !== 'string' || !body.name.trim())
      throw fail(400, 'Integration name is required.');
    if (body.purpose !== undefined && typeof body.purpose !== 'string')
      throw fail(400, 'Integration purpose must be text.');
    if (body.goal !== undefined && typeof body.goal !== 'string')
      throw fail(400, 'Integration goal must be text.');
    const created = createIntegration({
      name: body.name.trim().slice(0, 100),
      ...(typeof body.purpose === 'string' ? { purpose: body.purpose.slice(0, 1000) } : {}),
      ...(typeof body.goal === 'string' ? { goal: body.goal.slice(0, 5000) } : {}),
      actorId: actorId(request),
    });
    return reply.status(201).send(integrationDetail(created.id));
  });

  app.get('/api/v1/integrations/:integrationId', async (request) => {
    const result = integrationDetail((request.params as { integrationId: string }).integrationId);
    if (!result) throw fail(404, 'Integration not found.');
    return result;
  });
  app.patch('/api/v1/integrations/:integrationId', async (request) => {
    const integrationId = (request.params as { integrationId: string }).integrationId;
    const body = objectBody(request.body, 'Integration changes are required.');
    if (body.name !== undefined && (typeof body.name !== 'string' || !body.name.trim()))
      throw fail(400, 'Integration name cannot be empty.');
    if (body.purpose !== undefined && typeof body.purpose !== 'string')
      throw fail(400, 'Integration purpose must be text.');
    if (body.action !== undefined && !['archive', 'restore'].includes(String(body.action)))
      throw fail(400, 'Integration action must be archive or restore.');
    if ('setupCompleted' in body)
      throw fail(400, 'Setup completion is derived from acquired contracts.');
    if (!['name', 'purpose', 'action'].some((key) => key in body))
      throw fail(400, 'Integration changes are required.');
    const updated = updateIntegration(
      integrationId,
      {
        ...(typeof body.name === 'string' ? { name: body.name.trim().slice(0, 100) } : {}),
        ...(typeof body.purpose === 'string' ? { purpose: body.purpose.slice(0, 1000) } : {}),
        ...(body.action ? { action: body.action as 'archive' | 'restore' } : {}),
      },
      actorId(request),
    );
    if (!updated) throw fail(404, 'Integration not found.');
    return integrationDetail(integrationId);
  });
  app.delete('/api/v1/integrations/:integrationId', async (request, reply) => {
    if ((request.body as { confirmation?: unknown } | undefined)?.confirmation !== 'DELETE')
      throw fail(400, 'Type DELETE to confirm permanent deletion.');
    const result = deleteDraftIntegration(
      (request.params as { integrationId: string }).integrationId,
      actorId(request),
    );
    if (!result.deleted && result.reason === 'not_found')
      throw fail(404, 'Integration not found.');
    if (!result.deleted)
      throw fail(
        409,
        'This Integration cannot be permanently deleted. Archive it instead.',
      );
    return reply.status(204).send();
  });

  app.get('/api/v1/integrations/:integrationId/creation-draft', async (request) => {
    const result = publicCreationDraft(
      (request.params as { integrationId: string }).integrationId,
    );
    if (!result) throw fail(404, 'Integration creation draft not found.');
    return result;
  });
  app.patch('/api/v1/integrations/:integrationId/creation-draft', async (request) => {
    const integrationId = (request.params as { integrationId: string }).integrationId;
    const body = objectBody(request.body, 'Creation draft changes are required.');
    const workspace = getAdapter(integrationId);
    if (!workspace) throw fail(404, 'Integration not found.');
    const steps = ['intent', 'confirm', 'source', 'destination', 'context', 'build'] as const;
    if (body.currentStep !== undefined && !steps.includes(body.currentStep as CreationDraftStep))
      throw fail(400, 'Creation draft step is invalid.');
    const parseEndpoint = (value: unknown, label: string) => {
      if (value === undefined || value === null) return value;
      const parsed = integrationEndpointSummarySchema.safeParse(value);
      if (!parsed.success) throw fail(400, `${label} descriptor is invalid.`);
      return parsed.data;
    };
    const source = parseEndpoint(body.sourceDescriptor, 'Source');
    const destination = parseEndpoint(body.destinationDescriptor, 'Destination');
    let contextRules: Array<{ id: string; text: string }> | undefined;
    if (body.contextRules !== undefined) {
      if (!Array.isArray(body.contextRules)) throw fail(400, 'Context rules must be a list.');
      const parsed = draftRuleSchema.array().safeParse(body.contextRules);
      if (!parsed.success) throw fail(400, 'Context rules are invalid.');
      contextRules = parsed.data;
    }
    if (
      typeof body.sourceArtifactId === 'string' &&
      !workspace.sources.some((sourceArtifact) => sourceArtifact.id === body.sourceArtifactId)
    )
      throw fail(409, 'The selected source contract does not belong to this Integration.');
    if (typeof body.targetSchemaId === 'string') {
      const activeTargetId =
        workspace.target &&
        typeof workspace.target === 'object' &&
        'id' in workspace.target &&
        typeof workspace.target.id === 'string'
          ? workspace.target.id
          : undefined;
      if (activeTargetId !== body.targetSchemaId)
        throw fail(409, 'The selected destination contract is not active for this Integration.');
    }
    const result = saveIntegrationCreationDraft(
      integrationId,
      {
        ...(typeof body.goal === 'string' ? { goal: body.goal.slice(0, 5000) } : {}),
        ...(source !== undefined
          ? { sourceDescriptor: source as Record<string, unknown> | null }
          : {}),
        ...(destination !== undefined
          ? { destinationDescriptor: destination as Record<string, unknown> | null }
          : {}),
        ...(typeof body.sourceArtifactId === 'string' || body.sourceArtifactId === null
          ? { sourceArtifactId: body.sourceArtifactId }
          : {}),
        ...(typeof body.targetSchemaId === 'string' || body.targetSchemaId === null
          ? { targetSchemaId: body.targetSchemaId }
          : {}),
        ...(contextRules ? { contextRules } : {}),
        ...(body.currentStep ? { currentStep: body.currentStep as CreationDraftStep } : {}),
        ...(typeof body.completed === 'boolean' ? { completed: body.completed } : {}),
      },
      actorId(request),
    );
    if (!result) throw fail(404, 'Integration creation draft not found.');
    return publicCreationDraft(integrationId);
  });
  app.delete('/api/v1/integrations/:integrationId/creation-draft', async (request, reply) => {
    const integrationId = (request.params as { integrationId: string }).integrationId;
    if (!getIntegrationRecord(integrationId)) throw fail(404, 'Integration not found.');
    if (!deleteIntegrationCreationDraft(integrationId, actorId(request)))
      throw fail(404, 'Integration creation draft not found.');
    return reply.status(204).send();
  });

  app.post(
    '/api/v1/integrations/:integrationId/interpret-intent/preview',
    async (request) => {
      const integrationId = (request.params as { integrationId: string }).integrationId;
      if (!getIntegrationRecord(integrationId)) throw fail(404, 'Integration not found.');
      const body = objectBody(request.body, 'Integration goal is required.');
      const goal = boundedText(body, 'goal', 'Integration goal', 10, 2_000);
      assertSecretFreeForProvider(goal, 'Integration goal');
      if (!saveIntegrationCreationDraft(integrationId, { goal }, actorId(request)))
        throw fail(404, 'Integration creation draft not found.');
      const currentProvider = provider();
      const requestFingerprint = contractChecksum({ operation: 'intent', goal });
      const binding = confirmationBinding(
        request,
        integrationId,
        currentProvider,
        'intent',
        requestFingerprint,
      );
      const issued = confirmations.issue(binding);
      const call = {
        environment: 'development' as const,
        method: 'POST',
        endpoint: providerRequestEndpoint(currentProvider.config),
        payload: { purpose: 'integration_intent', description: goal },
        credentialLabel: `${currentProvider.config.provider} · ${currentProvider.config.model}`,
        credentialStorage: currentProvider.credentialStorage,
        sideEffect:
          'Sends this description to your provider and may incur provider usage charges.',
      };
      appendAudit(
        'external_call.previewed',
        'adapter',
        integrationId,
        { operation: 'intent', requestFingerprint, expiresAt: issued.expiresAt },
        actorId(request),
      );
      return externalCallPreviewSchema.parse({
        ...call,
        confirmationToken: issued.token,
        expiresAt: issued.expiresAt,
      });
    },
  );

  app.post('/api/v1/integrations/:integrationId/interpret-intent', async (request) => {
    const integrationId = (request.params as { integrationId: string }).integrationId;
    if (!getIntegrationRecord(integrationId)) throw fail(404, 'Integration not found.');
    const body = objectBody(request.body, 'Integration goal and confirmation are required.');
    const goal = boundedText(body, 'goal', 'Integration goal', 10, 2_000);
    assertSecretFreeForProvider(goal, 'Integration goal');
    if (!saveIntegrationCreationDraft(integrationId, { goal }, actorId(request)))
      throw fail(404, 'Integration creation draft not found.');
    const currentProvider = provider();
    const requestFingerprint = contractChecksum({ operation: 'intent', goal });
    const confirmationToken =
      typeof body.confirmationToken === 'string' ? body.confirmationToken : '';
    const confirmed = confirmations.consume(
      confirmationToken,
      confirmationBinding(
        request,
        integrationId,
        currentProvider,
        'intent',
        requestFingerprint,
      ),
    );
    if (confirmed.kind !== 'confirmed')
      throw fail(
        409,
        'External-call confirmation is missing, expired, replayed, or no longer current.',
      );
    appendAudit(
      'external_call.confirmed',
      'adapter',
      integrationId,
      { operation: 'intent', requestFingerprint },
      actorId(request),
    );
    const callId = createAICall({
      ...(getIntegrationRecord(integrationId)?.projectId
        ? { projectId: getIntegrationRecord(integrationId)!.projectId }
        : {}),
      providerConfigId: currentProvider.record.id,
      task: 'integration_intent',
      promptTemplateVersion: 'integration-intent-v1',
      contextFingerprint: requestFingerprint,
      tokenEstimate: Math.ceil(goal.length / 4),
      status: 'approved',
      metadata: {
        integrationId,
        endpointHost: new URL(providerEndpoint(currentProvider.config)).host,
        rawValuesIncluded: false,
      },
    });
    try {
      const result = await dependencies.interpretIntent({
        config: currentProvider.config,
        secret: currentProvider.secret,
        goal,
      });
      finishAICall(callId, {
        status: 'received',
        responseFingerprint: result.provenance.responseFingerprint,
        metadata: {
          integrationId,
          provider: result.provenance.provider,
          model: result.provenance.model,
          promptTemplate: result.provenance.promptTemplate,
          contextFingerprint: result.provenance.contextFingerprint,
          inputTokens: result.usage.inputTokens,
          outputTokens: result.usage.outputTokens,
          rawValuesIncluded: false,
        },
      });
      appendIntegrationAIProvenance(
        integrationId,
        {
          provider: result.provenance.provider,
          model: result.provenance.model,
          promptTemplate: result.provenance.promptTemplate,
          contextFingerprint: result.provenance.contextFingerprint,
          responseFingerprint: result.provenance.responseFingerprint,
        },
        actorId(request),
      );
      persistIntentDecisions(integrationId, result.interpretation, actorId(request));
      updateIntegration(
        integrationId,
        {
          name: result.interpretation.name,
          purpose: result.interpretation.purpose,
        },
        actorId(request),
      );
      if (
        !saveIntegrationCreationDraft(
          integrationId,
          {
            goal,
            sourceDescriptor: result.interpretation.sourceDescriptor,
            destinationDescriptor: result.interpretation.destinationDescriptor,
            currentStep: 'confirm',
          },
          actorId(request),
        )
      )
        throw fail(404, 'Integration creation draft not found.');
      return publicCreationDraft(integrationId);
    } catch (error) {
      finishAICall(callId, {
        status: 'failed',
        metadata: {
          integrationId,
          errorCode: error instanceof Error ? error.name : 'PROVIDER_ERROR',
          rawValuesIncluded: false,
        },
      });
      if (typeof error === 'object' && error !== null && 'statusCode' in error) throw error;
      throw Object.assign(
        new Error(
          'Morphism could not validate the provider response. Your description is saved; retry the analysis.',
        ),
        { statusCode: 502, expose: true },
      );
    }
  });

  app.post('/api/v1/integrations/:integrationId/rules/preview', async (request) => {
    const integrationId = (request.params as { integrationId: string }).integrationId;
    if (!getIntegrationRecord(integrationId)) throw fail(404, 'Integration not found.');
    const body = objectBody(request.body, 'Rule text is required.');
    const text = boundedText(body, 'text', 'Rule text', 5, 2_000);
    assertSecretFreeForProvider(text, 'Rule text');
    const ruleId = typeof body.ruleId === 'string' ? body.ruleId : undefined;
    if (ruleId && !getIntegrationRule(integrationId, ruleId))
      throw fail(404, 'Integration rule not found.');
    const currentProvider = provider();
    const requestFingerprint = contractChecksum({ operation: 'rule', text, ruleId: ruleId ?? null });
    const issued = confirmations.issue(
      confirmationBinding(
        request,
        integrationId,
        currentProvider,
        'rule',
        requestFingerprint,
      ),
    );
    appendAudit(
      'external_call.previewed',
      'adapter',
      integrationId,
      { operation: 'rule', ruleId: ruleId ?? null, requestFingerprint, expiresAt: issued.expiresAt },
      actorId(request),
    );
    return externalCallPreviewSchema.parse({
      environment: 'development',
      method: 'POST',
      endpoint: providerRequestEndpoint(currentProvider.config),
      payload: { purpose: 'integration_rule', text },
      credentialLabel: `${currentProvider.config.provider} · ${currentProvider.config.model}`,
      credentialStorage: currentProvider.credentialStorage,
      sideEffect: 'Sends this rule to your provider and may incur provider usage charges.',
      confirmationToken: issued.token,
      expiresAt: issued.expiresAt,
    });
  });

  const interpretRule = async (input: {
    request: FastifyRequest;
    integrationId: string;
    text: string;
    confirmationToken: string;
    ruleId?: string;
    expectedRevision?: number;
  }) => {
    assertSecretFreeForProvider(input.text, 'Rule text');
    if (input.ruleId) {
      const current = getIntegrationRule(input.integrationId, input.ruleId);
      if (!current) throw fail(404, 'Integration rule not found.');
      if (current.revision !== input.expectedRevision)
        return { conflict: publicRule(current) } as const;
    }
    const currentProvider = provider();
    const requestFingerprint = contractChecksum({
      operation: 'rule',
      text: input.text,
      ruleId: input.ruleId ?? null,
    });
    const confirmed = confirmations.consume(
      input.confirmationToken,
      confirmationBinding(
        input.request,
        input.integrationId,
        currentProvider,
        'rule',
        requestFingerprint,
      ),
    );
    if (confirmed.kind !== 'confirmed')
      throw fail(
        409,
        'External-call confirmation is missing, expired, replayed, or no longer current.',
      );
    appendAudit(
      'external_call.confirmed',
      'adapter',
      input.integrationId,
      { operation: 'rule', ruleId: input.ruleId ?? null, requestFingerprint },
      actorId(input.request),
    );
    const callId = createAICall({
      ...(getIntegrationRecord(input.integrationId)?.projectId
        ? { projectId: getIntegrationRecord(input.integrationId)!.projectId }
        : {}),
      providerConfigId: currentProvider.record.id,
      task: 'integration_rule',
      promptTemplateVersion: 'integration-rule-v1',
      contextFingerprint: requestFingerprint,
      tokenEstimate: Math.ceil(input.text.length / 4),
      status: 'approved',
      metadata: {
        integrationId: input.integrationId,
        endpointHost: new URL(providerEndpoint(currentProvider.config)).host,
        rawValuesIncluded: false,
      },
    });
    let callFinished = false;
    try {
      const result = await dependencies.interpretRule({
        config: currentProvider.config,
        secret: currentProvider.secret,
        text: input.text,
      });
      const structured = ruleStructure(input.integrationId, result.interpretation);
      const status =
        result.interpretation.status === 'needs_confirmation'
          ? ('needs_confirmation' as const)
          : ('active' as const);
      const value = input.ruleId
        ? updateIntegrationRule({
            integrationId: input.integrationId,
            ruleId: input.ruleId,
            expectedRevision: input.expectedRevision!,
            naturalLanguage: input.text,
            structured,
            status,
            actorId: actorId(input.request),
          })
        : createIntegrationRule({
            integrationId: input.integrationId,
            naturalLanguage: input.text,
            structured,
            status,
            actorId: actorId(input.request),
          });
      if (!value) throw fail(404, 'Integration not found.');
      if ('kind' in value) {
        if (value.kind === 'not_found') throw fail(404, 'Integration rule not found.');
        if (value.kind === 'conflict') {
          finishAICall(callId, {
            status: 'received',
            responseFingerprint: result.provenance.responseFingerprint,
            metadata: {
              integrationId: input.integrationId,
              provider: result.provenance.provider,
              model: result.provenance.model,
              promptTemplate: result.provenance.promptTemplate,
              contextFingerprint: result.provenance.contextFingerprint,
              inputTokens: result.usage.inputTokens,
              outputTokens: result.usage.outputTokens,
              applicationConflict: true,
              rawValuesIncluded: false,
            },
          });
          callFinished = true;
          return { conflict: publicRule(value.current) } as const;
        }
        finishAICall(callId, {
          status: 'received',
          responseFingerprint: result.provenance.responseFingerprint,
          metadata: {
            integrationId: input.integrationId,
            provider: result.provenance.provider,
            model: result.provenance.model,
            promptTemplate: result.provenance.promptTemplate,
            contextFingerprint: result.provenance.contextFingerprint,
            inputTokens: result.usage.inputTokens,
            outputTokens: result.usage.outputTokens,
            rawValuesIncluded: false,
          },
        });
        callFinished = true;
        appendIntegrationAIProvenance(
          input.integrationId,
          {
            provider: result.provenance.provider,
            model: result.provenance.model,
            promptTemplate: result.provenance.promptTemplate,
            contextFingerprint: result.provenance.contextFingerprint,
            responseFingerprint: result.provenance.responseFingerprint,
          },
          actorId(input.request),
        );
        return { value: publicRule(value.value) } as const;
      }
      finishAICall(callId, {
        status: 'received',
        responseFingerprint: result.provenance.responseFingerprint,
        metadata: {
          integrationId: input.integrationId,
          provider: result.provenance.provider,
          model: result.provenance.model,
          promptTemplate: result.provenance.promptTemplate,
          contextFingerprint: result.provenance.contextFingerprint,
          inputTokens: result.usage.inputTokens,
          outputTokens: result.usage.outputTokens,
          rawValuesIncluded: false,
        },
      });
      callFinished = true;
      appendIntegrationAIProvenance(
        input.integrationId,
        {
          provider: result.provenance.provider,
          model: result.provenance.model,
          promptTemplate: result.provenance.promptTemplate,
          contextFingerprint: result.provenance.contextFingerprint,
          responseFingerprint: result.provenance.responseFingerprint,
        },
        actorId(input.request),
      );
      return { value: publicRule(value) } as const;
    } catch (error) {
      if (!callFinished)
        finishAICall(callId, {
          status: 'failed',
          metadata: {
            integrationId: input.integrationId,
            errorCode: error instanceof Error ? error.name : 'PROVIDER_ERROR',
            rawValuesIncluded: false,
          },
        });
      if (typeof error === 'object' && error !== null && 'statusCode' in error) throw error;
      throw Object.assign(
        new Error('Morphism could not validate the rule interpretation. The rule text is preserved.'),
        { statusCode: 502, expose: true },
      );
    }
  };

  app.get('/api/v1/integrations/:integrationId/rules', async (request) => {
    const integrationId = (request.params as { integrationId: string }).integrationId;
    if (!getIntegrationRecord(integrationId)) throw fail(404, 'Integration not found.');
    return listIntegrationRules(integrationId).map(publicRule);
  });
  app.post('/api/v1/integrations/:integrationId/rules', async (request, reply) => {
    const integrationId = (request.params as { integrationId: string }).integrationId;
    if (!getIntegrationRecord(integrationId)) throw fail(404, 'Integration not found.');
    const body = objectBody(request.body, 'Rule text and confirmation are required.');
    const text = boundedText(body, 'text', 'Rule text', 5, 2_000);
    const confirmationToken =
      typeof body.confirmationToken === 'string' ? body.confirmationToken : '';
    const result = await interpretRule({ request, integrationId, text, confirmationToken });
    if ('conflict' in result) throw fail(409, 'Rule revision changed.');
    persistLocalVerificationIfReady(integrationId, request);
    return reply.status(201).send(result.value);
  });
  app.patch('/api/v1/integrations/:integrationId/rules/:ruleId', async (request, reply) => {
    const params = request.params as { integrationId: string; ruleId: string };
    const current = getIntegrationRule(params.integrationId, params.ruleId);
    if (!current) throw fail(404, 'Integration rule not found.');
    const body = objectBody(request.body, 'Rule changes are required.');
    if (typeof body.text === 'string') {
      if (!Number.isInteger(body.expectedRevision) || Number(body.expectedRevision) < 1)
        throw fail(400, 'Expected rule revision is required.');
      const result = await interpretRule({
        request,
        integrationId: params.integrationId,
        ruleId: params.ruleId,
        text: boundedText(body, 'text', 'Rule text', 5, 2_000),
        confirmationToken:
          typeof body.confirmationToken === 'string' ? body.confirmationToken : '',
        expectedRevision: Number(body.expectedRevision),
      });
      if ('conflict' in result)
        return reply.status(409).send({
          code: 'RULE_REVISION_CONFLICT',
          current: result.conflict,
        });
      persistLocalVerificationIfReady(params.integrationId, request);
      return result.value;
    }
    if (body.action === 'confirm') {
      if (current.status !== 'needs_confirmation' || !current.structured)
        throw fail(409, 'Only a pending closed interpretation can be confirmed.');
      const result = updateIntegrationRule({
        integrationId: params.integrationId,
        ruleId: params.ruleId,
        expectedRevision: current.revision,
        naturalLanguage: current.naturalLanguage,
        structured: current.structured,
        status: 'active',
        actorId: actorId(request),
      });
      if (result.kind !== 'updated') throw fail(409, 'Rule revision changed.');
      persistLocalVerificationIfReady(params.integrationId, request);
      return publicRule(result.value);
    }
    if (body.action === 'archive') {
      if (!Number.isInteger(body.expectedRevision) || Number(body.expectedRevision) < 1)
        throw fail(400, 'Expected rule revision is required.');
      const result = updateIntegrationRule({
        integrationId: params.integrationId,
        ruleId: params.ruleId,
        expectedRevision: Number(body.expectedRevision),
        naturalLanguage: current.naturalLanguage,
        structured: current.structured,
        status: 'archived',
        actorId: actorId(request),
      });
      if (result.kind === 'conflict')
        return reply.status(409).send({
          code: 'RULE_REVISION_CONFLICT',
          current: publicRule(result.current),
        });
      if (result.kind === 'not_found') throw fail(404, 'Integration rule not found.');
      persistLocalVerificationIfReady(params.integrationId, request);
      return publicRule(result.value);
    }
    throw fail(400, 'Rule change is invalid.');
  });
  app.delete('/api/v1/integrations/:integrationId/rules/:ruleId', async (request, reply) => {
    const params = request.params as { integrationId: string; ruleId: string };
    const result = deleteIntegrationRule(params.integrationId, params.ruleId, actorId(request));
    if (result.kind === 'not_found') throw fail(404, 'Integration rule not found.');
    if (result.kind === 'immutable')
      throw fail(409, 'Only an unconfirmed draft rule can be permanently deleted. Archive it instead.');
    return reply.status(204).send();
  });

  app.get('/api/v1/integrations/:integrationId/verification', async (request) => {
    const integrationId = (request.params as { integrationId: string }).integrationId;
    if (!getIntegrationRecord(integrationId)) throw fail(404, 'Integration not found.');
    const current = (request.query as { current?: unknown }).current;
    if (current !== undefined && current !== 'true' && current !== 'false')
      throw fail(400, 'Current verification filter is invalid.');
    return listIntegrationVerificationRuns(integrationId, {
      currentChecksumOnly: current === 'true',
    }).map(publicVerification);
  });
  app.post('/api/v1/integrations/:integrationId/verification', async (request, reply) => {
    const integrationId = (request.params as { integrationId: string }).integrationId;
    return reply.status(201).send(persistLocalVerification(integrationId, request));
  });

  for (const action of ['request-approval', 'approve', 'publish'] as const) {
    app.post(
      `/api/v1/integrations/:integrationId/versions/${action}`,
      async (request, reply) => {
        const integrationId = (request.params as { integrationId: string }).integrationId;
        const integration = getIntegrationRecord(integrationId);
        if (!integration) throw fail(404, 'Integration not found.');
        const query = request.query as {
          draftId?: unknown;
          expectedDraftChecksum?: unknown;
        };
        if (
          typeof query.draftId !== 'string' ||
          !query.draftId ||
          typeof query.expectedDraftChecksum !== 'string' ||
          !query.expectedDraftChecksum
        ) {
          throw fail(400, 'Draft ID and expected draft checksum are required.');
        }
        const draft = getContractVersion(integration.activeDraftVersionId);
        if (!draft || draft.adapterId !== integrationId)
          throw fail(409, 'The active draft does not belong to this Integration.');
        if (draft.id !== query.draftId)
          throw fail(409, 'The active draft changed. Reload Versions before continuing.');
        const workspace = getAdapter(integrationId);
        if (!workspace) throw fail(404, 'Integration not found.');
        const checksum = contractChecksum(contractForWorkspace(workspace));
        if (checksum !== query.expectedDraftChecksum)
          throw fail(409, 'The active draft changed. Reload Versions before continuing.');
        return reply.redirect(
          `/api/v1/contracts/${encodeURIComponent(draft.id)}/${action}?expectedDraftChecksum=${encodeURIComponent(query.expectedDraftChecksum)}`,
          307,
        );
      },
    );
  }

  app.get('/api/v1/integrations/:integrationId/export/manifest', async (request) => {
    const integrationId = (request.params as { integrationId: string }).integrationId;
    const compiled = await compiledPackage(integrationId, exportOptions(request));
    return exportManifestSchema.parse({
      integrationId,
      contractVersion: compiled.version.semanticVersion,
      contractChecksum: compiled.contractChecksum,
      language: 'typescript',
      files: compiled.files.map((file) => ({
        path: file.path,
        checksum: fileChecksum(file.contents),
      })),
    });
  });
  app.post('/api/v1/integrations/:integrationId/export/download', async (request, reply) => {
    const integrationId = (request.params as { integrationId: string }).integrationId;
    const compiled = await compiledPackage(integrationId, exportOptions(request));
    const zip = new JSZip();
    for (const file of compiled.files) zip.file(file.path, file.contents);
    const tempDirectory = resolve(morphismHome(), 'temp');
    mkdirSync(tempDirectory, { recursive: true, mode: 0o700 });
    const archivePath = resolve(tempDirectory, `export_${randomUUID()}.zip`);
    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      try {
        rmSync(archivePath, { force: true });
      } catch {
        // Startup reconciliation retries runtime-owned export files that outlive a response.
      }
    };
    try {
      const digest = createHash('sha256');
      const generated = zip.generateNodeStream({
        type: 'nodebuffer',
        streamFiles: true,
        compression: 'DEFLATE',
        compressionOptions: { level: 6 },
        platform: 'UNIX',
      });
      generated.on('data', (chunk: Buffer) => digest.update(chunk));
      await pipeline(
        generated,
        createWriteStream(archivePath, { flags: 'wx', mode: 0o600 }),
      );
      const checksum = `sha256:${digest.digest('hex')}`;
      const safeName =
        compiled.integration.name
          .toLowerCase()
          .replace(/[^a-z0-9_-]+/g, '-')
          .replace(/^-+|-+$/g, '') || 'integration';
      appendAudit(
        'integration.package_downloaded',
        'contract_version',
        compiled.version.id,
        {
          integrationId,
          contractChecksum: compiled.contractChecksum,
          sourceContractChecksum: compiled.version.checksum,
          packageChecksum: checksum,
          fileCount: compiled.files.length,
          valueBearing: compiled.valueBearing,
        },
        actorId(request),
      );
      const archive = createReadStream(archivePath);
      archive.once('close', cleanup);
      reply.raw.once('close', cleanup);
      return reply
        .type('application/zip')
        .header('content-disposition', `attachment; filename="morphism-${safeName}.zip"`)
        .header('x-content-checksum', checksum)
        .send(archive);
    } catch (error) {
      cleanup();
      throw error;
    }
  });

  app.get('/api/v1/integrations/:integrationId/readiness', async (request) => {
    const result = integrationReadiness(
      (request.params as { integrationId: string }).integrationId,
    );
    if (!result) throw fail(404, 'Integration not found.');
    return result;
  });
  app.get('/api/v1/integrations/:integrationId/decisions', async (request) => {
    const result = integrationDecisionState(
      (request.params as { integrationId: string }).integrationId,
      dependencies.actor(request).rawDataAccess,
    );
    if (!result) throw fail(404, 'Integration not found.');
    return result;
  });
  app.patch(
    '/api/v1/integrations/:integrationId/decisions/:decisionId',
    async (request, reply) => {
      const params = request.params as { integrationId: string; decisionId: string };
      const parsed = decisionResolutionSchema.safeParse(request.body);
      if (!parsed.success) throw fail(400, 'Decision resolution is invalid.');
      const result = resolveIntegrationDecision({
        integrationId: params.integrationId,
        decisionId: params.decisionId,
        resolution: parsed.data,
        actorId: actorId(request),
      });
      if (result.kind === 'not_found') throw fail(404, 'Integration decision not found.');
      if (result.kind === 'invalid') throw fail(400, result.message);
      if (result.kind === 'conflict') {
        const publicState = integrationDecisionState(
          params.integrationId,
          dependencies.actor(request).rawDataAccess,
        );
        return reply.status(409).send(
          decisionResolutionConflictSchema.parse({
            code: 'DRAFT_CHECKSUM_CONFLICT',
            current: {
              decision:
                publicState?.items.find((item) => item.id === params.decisionId) ?? null,
              draftChecksum: result.current.draftChecksum,
            },
            attemptedResolution: parsed.data,
          }),
        );
      }
      if (result.value.applied)
        persistLocalVerificationIfReady(params.integrationId, request);
      const publicState = integrationDecisionState(
        params.integrationId,
        dependencies.actor(request).rawDataAccess,
      );
      return decisionResolutionResultSchema.parse({
        ...result.value,
        decision: publicState?.items.find((item) => item.id === params.decisionId) ?? null,
      });
    },
  );
  app.get('/api/v1/integrations/:integrationId/activity', async (request) => {
    const result = integrationActivity(
      (request.params as { integrationId: string }).integrationId,
    );
    if (!result) throw fail(404, 'Integration not found.');
    return result;
  });
  app.get('/api/v1/integrations/:integrationId/capabilities', async (request) => {
    if (!getIntegrationRecord((request.params as { integrationId: string }).integrationId))
      throw fail(404, 'Integration not found.');
    return integrationCapabilities;
  });
}
