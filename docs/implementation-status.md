# Implementation status

Last updated: 2026-07-10

## Current position

Milestones 0–2 are complete. Milestone 3 — Projects, source, and target UI is next.

## Completed

- PRD and approved milestone plan reviewed.
- pnpm/Turborepo TypeScript workspace established.
- Next.js web, Fastify API, SQLite/Drizzle persistence package, and persistent worker created.
- Local `.morphism/` storage layout and initial transactional-safe idempotent migration created.
- Versioned OpenAPI-capable API foundation, redacted logging, trace IDs, and health endpoint created.
- Designed light/dark landing page and empty project workspace created.
- Documentation, ADR, threat-model, traceability, and CI baselines created.
- Dependency versions resolved and locked; Node 26 local runtime and Node 24 CI target supported.
- Explicit persisted theme control and application icon verified without browser console errors.
- Portable `morphism.contract.v1` TypeScript types, strict Zod parser, YAML/JSON serializers, and JSON Schema exporter implemented.
- All 30 V1 deterministic transformation operations implemented as a bounded typed AST runtime.
- Exact decimal/currency arithmetic, deterministic date/timezone parsing, fixed unit conversion, safe regex subset, and typed failures implemented.
- All V1 validation rule types, sensitive-value masking, row partition/quarantine primitive, and exact reconciliation checks implemented.
- CLI skeleton implements init, contract validation/schema, JSON execution, contract tests, doctor, JSON output, and deterministic exit codes.
- Hand-authored canonical contract and golden JSON fixtures execute end to end through the CLI core.
- Contract, transformation, CLI, and architecture reference documentation added; ADR-0002 accepted.
- Bounded CSV, TSV, XLSX, JSON, and NDJSON parsers implemented with extension/MIME/magic validation and typed errors.
- CSV/TSV delimiter and UTF detection, header/preamble detection, malformed-row reporting, duplicate/blank header rejection, quoted-newline parsing, and arbitrary-chunk streaming implemented.
- XLSX lazy archive inspection, macro/expansion rejection, hidden-sheet inventory, selected-sheet streaming, and cached formula-value reads implemented.
- Source profiler implements types, null/unique statistics, min/max/median, common values, patterns, enum/identifier candidates, locale/timezone hints, semantic failures, outliers, PII/secret classifications, masked samples, and reviewed overrides.
- Filename normalization, spreadsheet-formula neutralization, secret/PII scanning, and authenticated AES-256-GCM retained-byte encryption implemented.
- CLI `profile` command and deterministic canonical XLSX fixture generator implemented.
- ADR-0003 and source security/privacy documentation added.

## Current work

- Begin local project/adapter persistence, source upload/profile jobs and screens, target JSON Schema import/sample inference/visual builder, retention controls, and canonical sample seeding.

## Remaining milestones

1. Mapping Studio and deterministic suggestions.
2. BYOK AI control plane.
3. Preview, validation, reconciliation, and tests.
4. Versions, approvals, audit, and drift.
5. Execution, compiler, export, and CLI.
6. Hardening and release.

## Blockers

None.

## Verification evidence

Milestone 0 evidence (2026-07-10):

- `pnpm install` completed and produced `pnpm-lock.yaml`.
- `pnpm migrate` completed twice against an idempotent migration.
- `pnpm lint`: 5/5 package tasks passed.
- `pnpm typecheck`: 5/5 package tasks passed under strict TypeScript.
- `pnpm test`: database migration test and two API contract tests passed; packages without behavior correctly reported no tests at this milestone.
- `pnpm build`: API, worker, domain, database, and Next.js production builds passed.
- `pnpm dev`: Next.js on `127.0.0.1:3000`, Fastify on `127.0.0.1:4100`, worker concurrency 1, migration, and local storage started together.
- Live `/health` returned API/database `ok/ready`; versioned OpenAPI document returned successfully.
- Playwright CLI inspected landing and empty dashboard populated/empty foundation states at 1200×717 in light and dark themes. Semantic snapshots showed labelled navigation and theme controls. Final console inspection: zero errors and zero warnings.
- Browser evidence was captured locally under ignored `output/playwright/`.

Milestone 1 evidence (2026-07-10):

- `pnpm lint`: 10/10 package tasks passed.
- `pnpm typecheck`: 10/10 package tasks passed under strict TypeScript.
- `pnpm test`: 15 source tests passed across contract, transform, validation, reconciliation, CLI, API, and database packages; transformation properties ran through fast-check.
- `pnpm build`: 10/10 package/application builds passed.
- Contract YAML→JSON→YAML round-trip, duplicate-key rejection, unsupported-operation rejection, and draft-2020-12 JSON Schema export passed.
- Runtime tests exercised all 30 V1 operations plus timezone conversion, exact `0.1 + 0.2`, localized currency, impossible dates, lookup rejection, unsafe regex rejection, and operation-budget exhaustion.
- CLI executed `examples/supplier-catalogue/contract.yaml` against `core.input.json`; 2 accepted, 0 rejected, 0 validation issues, reconciliation passed, and output semantically matched `core.expected.json`.
- Deterministic rerun returned structurally equal execution results.
- `pnpm audit --prod`: no known vulnerabilities after a workspace override to patched PostCSS; Next.js production build re-verified with the override.

Milestone 2 evidence (2026-07-10):

- `pnpm lint`: root scripts plus 13/13 package tasks passed.
- `pnpm typecheck`: 13/13 package tasks plus benchmark/sample scripts passed under strict TypeScript.
- `pnpm test`: 26 tests passed, including 100 generated CSV fuzz runs, arbitrary one-character stream chunks, XLSX hidden-sheet/cached-formula behavior, deep JSON, malformed input, masking, formula injection, traversal names, and AES-GCM tamper detection.
- `pnpm build`: 13/13 package/application builds passed.
- 100,000-row × 50-column CSV (24,943,250 bytes): final parse-plus-profile gate completed in 8,841 ms at 559 MB heap with the 10-second threshold enforced.
- Canonical 20,000-row × 38-column XLSX (4,195,083 bytes): final streaming parse-plus-profile gate completed in 2,061 ms at 313 MB heap, exposed one hidden sheet, identified five sensitive fields, and reported two semantic failing rows plus one outlier row.
- The original ExcelJS in-memory path measured ~239,661 ms and was rejected; ADR-0003 records the evidence-driven streaming replacement.
- `pnpm morphism profile ... --json` returned a complete profile through the public CLI path.
- `pnpm audit --prod`: no known vulnerabilities after patched PostCSS and UUID workspace overrides; parser and XLSX tests passed with overrides.

## Requirement coverage

See [`requirement-traceability.md`](requirement-traceability.md). Coverage begins as `planned` and changes only when implementation and verification evidence exist.
