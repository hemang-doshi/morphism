# Implementation status

Last updated: 2026-07-10

## Current position

Milestones 0 and 1 are complete. Milestone 2 — Parsing and profiling is next.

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

## Current work

- Begin safe CSV, TSV, XLSX, JSON, and NDJSON parsing; streaming profiler; sampling; privacy classification; secret detection; and malicious fixtures.

## Remaining milestones

1. Projects, source, and target UI.
2. Mapping Studio and deterministic suggestions.
3. BYOK AI control plane.
4. Preview, validation, reconciliation, and tests.
5. Versions, approvals, audit, and drift.
6. Execution, compiler, export, and CLI.
7. Hardening and release.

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

## Requirement coverage

See [`requirement-traceability.md`](requirement-traceability.md). Coverage begins as `planned` and changes only when implementation and verification evidence exist.
