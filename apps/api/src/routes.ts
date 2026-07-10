import { createHash, randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { FastifyInstance } from 'fastify';

import { mappingSchema } from '@morphism/contract';
import {
  attachTargetSchema,
  clearAIProviderEncryptedSecret,
  createAdapter,
  createAICall,
  createProject,
  createSourceArtifact,
  deleteAIHistory,
  deleteAIProviderConfig,
  deleteProject,
  finishAICall,
  getAdapter,
  getAIProviderConfig,
  getProject,
  getSourceArtifact,
  listAICalls,
  listAIProviderConfigs,
  listMappingMemory,
  listProjects,
  saveAIProviderConfig,
  saveMappingDraft,
  type AIProviderConfigRecord,
  updateProject,
  updateSourceField,
  workspaceRoot,
} from '@morphism/database';
import { suggestMappings, type MatchSourceField, type MappingMemory } from '@morphism/matcher';
import { SOURCE_LIMITS } from '@morphism/parsers';
import {
  assertSafeCustomEndpoint,
  combineAIWithDeterministic,
  preparePrivacyPreview,
  providerEndpoint,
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

const objectBody = { type: 'object', additionalProperties: false } as const;
const fail = (statusCode: number, message: string) =>
  Object.assign(new Error(message), { statusCode });
type TargetMode = 'json_schema' | 'sample' | 'visual';

function normalizeTarget(mode: TargetMode, value: unknown) {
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

function providerConfig(record: AIProviderConfigRecord): ProviderConfig {
  const config = record.config;
  return {
    id: record.id,
    provider: record.provider as ProviderConfig['provider'],
    model: record.model,
    ...(record.endpoint ? { endpoint: record.endpoint } : {}),
    ...(typeof config.organisationId === 'string' ? { organisationId: config.organisationId } : {}),
    ...(typeof config.projectId === 'string' ? { projectId: config.projectId } : {}),
    maxTokens: Number(config.maxTokens ?? 2000),
    timeoutMs: Number(config.timeoutMs ?? 30000),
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
function publicProvider(record: AIProviderConfigRecord) {
  const config = providerConfig(record);
  const secretStatus = getSessionProviderSecret(record.id)
    ? 'session'
    : environmentProviderSecret(record.provider)
      ? 'environment'
      : record.encryptedSecret
        ? 'encrypted'
        : 'missing';
  return {
    ...config,
    endpointHost: new URL(providerEndpoint(config)).host,
    secretStatus,
    encryptedPersistenceAvailable: Boolean(masterKeyFromEnvironment()),
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

export type RouteDependencies = {
  runMappingAI: typeof runMappingAI;
  testProviderConnection: typeof testProviderConnection;
};

export async function registerRoutes(
  app: FastifyInstance,
  dependencies: Partial<RouteDependencies> = {},
) {
  const executeMappingAI = dependencies.runMappingAI ?? runMappingAI;
  const executeConnectionTest = dependencies.testProviderConnection ?? testProviderConnection;
  app.get(
    '/api/v1/projects',
    { schema: { querystring: { type: 'object', properties: { archived: { type: 'boolean' } } } } },
    async (request) => listProjects((request.query as { archived?: boolean }).archived ?? false),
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
          createProject(
            request.body as { name: string; description?: string; partnerName?: string },
          ),
        ),
  );
  app.get('/api/v1/projects/:projectId', async (request) => {
    const result = getProject((request.params as { projectId: string }).projectId);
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
      const result = updateProject(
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
      if (!deleteProject((request.params as { projectId: string }).projectId))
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
      const adapter = createAdapter(
        (request.params as { projectId: string }).projectId,
        request.body as { name: string; description?: string },
      );
      if (!adapter) throw fail(404, 'Project not found.');
      return reply.status(201).send(adapter);
    },
  );
  app.get('/api/v1/adapters/:adapterId', async (request) => {
    const result = getAdapter((request.params as { adapterId: string }).adapterId);
    if (!result) throw fail(404, 'Adapter not found.');
    const target = result.target as { schema_json?: string } | null;
    return {
      ...result,
      targetFields: target?.schema_json
        ? normalizeTarget('json_schema', JSON.parse(target.schema_json)).fields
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
      if (!getAdapter(adapterId)) throw fail(404, 'Adapter not found.');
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
      const tempPath = resolve(workspaceRoot(), '.morphism', 'temp', `upload_${randomUUID()}`);
      writeFileSync(tempPath, bytes, { flag: 'wx', mode: 0o600 });
      const artifact = createSourceArtifact({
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
      return reply.status(202).send(artifact);
    },
  );
  app.get('/api/v1/sources/:sourceId', async (request) => {
    const result = getSourceArtifact((request.params as { sourceId: string }).sourceId);
    if (!result) throw fail(404, 'Source artifact not found.');
    return result;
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
      const result = updateSourceField(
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
      return result;
    },
  );
  app.get('/api/v1/security/status', async () => ({
    mode: masterKeyFromEnvironment() ? 'encrypted' : 'ephemeral',
    retentionAvailable: Boolean(masterKeyFromEnvironment()),
    rawPersistenceDefault: false,
  }));
  app.get('/api/v1/ai/providers', async () => listAIProviderConfigs().map(publicProvider));
  app.post(
    '/api/v1/ai/providers',
    {
      schema: {
        body: {
          ...objectBody,
          required: ['provider', 'model', 'privacyAcknowledged'],
          properties: {
            id: { type: 'string', maxLength: 100 },
            provider: { enum: ['openai', 'anthropic', 'gemini', 'openai_compatible'] },
            model: { type: 'string', minLength: 1, maxLength: 200 },
            endpoint: { type: 'string', maxLength: 500 },
            apiKey: { type: 'string', minLength: 1, maxLength: 10000 },
            organisationId: { type: 'string', maxLength: 200 },
            projectId: { type: 'string', maxLength: 200 },
            maxTokens: { type: 'integer', minimum: 128, maximum: 32000 },
            timeoutMs: { type: 'integer', minimum: 1000, maximum: 300000 },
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
        maxTokens?: number;
        timeoutMs?: number;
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
          await assertSafeCustomEndpoint(body.endpoint);
        } catch (error) {
          throw fail(400, error instanceof Error ? error.message : 'Provider endpoint is unsafe.');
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
      const record = saveAIProviderConfig({
        ...(body.id ? { id: body.id } : {}),
        provider: body.provider,
        model: body.model,
        ...(body.endpoint ? { endpoint: body.endpoint } : {}),
        ...(encryptedSecret ? { encryptedSecret } : {}),
        config: {
          organisationId: body.organisationId,
          projectId: body.projectId,
          maxTokens: body.maxTokens ?? 2000,
          timeoutMs: body.timeoutMs ?? 30000,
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
          clearAIProviderEncryptedSecret(record.id);
          setSessionProviderSecret(record.id, body.apiKey);
        }
      }
      return reply
        .status(body.id ? 200 : 201)
        .send(publicProvider(getAIProviderConfig(record.id)!));
    },
  );
  app.delete('/api/v1/ai/providers/:configId', async (request, reply) => {
    const configId = (request.params as { configId: string }).configId;
    deleteSessionProviderSecret(configId);
    if (!deleteAIProviderConfig(configId)) throw fail(404, 'Provider configuration not found.');
    return reply.status(204).send();
  });
  app.post('/api/v1/ai/providers/:configId/test', async (request) => {
    const configId = (request.params as { configId: string }).configId;
    const record = getAIProviderConfig(configId);
    if (!record) throw fail(404, 'Provider configuration not found.');
    const secret = providerSecret(record);
    if (!secret) throw fail(409, 'Provider key is not configured.');
    const callId = createAICall({
      providerConfigId: record.id,
      task: 'connection_test',
      promptTemplateVersion: 'connection-v1',
      contextFingerprint: 'sha256:no-project-data',
      tokenEstimate: 48,
      status: 'approved',
      metadata: {
        endpointHost: new URL(providerEndpoint(providerConfig(record))).host,
        fieldCount: 0,
        excludedCount: 0,
        rawValuesIncluded: false,
      },
    });
    try {
      const result = await executeConnectionTest({
        config: providerConfig(record),
        secret,
      });
      finishAICall(callId, {
        status: 'received',
        metadata: {
          endpointHost: new URL(providerEndpoint(providerConfig(record))).host,
          fieldCount: 0,
          excludedCount: 0,
          rawValuesIncluded: false,
          inputTokens: result.inputTokens,
          outputTokens: result.outputTokens,
        },
      });
      return { ok: true };
    } catch (error) {
      finishAICall(callId, {
        status: 'failed',
        metadata: {
          endpointHost: new URL(providerEndpoint(providerConfig(record))).host,
          rawValuesIncluded: false,
          errorCode: error instanceof Error ? error.name : 'PROVIDER_ERROR',
        },
      });
      throw fail(502, 'Provider connection test failed. No project data was sent.');
    }
  });
  app.get('/api/v1/ai/calls', async () =>
    listAICalls().map((row) => ({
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
      return { deleted: deleteAIHistory() };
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
      return normalizeTarget(body.mode, body.value);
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
      const normalized = normalizeTarget(body.mode, body.value);
      const saved = attachTargetSchema((request.params as { adapterId: string }).adapterId, {
        name: body.name,
        schema: normalized.schema,
      });
      if (!saved) throw fail(404, 'Adapter not found.');
      return reply.status(201).send({ target: saved, fields: normalized.fields });
    },
  );
  app.post('/api/v1/adapters/:adapterId/suggestions/heuristic', async (request) => {
    const adapterId = (request.params as { adapterId: string }).adapterId;
    const workspace = getAdapter(adapterId);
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
        listMappingMemory(adapterId) as MappingMemory[],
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
      const workspace = getAdapter(adapterId);
      if (!workspace) throw fail(404, 'Adapter not found.');
      const record = getAIProviderConfig(body.providerConfigId);
      if (!record) throw fail(404, 'Provider configuration not found.');
      const config = providerConfig(record);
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
          ...(body.excludedFields ? { excludedFields: body.excludedFields } : {}),
          ...(body.excludedSamples ? { excludedSamples: body.excludedSamples } : {}),
        }),
      };
    },
  );
  app.post('/api/v1/adapters/:adapterId/suggestions/ai/run', aiRequestSchema, async (request) => {
    const adapterId = (request.params as { adapterId: string }).adapterId;
    const body = request.body as {
      providerConfigId: string;
      previewFingerprint?: string;
      excludedFields?: string[];
      excludedSamples?: Record<string, number[]>;
    };
    if (!body.previewFingerprint)
      throw fail(400, 'Approve the exact Privacy Preview before sending.');
    const workspace = getAdapter(adapterId);
    if (!workspace) throw fail(404, 'Adapter not found.');
    const record = getAIProviderConfig(body.providerConfigId);
    if (!record) throw fail(404, 'Provider configuration not found.');
    const config = providerConfig(record);
    const secret = providerSecret(record);
    if (!secret) throw fail(409, 'Provider key is not configured.');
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
      ...(body.excludedFields ? { excludedFields: body.excludedFields } : {}),
      ...(body.excludedSamples ? { excludedSamples: body.excludedSamples } : {}),
    });
    if (preview.contextFingerprint !== body.previewFingerprint)
      throw fail(409, 'Privacy Preview changed. Review and approve the current payload.');
    const callId = createAICall({
      projectId: workspace.project.id,
      providerConfigId: record.id,
      task: 'mapping_suggestions',
      promptTemplateVersion: preview.promptTemplateVersion,
      contextFingerprint: preview.contextFingerprint,
      tokenEstimate: preview.estimatedInputTokens + preview.estimatedOutputTokens,
      ...(preview.estimatedCost === undefined ? {} : { costEstimate: preview.estimatedCost }),
      status: 'approved',
      metadata: {
        endpointHost: preview.endpointHost,
        fieldCount: preview.fields.length,
        excludedCount: preview.excluded.length,
        rawValuesIncluded: false,
      },
    });
    try {
      const sourceNames = new Set(sourceFields.map((field) => field.name));
      const targetNames = new Set(
        targetFields.filter((field) => field.type !== 'object').map((field) => field.path),
      );
      const result = await executeMappingAI({ config, secret, preview, sourceNames, targetNames });
      const deterministic = suggestMappings(
        (source.profile as { fields: MatchSourceField[] }).fields,
        targetFields,
        listMappingMemory(adapterId) as MappingMemory[],
      );
      const proposals = combineAIWithDeterministic(result.response, deterministic);
      finishAICall(callId, {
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
      return {
        callId,
        proposals,
        clarifications: result.response.clarifications,
        provenance: {
          provider: config.provider,
          model: config.model,
          endpointHost: preview.endpointHost,
          promptTemplateVersion: preview.promptTemplateVersion,
          contextFingerprint: preview.contextFingerprint,
          responseFingerprint: result.responseFingerprint,
          timestamp: new Date().toISOString(),
          user: 'usr_local',
          acceptedProposalIds: [],
          rejectedProposalIds: [],
        },
        usage: result.usage,
      };
    } catch (error) {
      finishAICall(callId, {
        status: 'failed',
        metadata: {
          endpointHost: preview.endpointHost,
          errorCode: error instanceof Error ? error.name : 'PROVIDER_ERROR',
        },
      });
      throw fail(502, 'Provider request failed. No fallback was attempted.');
    }
  });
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
      const workspace = getAdapter(adapterId);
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
      const saved = saveMappingDraft(adapterId, body);
      if (!saved) throw fail(404, 'Adapter not found.');
      return { draft: saved, savedAt: new Date().toISOString() };
    },
  );
}
