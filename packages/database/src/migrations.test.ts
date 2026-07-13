import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import { migrateDatabase, openDatabase } from './index.js';

const homes: string[] = [];

afterEach(() => {
  delete process.env.MORPHISM_HOME;
  for (const home of homes.splice(0)) rmSync(home, { recursive: true, force: true });
});

describe('local database migration', () => {
  it('creates the private storage layout and is idempotent', () => {
    const home = mkdtempSync(join(tmpdir(), 'morphism-test-'));
    homes.push(home);
    process.env.MORPHISM_HOME = home;

    expect(migrateDatabase()).toBe(home);
    expect(migrateDatabase()).toBe(home);
    for (const directory of ['temp', 'retained', 'exports', 'logs']) {
      expect(existsSync(join(home, directory))).toBe(true);
    }

    const { sqlite } = openDatabase();
    expect(
      sqlite.prepare('SELECT value FROM system_state WHERE key = ?').get('schema_version'),
    ).toEqual({ value: '0009' });
    expect(sqlite.prepare('SELECT mode FROM organisations WHERE id = ?').get('org_local')).toEqual({
      mode: 'personal',
    });
    sqlite.close();
  });

  it('upgrades the retired Gemini Flash model in existing provider configurations', () => {
    const home = mkdtempSync(join(tmpdir(), 'morphism-test-'));
    homes.push(home);
    process.env.MORPHISM_HOME = home;
    migrateDatabase();

    const { sqlite } = openDatabase();
    sqlite
      .prepare(
        "INSERT INTO ai_provider_configs(id,organisation_id,provider,model,config_json,created_at,updated_at) VALUES ('aicfg_gemini','org_local','gemini','gemini-2.5-flash','{\"maxTokens\":2000}',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)",
      )
      .run();
    sqlite.close();

    migrateDatabase();
    const migrated = openDatabase();
    expect(
      migrated.sqlite
        .prepare("SELECT model, json_extract(config_json, '$.maxTokens') AS maxTokens, json_extract(config_json, '$.timeoutMs') AS timeoutMs FROM ai_provider_configs WHERE id='aicfg_gemini'")
        .get(),
    ).toEqual({ model: 'gemini-3.5-flash', maxTokens: null, timeoutMs: null });
    expect(
      migrated.sqlite
        .prepare("SELECT value FROM system_state WHERE key='schema_version'")
        .get(),
    ).toEqual({ value: '0009' });
    expect(
      migrated.sqlite
        .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='ai_analysis_tasks'")
        .get(),
    ).toEqual({ name: 'ai_analysis_tasks' });
    migrated.sqlite.close();
  });
});
