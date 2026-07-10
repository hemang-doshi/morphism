import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

import { openDatabase, workspaceRoot } from './index.js';

export function migrateDatabase(): string {
  const home = process.env.MORPHISM_HOME
    ? resolve(process.env.MORPHISM_HOME)
    : resolve(workspaceRoot(), '.morphism');

  for (const directory of ['temp', 'retained', 'exports', 'logs']) {
    mkdirSync(resolve(home, directory), { recursive: true, mode: 0o700 });
  }

  const { sqlite } = openDatabase();
  sqlite.exec(`
    BEGIN IMMEDIATE;
    CREATE TABLE IF NOT EXISTS system_state (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS jobs (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'queued' CHECK(status IN ('queued','running','completed','failed','cancelled')),
      payload TEXT NOT NULL,
      progress INTEGER NOT NULL DEFAULT 0 CHECK(progress BETWEEN 0 AND 100),
      cancellation_requested INTEGER NOT NULL DEFAULT 0,
      trace_id TEXT NOT NULL,
      error TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS jobs_status_created_idx ON jobs(status, created_at);
    COMMIT;
  `);
  sqlite
    .prepare(`INSERT INTO system_state(key, value, updated_at) VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`)
    .run('schema_version', '0001', new Date().toISOString());
  sqlite.close();
  return home;
}
