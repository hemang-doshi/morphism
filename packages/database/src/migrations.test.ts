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
    ).toEqual({ value: '0004' });
    expect(sqlite.prepare('SELECT mode FROM organisations WHERE id = ?').get('org_local')).toEqual({
      mode: 'personal',
    });
    sqlite.close();
  });
});
