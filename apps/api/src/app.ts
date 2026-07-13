import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import swagger from '@fastify/swagger';
import Fastify from 'fastify';

import {
  failUnfinishedAIAnalysisTasksOnRestart,
  migrateDatabase,
  openDatabase,
} from '@morphism/database';
import { API_VERSION, type HealthStatus } from '@morphism/domain';
import { registerRoutes, type RouteDependencies } from './routes.js';

export async function buildApp(dependencies: Partial<RouteDependencies> = {}) {
  // The API may be restarted by the dev watcher after database code changes,
  // without re-running the top-level dev command that normally migrates first.
  migrateDatabase();
  // Session-only BYOK credentials cannot survive a process restart. Make any
  // interrupted task explicit instead of leaving it apparently in progress.
  failUnfinishedAIAnalysisTasksOnRestart();
  const app = Fastify({
    logger: {
      level: process.env.LOG_LEVEL ?? 'info',
      redact: ['req.headers.authorization', 'req.headers.cookie'],
    },
    genReqId: () => `trc_${crypto.randomUUID().replaceAll('-', '')}`,
  });

  await app.register(cors, {
    origin: [/^http:\/\/(localhost|127\.0\.0\.1):3000$/],
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    credentials: true,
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
      const { sqlite } = openDatabase();
      const row = sqlite
        .prepare('SELECT value FROM system_state WHERE key = ?')
        .get('schema_version');
      sqlite.close();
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
  await registerRoutes(app, dependencies);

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
