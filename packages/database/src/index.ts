import { existsSync, mkdirSync } from 'node:fs';
import { dirname, parse, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import * as schema from './schema.js';

export function databasePath(): string {
  return resolve(morphismHome(), 'morphism.db');
}

export function morphismHome(): string {
  return process.env.MORPHISM_HOME
    ? resolve(process.env.MORPHISM_HOME)
    : resolve(workspaceRoot(), '.morphism');
}

export function workspaceRoot(from = process.cwd()): string {
  let current = resolve(from);
  const filesystemRoot = parse(current).root;
  while (current !== filesystemRoot) {
    if (existsSync(resolve(current, 'pnpm-workspace.yaml'))) return current;
    current = dirname(current);
  }
  return resolve(from);
}

export function openDatabase() {
  const path = databasePath();
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const sqlite = new DatabaseSync(path);
  sqlite.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  return { sqlite, schema };
}

export * from './repositories.js';
export * from './integrations.js';
export * from './temp-cleanup.js';
export {
  adapters,
  aiAnalysisTasks,
  aiCalls,
  aiProviderConfigs,
  approvals,
  auditEvents,
  authSessions,
  clarificationItems,
  contractVersions,
  executions,
  integrationCreationDrafts,
  integrationMetadata,
  integrationRules,
  integrationRuleSnapshots,
  integrationVerificationRuns,
  jobs,
  mappingMemory,
  memberships,
  organisations,
  projects,
  sourceArtifacts,
  systemState,
  targetSchemas,
  users,
} from './schema.js';
export { migrateDatabase } from './migrations.js';
