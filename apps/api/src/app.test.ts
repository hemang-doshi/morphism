import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import { migrateDatabase } from '@morphism/database';

import { buildApp } from './app.js';

const homes: string[] = [];

afterEach(() => {
  delete process.env.MORPHISM_HOME;
  for (const home of homes.splice(0)) rmSync(home, { recursive: true, force: true });
});

describe('local API foundation', () => {
  it('reports database health with the public schema', async () => {
    const home = mkdtempSync(join(tmpdir(), 'morphism-api-test-'));
    homes.push(home);
    process.env.MORPHISM_HOME = home;
    migrateDatabase();

    const app = await buildApp();
    const response = await app.inject({ method: 'GET', url: '/health' });
    await app.close();

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ status: 'ok', service: 'api', database: 'ready', version: '0.1.0' });
  });

  it('serves the versioned OpenAPI document', async () => {
    const app = await buildApp();
    const response = await app.inject({ method: 'GET', url: '/api/v1/openapi.json' });
    await app.close();

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ openapi: '3.0.3', info: { title: 'Morphism Local API' } });
  });
});
