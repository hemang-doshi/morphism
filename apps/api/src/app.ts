import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import swagger from '@fastify/swagger';
import Fastify from 'fastify';

import {
  cleanupExpiredRuntimeTempInputs,
  cleanupIntegrationDeletionQuarantine,
  failUnfinishedAIAnalysisTasksOnRestart,
  queryGet,
} from '@morphism/database';
import { API_VERSION, type HealthStatus } from '@morphism/domain';
import { registerRoutes, type RouteDependencies } from './routes.js';
import { testProviderTransportDependencies } from './test-provider-transport.js';

function configuredUIOrigins(): string[] {
  const configured = process.env.MORPHISM_UI_ORIGINS?.split(',')
    .map((value) => value.trim())
    .filter(Boolean) ?? ['http://localhost:3000', 'http://127.0.0.1:3000'];
  return configured.map((value) => {
    const parsed = new URL(value);
    if (!['http:', 'https:'].includes(parsed.protocol) || parsed.origin !== value)
      throw new Error(`Invalid MORPHISM_UI_ORIGINS entry: ${value}`);
    return parsed.origin;
  });
}

export async function buildApp(dependencies: Partial<RouteDependencies> = {}) {
  // Verify Supabase connectivity before accepting requests. The schema is
  // managed by Supabase migrations (supabase/migrations/*.sql), not by this
  // process. If the schema is not initialized, fail fast with a clear message.
  const schemaRow = await queryGet(
    "SELECT value FROM system_state WHERE key = 'schema_version'",
  ) as { value: string } | undefined;
  if (!schemaRow) {
    throw new Error(
      'Supabase schema not initialized — run `supabase db push` or apply migrations before starting the API.',
    );
  }
  // Session-only BYOK credentials cannot survive a process restart. Make any
  // interrupted task explicit instead of leaving it apparently in progress.
  await failUnfinishedAIAnalysisTasksOnRestart();
  await cleanupExpiredRuntimeTempInputs();
  await cleanupIntegrationDeletionQuarantine();
  const app = Fastify({
    logger: {
      level: process.env.LOG_LEVEL ?? 'info',
      redact: ['req.headers.authorization', 'req.headers.cookie'],
    },
    genReqId: () => `trc_${crypto.randomUUID().replaceAll('-', '')}`,
  });
  const uiOrigins = configuredUIOrigins();

  await app.register(cors, {
    origin: uiOrigins,
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    credentials: true,
  });
  app.addHook('onRequest', async (request) => {
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method)) return;
    const origin = request.headers.origin;
    if (origin && !uiOrigins.includes(origin))
      throw Object.assign(new Error('Browser mutation origin is not allowed.'), {
        statusCode: 403,
      });
  });
  await app.register(multipart, {
    limits: { fileSize: 100 * 1024 * 1024, files: 1, fields: 4, parts: 5, headerPairs: 100 },
  });
  await app.register(swagger, {
    openapi: {
      info: { title: 'Morphism Local API', version: '0.1.0' },
      servers: [{ url: 'http://127.0.0.1:4100' }],
    },
  });

  app.get(
    '/health',
    {
      schema: {
        response: {
          200: {
            type: 'object',
            required: ['status', 'service', 'database', 'version', 'timestamp'],
            properties: {
              status: { type: 'string' },
              service: { type: 'string' },
              database: { type: 'string' },
              version: { type: 'string' },
              timestamp: { type: 'string' },
            },
          },
        },
      },
    },
    async (): Promise<HealthStatus> => {
      const row = await queryGet(
        'SELECT value FROM system_state WHERE key = ?',
        ['schema_version'],
      ) as { value: string } | undefined;
      return {
        status: row ? 'ok' : 'degraded',
        service: 'api',
        database: row ? 'ready' : 'unavailable',
        version: '0.1.0',
        timestamp: new Date().toISOString(),
      };
    },
  );

  app.get(`/api/${API_VERSION}/openapi.json`, async () => app.swagger());
  await registerRoutes(app, {
    ...(testProviderTransportDependencies(process.env) ?? {}),
    ...dependencies,
  });

  app.setErrorHandler((error, request, reply) => {
    request.log.error({ err: error, traceId: request.id }, 'request failed');
    const statusCode =
      typeof error === 'object' &&
      error !== null &&
      'statusCode' in error &&
      typeof error.statusCode === 'number'
        ? error.statusCode
        : 500;
    const message = error instanceof Error ? error.message : 'Invalid request';
    const expose =
      typeof error === 'object' && error !== null && 'expose' in error && error.expose === true;
    void reply.status(statusCode).send({
      error: {
        code: statusCode < 500 ? 'REQUEST_INVALID' : 'INTERNAL_ERROR',
        message: statusCode < 500 || expose ? message : 'The request could not be completed.',
        details: { traceId: request.id },
      },
    });
  });

  return app;
}
