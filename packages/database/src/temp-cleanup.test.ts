import { existsSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  cleanupExpiredRuntimeTempInputs,
  migrateDatabase,
  morphismHome,
  openDatabase,
} from './index.js';

let home = '';

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), 'morphism-temp-cleanup-'));
  process.env.MORPHISM_HOME = home;
  migrateDatabase();
});

afterEach(() => {
  delete process.env.MORPHISM_HOME;
  rmSync(home, { recursive: true, force: true });
});

describe('runtime temp cleanup', () => {
  it('removes only expired runtime-owned orphan inputs', () => {
    const temp = join(morphismHome(), 'temp');
    const orphan = join(temp, 'upload_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
    const referenced = join(temp, 'execution_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb');
    const recent = join(temp, 'rerun_cccccccccccccccccccccccccccccccc.json');
    const orphanExport = join(temp, 'export_dddddddd-dddd-dddd-dddd-dddddddddddd.zip');
    const unrelated = join(temp, 'user-notes.txt');
    for (const path of [orphan, referenced, recent, orphanExport, unrelated])
      writeFileSync(path, 'test');
    const old = new Date(Date.now() - 48 * 60 * 60 * 1000);
    for (const path of [orphan, referenced, orphanExport, unrelated]) utimesSync(path, old, old);

    const { sqlite } = openDatabase();
    sqlite
      .prepare(
        "INSERT INTO jobs(id,type,status,payload,progress,trace_id,created_at,updated_at) VALUES ('job_cleanup','execute_contract','queued',?,0,'trc_cleanup',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)",
      )
      .run(JSON.stringify({ inputPath: referenced }));
    sqlite.close();

    expect(cleanupExpiredRuntimeTempInputs()).toEqual({ removed: 2 });
    expect(existsSync(orphan)).toBe(false);
    expect(existsSync(orphanExport)).toBe(false);
    expect(existsSync(referenced)).toBe(true);
    expect(existsSync(recent)).toBe(true);
    expect(existsSync(unrelated)).toBe(true);
  });
});
