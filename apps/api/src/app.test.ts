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

  it('creates a project, adapter, and versioned target through the public API', async () => {
    const home = mkdtempSync(join(tmpdir(), 'morphism-api-flow-')); homes.push(home); process.env.MORPHISM_HOME = home; migrateDatabase(); const app = await buildApp();
    const projectResponse = await app.inject({ method: 'POST', url: '/api/v1/projects', payload: { name: 'Acme', partnerName: 'Acme Supplies' } }); expect(projectResponse.statusCode).toBe(201); const project = projectResponse.json() as { id: string };
    const adapterResponse = await app.inject({ method: 'POST', url: `/api/v1/projects/${project.id}/adapters`, payload: { name: 'Products' } }); expect(adapterResponse.statusCode).toBe(201); const adapter = adapterResponse.json() as { id: string };
    const targetResponse = await app.inject({ method: 'POST', url: `/api/v1/adapters/${adapter.id}/target-schema`, payload: { name: 'Marketplace', mode: 'sample', value: { product: { sku: 'A' }, active: true } } }); expect(targetResponse.statusCode).toBe(201); expect(targetResponse.json()).toMatchObject({ target: { version: 1 }, fields: expect.arrayContaining([expect.objectContaining({ path: 'product.sku' })]) });
    const normalized = await app.inject({ method: 'POST', url: '/api/v1/target-schema/normalize', payload: { mode: 'visual', value: [{ path: 'price.amount', type: 'decimal', required: true, nullable: false }] } }); expect(normalized.statusCode).toBe(200); expect(normalized.json()).toMatchObject({ fields: expect.arrayContaining([expect.objectContaining({ path: 'price.amount' })]) });
    const invalid = await app.inject({ method: 'POST', url: '/api/v1/target-schema/normalize', payload: { mode: 'json_schema', value: { type: 'array' } } }); expect(invalid.statusCode).toBe(400); expect(invalid.json().error.message).toMatch(/arrays/i);
    const workspace = await app.inject({ method: 'GET', url: `/api/v1/adapters/${adapter.id}` }); expect(workspace.json()).toMatchObject({ adapter: { id: adapter.id }, sources: [], target: { name: 'Marketplace' } });
    const unsafeDelete = await app.inject({ method: 'DELETE', url: `/api/v1/projects/${project.id}`, payload: { confirmation: 'no' } }); expect(unsafeDelete.statusCode).toBe(400);
    await app.close();
  });
});
