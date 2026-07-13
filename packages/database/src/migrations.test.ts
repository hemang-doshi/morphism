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
    ).toEqual({ value: '0010' });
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
    ).toEqual({ value: '0010' });
    expect(
      migrated.sqlite
        .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='ai_analysis_tasks'")
        .get(),
    ).toEqual({ name: 'ai_analysis_tasks' });
    migrated.sqlite.close();
  });

  it('upgrades a 0009 database with the additive Integration facade tables', () => {
    const home = mkdtempSync(join(tmpdir(), 'morphism-test-'));
    homes.push(home);
    process.env.MORPHISM_HOME = home;
    migrateDatabase();

    const old = openDatabase();
    old.sqlite.exec(`
      INSERT INTO projects(id,organisation_id,name,description,partner_name,status,created_by,created_at,updated_at)
      VALUES ('prj_legacy','org_local','Legacy collection','','','active','usr_local',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP);
      INSERT INTO adapters(id,project_id,name,description,active_draft_version_id,created_at,updated_at)
      VALUES ('adp_legacy','prj_legacy','Legacy adapter','','ctv_legacy',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP);
      INSERT INTO contract_versions(id,adapter_id,status,contract_json,created_by,created_at)
      VALUES ('ctv_legacy','adp_legacy','draft','{}','usr_local',CURRENT_TIMESTAMP);
      DROP TABLE integration_verification_runs;
      DROP TABLE integration_rule_snapshots;
      DROP TABLE integration_rules;
      DROP TABLE integration_creation_drafts;
      DROP TABLE integration_metadata;
      UPDATE system_state SET value='0009' WHERE key='schema_version';
    `);
    old.sqlite.close();

    migrateDatabase();
    migrateDatabase();
    const upgraded = openDatabase();
    const tables = upgraded.sqlite
      .prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'integration_%' ORDER BY name",
      )
      .all()
      .map((row) => String((row as { name: string }).name));
    expect(tables).toEqual([
      'integration_creation_drafts',
      'integration_metadata',
      'integration_rule_snapshots',
      'integration_rules',
      'integration_verification_runs',
    ]);
    expect(
      upgraded.sqlite.prepare("SELECT value FROM system_state WHERE key='schema_version'").get(),
    ).toEqual({ value: '0010' });
    expect(
      upgraded.sqlite
        .prepare('SELECT status,setup_completed FROM integration_metadata WHERE integration_id=?')
        .get('adp_legacy'),
    ).toEqual({ status: 'active', setup_completed: 0 });
    expect(() =>
      upgraded.sqlite
        .prepare(
          "INSERT INTO integration_metadata(integration_id,status,setup_completed,created_at,updated_at) VALUES ('missing','active',0,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)",
        )
        .run(),
    ).toThrow(/foreign key/i);
    upgraded.sqlite.close();
  });
});
