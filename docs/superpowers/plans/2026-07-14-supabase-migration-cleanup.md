# Supabase Migration Cleanup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Complete the SQLite-to-Supabase migration by replacing all runtime SQLite calls in the API startup, health check, seed script, and migrate script with Supabase query functions, plus dead-code cleanup.

**Architecture:** The repository's data layer (`repositories.ts`, `integrations.ts`, `worker.ts`) already uses Supabase via `queryAll`/`queryGet`/`queryRun` (which call `supabase.rpc('execute_sql')`). However, `apps/api/src/app.ts` still calls `migrateDatabase()` (SQLite DDL) on startup and queries SQLite for the `/health` endpoint. The seed script and migrate CLI script also use SQLite directly. These are the last runtime SQLite touchpoints.

**Tech Stack:** Node.js 24+, TypeScript, Fastify, `@supabase/supabase-js`, Vitest, pnpm monorepo, Turborepo

## Global Constraints

- All DB queries go through `queryAll`/`queryGet`/`queryRun` from `packages/database/src/client.ts` (re-exported from `@morphism/database`)
- These functions accept SQLite-style `?` placeholders and convert them to PostgreSQL `$N` via `toPgSql()`
- The Supabase client uses the service-role key with `db: { schema: 'morphism' }` and `persistSession: false`
- The `execute_sql` PL/pgSQL function has `SET search_path = morphism`, so table names work with or without the `morphism.` prefix
- Env vars `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `MORPHISM_MASTER_KEY` are loaded from `.env` at repo root by `packages/database/src/env-setup.ts`
- The Vitest test setup (`packages/database/src/test-setup.ts`) truncates all Supabase tables and re-seeds `org_local`/`usr_local` before each test, so tests start with a clean Supabase state
- `migrateDatabase()` also creates the `.morphism/` directory structure (`temp`, `retained`, `exports`, `logs`) — the test-setup.ts only creates `temp` and `retained`, so `migrateDatabase()` calls in tests are kept for that directory structure

---

## File Structure

| File | Responsibility | Action |
|------|---------------|--------|
| `apps/api/src/app.ts` | Fastify app factory: startup logic + `/health` endpoint | Modify — replace SQLite with Supabase |
| `apps/api/src/app.test.ts` | API integration tests | Modify — remove stale SQLite migration test, remove unused `openDatabase` |
| `scripts/seed.ts` | Seeds canonical sample data | Modify — replace SQLite with Supabase query functions |
| `packages/database/src/migrate.ts` | CLI entry point for `pnpm migrate` | Modify — replace SQLite migration with Supabase connectivity check |
| `packages/database/src/repositories.ts` | Data access layer | Modify — remove dead `openDatabase` import |
| `packages/database/src/integrations.ts` | Integration data access | Modify — remove dead `openDatabase` import |
| `packages/database/src/temp-cleanup.ts` | Temp file cleanup | Modify — remove dead `openDatabase` import |
| `.env.example` | Environment variable template | Create |

---

### Task 1: Replace SQLite startup and health check with Supabase in app.ts

**Files:**
- Modify: `apps/api/src/app.ts`
- Modify: `apps/api/src/app.test.ts`

**Interfaces:**
- Consumes: `queryGet(sql: string, params?: unknown[]) => Promise<any | undefined>` from `@morphism/database`
- Produces: `buildApp()` now verifies Supabase connectivity on startup instead of running SQLite migrations; `/health` queries Supabase `system_state` table

- [ ] **Step 1: Update the health test to not depend on SQLite**

In `apps/api/src/app.test.ts`, find the existing health test (around line 440):

```typescript
  it('reports database health with the public schema', async () => {
    const home = mkdtempSync(join(tmpdir(), 'morphism-api-test-'));
    homes.push(home);
    process.env.MORPHISM_HOME = home;
    migrateDatabase();

    const app = await buildApp();
    const response = await app.inject({ method: 'GET', url: '/health' });
    await app.close();

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      status: 'ok',
      service: 'api',
      database: 'ready',
      version: '0.1.0',
    });
  });
```

Replace it with:

```typescript
  it('reports database health via Supabase connectivity', async () => {
    const app = await buildApp();
    const response = await app.inject({ method: 'GET', url: '/health' });
    await app.close();

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      status: 'ok',
      service: 'api',
      database: 'ready',
      version: '0.1.0',
    });
  });
```

- [ ] **Step 2: Remove the stale SQLite migration test**

In `apps/api/src/app.test.ts`, find and delete the entire test block (around lines 294-315):

```typescript
  it('migrates a stale local database before routes use newly added tables', async () => {
    const home = mkdtempSync(join(tmpdir(), 'morphism-api-stale-database-'));
    homes.push(home);
    process.env.MORPHISM_HOME = home;
    migrateDatabase();

    const stale = openDatabase();
    stale.sqlite.exec("DROP TABLE ai_analysis_tasks; UPDATE system_state SET value='0008' WHERE key='schema_version';");
    stale.sqlite.close();

    const app = await buildApp();
    const migrated = openDatabase();
    expect(
      migrated.sqlite
        .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='ai_analysis_tasks'")
        .get(),
    ).toEqual({ name: 'ai_analysis_tasks' });
    expect(
      migrated.sqlite.prepare("SELECT value FROM system_state WHERE key='schema_version'").get(),
    ).toEqual({ value: '0010' });
    migrated.sqlite.close();
    await app.close();
  });
```

- [ ] **Step 3: Remove unused openDatabase call from the personal-mode test**

In `apps/api/src/app.test.ts`, find the personal-mode test (around line 1400). It has this line:

```typescript
    migrateDatabase();
    const { sqlite } = openDatabase();
```

The `sqlite` variable is never used in this test — all inserts use `queryRun`. Replace those two lines with just:

```typescript
    migrateDatabase();
```

- [ ] **Step 4: Remove openDatabase from the test imports**

In `apps/api/src/app.test.ts`, find the import block from `@morphism/database` (around lines 11-25):

```typescript
import {
  attachSourceToDraft,
  createAdapter,
  createProject,
  createSourceArtifact,
  getContractVersion,
  migrateDatabase,
  openDatabase,
  publishContractVersion,
  queryRun,
} from '@morphism/database';
```

Remove `openDatabase,` from the import. The result:

```typescript
import {
  attachSourceToDraft,
  createAdapter,
  createProject,
  createSourceArtifact,
  getContractVersion,
  migrateDatabase,
  publishContractVersion,
  queryRun,
} from '@morphism/database';
```

- [ ] **Step 5: Run tests to verify they fail (health test will fail after app.ts change, but first confirm current state)**

Run: `pnpm --filter @morphism/api test -- --run`
Expected: All tests PASS currently (the health test still works because `migrateDatabase()` creates SQLite schema and health reads from it)

- [ ] **Step 6: Replace imports in app.ts**

In `apps/api/src/app.ts`, replace the import from `@morphism/database`:

```typescript
import {
  cleanupExpiredRuntimeTempInputs,
  cleanupIntegrationDeletionQuarantine,
  failUnfinishedAIAnalysisTasksOnRestart,
  migrateDatabase,
  openDatabase,
} from '@morphism/database';
```

With:

```typescript
import {
  cleanupExpiredRuntimeTempInputs,
  cleanupIntegrationDeletionQuarantine,
  failUnfinishedAIAnalysisTasksOnRestart,
  queryGet,
} from '@morphism/database';
```

- [ ] **Step 7: Replace migrateDatabase() startup call with Supabase connectivity check**

In `apps/api/src/app.ts`, find the startup section in `buildApp()`:

```typescript
  // The API may be restarted by the dev watcher after database code changes,
  // without re-running the top-level dev command that normally migrates first.
  migrateDatabase();
  // Session-only BYOK credentials cannot survive a process restart. Make any
  // interrupted task explicit instead of leaving it apparently in progress.
  await failUnfinishedAIAnalysisTasksOnRestart();
```

Replace `migrateDatabase();` with a Supabase connectivity check:

```typescript
  // Verify Supabase connectivity before accepting requests. The schema is
  // managed by Supabase migrations (supabase/migrations/*.sql), not by this
  // process. If the schema is not initialized, fail fast with a clear message.
  const schemaRow = await queryGet(
    "SELECT value FROM system_state WHERE key = 'schema_version'",
  ) as { value: string } | undefined;
  if (!schemaRow) {
    throw new Error(
      'Supabase schema not initialized — run `supabase db push` or apply migrations before starting the API.',
    );
  }
  // Session-only BYOK credentials cannot survive a process restart. Make any
  // interrupted task explicit instead of leaving it apparently in progress.
  await failUnfinishedAIAnalysisTasksOnRestart();
```

- [ ] **Step 8: Replace the /health endpoint SQLite query with Supabase**

In `apps/api/src/app.ts`, find the `/health` route handler:

```typescript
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
```

Replace with:

```typescript
    async (): Promise<HealthStatus> => {
      const row = await queryGet(
        'SELECT value FROM system_state WHERE key = ?',
        ['schema_version'],
      ) as { value: string } | undefined;
      return {
        status: row ? 'ok' : 'degraded',
        service: 'api',
        database: row ? 'ready' : 'unavailable',
        version: '0.1.0',
        timestamp: new Date().toISOString(),
      };
    },
```

- [ ] **Step 9: Run tests to verify they pass**

Run: `pnpm --filter @morphism/api test -- --run`
Expected: ALL tests PASS, including the updated health test. The stale migration test is gone. The personal-mode test no longer references `openDatabase`.

- [ ] **Step 10: Run typecheck**

Run: `pnpm --filter @morphism/api typecheck`
Expected: No errors

- [ ] **Step 11: Commit**

```bash
git add apps/api/src/app.ts apps/api/src/app.test.ts
git commit -m "fix: replace SQLite startup and health check with Supabase

Co-authored-by: CommandCodeBot <noreply@commandcode.ai>"
```

---

### Task 2: Migrate seed.ts to Supabase

**Files:**
- Modify: `scripts/seed.ts`

**Interfaces:**
- Consumes: `queryGet(sql: string, params?: unknown[]) => Promise<any | undefined>`, `queryRun(sql: string, params?: unknown[]) => Promise<{ changes: number }>` from `@morphism/database`
- Produces: `pnpm seed` now inserts sample data into Supabase instead of local SQLite

- [ ] **Step 1: Rewrite seed.ts to use Supabase query functions**

Replace the entire contents of `scripts/seed.ts` with:

```typescript
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

import { generateCanonicalWorkbook } from '../examples/supplier-catalogue/generate.js';
import { queryGet, queryRun } from '../packages/database/src/index.js';
import { parseSource } from '../packages/parsers/src/index.js';
import { profileDataset } from '../packages/profiler/src/index.js';
import { importJsonSchema } from '../packages/schema/src/index.js';

async function seed() {
  const exists = await queryGet("SELECT id FROM projects WHERE id='prj_sample'");
  if (exists && process.env.MORPHISM_FORCE_SEED !== '1') {
    console.log('Morphism sample project already present');
    return;
  }

  const workbook = await generateCanonicalWorkbook();
  const parsed = await parseSource(workbook, {
    fileName: 'supplier_catalogue_v1.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    selectedSheet: 'Products',
  });
  const profile = profileDataset(parsed);

  if (exists) {
    await queryRun(
      "UPDATE source_artifacts SET profile_json=?,row_count=?,field_count=? WHERE id='src_sample'",
      [JSON.stringify(profile), profile.rowCount, profile.fieldCount],
    );
    console.log('Refreshed canonical sample profile');
    return;
  }

  const targetSchema = JSON.parse(
    readFileSync(
      new URL('../examples/supplier-catalogue/marketplace-product.schema.json', import.meta.url),
      'utf8',
    ),
  ) as Record<string, unknown>;
  importJsonSchema(targetSchema);

  const createdAt = new Date().toISOString();
  const sourceChecksum = `sha256:${createHash('sha256').update(workbook).digest('hex')}`;
  const schemaJson = JSON.stringify(targetSchema);
  const targetChecksum = `sha256:${createHash('sha256').update(schemaJson).digest('hex')}`;

  await queryRun(
    "INSERT INTO projects(id,organisation_id,name,description,partner_name,status,created_by,created_at,updated_at) VALUES ('prj_sample','org_local','Acme supplier catalogue','Canonical local-first V1 workflow','Acme Supplies','active','usr_local',?,?) ON CONFLICT(id) DO NOTHING",
    [createdAt, createdAt],
  );
  await queryRun(
    "INSERT INTO adapters(id,project_id,name,description,active_draft_version_id,created_at,updated_at) VALUES ('adp_sample','prj_sample','Product catalogue','38 source fields into the marketplace product contract','ctv_sample',?,?) ON CONFLICT(id) DO NOTHING",
    [createdAt, createdAt],
  );
  await queryRun(
    "INSERT INTO source_artifacts(id,adapter_id,filename,format,checksum,size_bytes,row_count,field_count,selected_sheet,retention_mode,profile_json,status,created_by,created_at) VALUES ('src_sample','adp_sample','supplier_catalogue_v1.xlsx','xlsx',?,?,?,?, 'Products','sample_generated',?,'ready','usr_local',?) ON CONFLICT(id) DO NOTHING",
    [sourceChecksum, workbook.length, profile.rowCount, profile.fieldCount, JSON.stringify(profile), createdAt],
  );
  await queryRun(
    "INSERT INTO target_schemas(id,organisation_id,name,version,schema_json,checksum,created_by,created_at) VALUES ('tgt_sample','org_local','Marketplace Product',1,?,?,'usr_local',?) ON CONFLICT(id) DO NOTHING",
    [schemaJson, targetChecksum, createdAt],
  );
  await queryRun(
    "INSERT INTO contract_versions(id,adapter_id,status,contract_json,source_artifact_id,target_schema_id,created_by,created_at) VALUES ('ctv_sample','adp_sample','draft',?,'src_sample','tgt_sample','usr_local',?) ON CONFLICT(id) DO NOTHING",
    [
      JSON.stringify({
        spec: 'morphism.contract.v1',
        metadata: { name: 'acme-supplier-catalogue', version: '0.1.0', status: 'draft' },
      }),
      createdAt,
    ],
  );

  console.log(`Seeded canonical sample: ${profile.rowCount} rows × ${profile.fieldCount} fields`);
}

void seed().catch((error) => {
  console.error('Seed failed:', error);
  process.exitCode = 1;
});
```

- [ ] **Step 2: Run the seed script to verify it works**

Run: `pnpm seed`
Expected: Output "Seeded canonical sample: N rows × N fields" (or "already present" if run twice). No errors.

- [ ] **Step 3: Verify seed data exists in Supabase**

Run: `pnpm --filter @morphism/api test -- --run -t "reports database health"`
Expected: PASS (the health test connects to Supabase which now has seed data)

- [ ] **Step 4: Commit**

```bash
git add scripts/seed.ts
git commit -m "fix: migrate seed script from SQLite to Supabase query functions

Co-authored-by: CommandCodeBot <noreply@commandcode.ai>"
```

---

### Task 3: Migrate migrate.ts to verify Supabase connectivity

**Files:**
- Modify: `packages/database/src/migrate.ts`

**Interfaces:**
- Consumes: `queryGet(sql: string, params?: unknown[]) => Promise<any | undefined>` from `./client.js`
- Produces: `pnpm migrate` now verifies Supabase connectivity and schema version instead of creating a local SQLite file

- [ ] **Step 1: Replace migrate.ts with Supabase connectivity check**

Replace the entire contents of `packages/database/src/migrate.ts` with:

```typescript
import { queryGet } from './client.js';

const row = await queryGet("SELECT value FROM system_state WHERE key = 'schema_version'") as
  | { value: string }
  | undefined;

if (!row) {
  console.error(
    'Supabase schema not initialized. Run `supabase db push` or apply migrations from supabase/migrations/ before starting the application.',
  );
  process.exitCode = 1;
} else {
  console.log(`Morphism database ready (schema version: ${row.value})`);
}
```

- [ ] **Step 2: Run the migrate script to verify it works**

Run: `pnpm migrate`
Expected: Output "Morphism database ready (schema version: 0010)". No errors.

- [ ] **Step 3: Commit**

```bash
git add packages/database/src/migrate.ts
git commit -m "fix: migrate CLI script verifies Supabase connectivity instead of SQLite

Co-authored-by: CommandCodeBot <noreply@commandcode.ai>"
```

---

### Task 4: Remove dead openDatabase imports

**Files:**
- Modify: `packages/database/src/repositories.ts`
- Modify: `packages/database/src/integrations.ts`
- Modify: `packages/database/src/temp-cleanup.ts`

**Interfaces:**
- No interface changes — these imports are unused dead code

- [ ] **Step 1: Remove dead import from repositories.ts**

In `packages/database/src/repositories.ts`, find line 6:

```typescript
import { openDatabase } from './index.js';
```

Delete this entire line. The `openDatabase` function is never called in this file — all queries use `queryAll`/`queryGet`/`queryRun` imported from `./client.js` on line 2.

- [ ] **Step 2: Remove dead import from integrations.ts**

In `packages/database/src/integrations.ts`, find line 9:

```typescript
import { morphismHome, openDatabase } from './index.js';
```

Replace with:

```typescript
import { morphismHome } from './index.js';
```

The `morphismHome` function IS used (lines 1387, 1388, 1437, 1438) but `openDatabase` is never called.

- [ ] **Step 3: Remove dead import from temp-cleanup.ts**

In `packages/database/src/temp-cleanup.ts`, find line 6:

```typescript
import { morphismHome, openDatabase } from './index.js';
```

Replace with:

```typescript
import { morphismHome } from './index.js';
```

The `morphismHome` function IS used (line 14) but `openDatabase` is never called.

- [ ] **Step 4: Run typecheck to verify no breakage**

Run: `pnpm --filter @morphism/database typecheck`
Expected: No errors

- [ ] **Step 5: Run database package tests**

Run: `pnpm --filter @morphism/database test`
Expected: All tests PASS (the `migrations.test.ts` tests still use `migrateDatabase`/`openDatabase` imported directly from `./index.js`, not from the files we changed)

- [ ] **Step 6: Run API tests to verify no breakage**

Run: `pnpm --filter @morphism/api test -- --run`
Expected: All tests PASS

- [ ] **Step 7: Commit**

```bash
git add packages/database/src/repositories.ts packages/database/src/integrations.ts packages/database/src/temp-cleanup.ts
git commit -m "refactor: remove dead openDatabase imports from repository layer

Co-authored-by: CommandCodeBot <noreply@commandcode.ai>"
```

---

### Task 5: Create .env.example

**Files:**
- Create: `.env.example`

- [ ] **Step 1: Create the .env.example file**

Create `.env.example` at the repository root with this content:

```
# Supabase project URL (found in Supabase Dashboard > Project Settings > API)
SUPABASE_URL=https://your-project.supabase.co

# Supabase service-role key (bypasses RLS — keep secret, never expose to browser)
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key

# AES-256-GCM master key for encrypting provider secrets and retained files (64 hex chars)
MORPHISM_MASTER_KEY=your-64-char-hex-key
```

- [ ] **Step 2: Verify .gitignore allows it**

Run: `git check-ignore .env.example`
Expected: No output (file is NOT ignored — `.gitignore` has `!.env.example` exception)

- [ ] **Step 3: Commit**

```bash
git add .env.example
git commit -m "docs: add .env.example template for required environment variables

Co-authored-by: CommandCodeBot <noreply@commandcode.ai>"
```

---

### Task 6: Run the app end-to-end and verify

**Files:**
- None (verification only)

- [ ] **Step 1: Run full typecheck**

Run: `pnpm typecheck`
Expected: No errors across all packages

- [ ] **Step 2: Run full test suite**

Run: `pnpm test`
Expected: All tests PASS across all packages

- [ ] **Step 3: Start the development server**

Run: `pnpm dev`
Expected: 
- `pnpm migrate` prints "Morphism database ready (schema version: 0010)"
- `pnpm seed` prints "Seeded canonical sample: N rows × N fields" (or "already present")
- Turbo starts the web (port 3000), API (port 4100), and worker processes
- No SQLite-related errors in output

- [ ] **Step 4: Verify the API health endpoint**

In a new terminal, run: `curl http://127.0.0.1:4100/health`
Expected: JSON response with `"status":"ok"` and `"database":"ready"`

- [ ] **Step 5: Verify the frontend loads**

Open `http://localhost:3000` in a browser.
Expected: The Morphism UI loads without errors. Navigate to integrations/projects to verify data flows from Supabase through the API to the frontend.

- [ ] **Step 6: Verify the API can serve data from Supabase**

Run: `curl http://127.0.0.1:4100/api/v1/projects`
Expected: JSON array containing the seeded sample project (or empty array if no auth — check if the response is a 401 which is also valid, confirming the API is running and checking sessions via Supabase)

- [ ] **Step 7: Stop the dev server**

Stop the `pnpm dev` process (Ctrl+C).
Expected: All processes (web, API, worker) shut down cleanly.

- [ ] **Step 8: Final commit if any files changed during verification**

If verification surfaced any fixes, commit them. Otherwise, no action needed.
