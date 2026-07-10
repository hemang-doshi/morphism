import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { attachTargetSchema, createAdapter, createProject, createSourceArtifact, deleteProject, getAdapter, getProject, listProjects, migrateDatabase, openDatabase, updateProject, updateSourceField } from './index.js';

let home = '';
beforeEach(() => { home = mkdtempSync(join(tmpdir(), 'morphism-repo-')); process.env.MORPHISM_HOME = home; migrateDatabase(); });
afterEach(() => { delete process.env.MORPHISM_HOME; rmSync(home, { recursive: true, force: true }); });

describe('project and adapter repositories', () => {
  it('creates, renames, archives, restores, and explicitly deletes project data with audit evidence', () => {
    const project = createProject({ name: 'Supplier', partnerName: 'Acme' }); expect(listProjects()).toHaveLength(1);
    expect(updateProject(project.id, { name: 'Acme catalogue' })?.name).toBe('Acme catalogue'); expect(updateProject(project.id, { action: 'archive' })?.status).toBe('archived'); expect(listProjects()).toHaveLength(0); expect(updateProject(project.id, { action: 'restore' })?.status).toBe('active');
    const adapter = createAdapter(project.id, { name: 'Products' }); expect(adapter?.activeDraftVersionId).toMatch(/^ctv_/); expect(getProject(project.id)?.adapters).toHaveLength(1);
    const target = attachTargetSchema(adapter!.id, { name: 'Target', schema: { type: 'object', properties: { sku: { type: 'string' } } } }); expect(target?.version).toBe(1); expect(getAdapter(adapter!.id)?.target).toBeTruthy();
    expect(deleteProject(project.id)).toBe(true); const { sqlite } = openDatabase(); expect(sqlite.prepare("SELECT action FROM audit_events WHERE subject_id=? ORDER BY created_at DESC LIMIT 1").get(project.id)).toEqual({ action: 'project.deleted' }); sqlite.close();
  });
  it('persists reviewed source-field classification, description, and privacy overrides', () => {
    const project = createProject({ name: 'Supplier' }); const adapter = createAdapter(project.id, { name: 'Products' })!; const source = createSourceArtifact({ adapterId: adapter.id, filename: 'source.csv', format: 'csv', checksum: 'sha256:test', sizeBytes: 10, retain: false, tempPath: '/tmp/source.csv', mimeType: 'text/csv' });
    const { sqlite } = openDatabase(); sqlite.prepare('UPDATE source_artifacts SET profile_json=? WHERE id=?').run(JSON.stringify({ fields: [{ name: 'sku', inferredType: 'integer', sensitiveKinds: [], description: '', neverShareable: false }] }), source.id); sqlite.close();
    const updated = updateSourceField(source.id, 'sku', { inferredType: 'string', description: 'Partner SKU', sensitiveKinds: ['identifier'], neverShareable: true }); const field = (updated?.profile as { fields: Array<Record<string, unknown>> }).fields[0]; expect(field).toMatchObject({ inferredType: 'string', description: 'Partner SKU', sensitiveKinds: ['identifier'], neverShareable: true });
  });
});
