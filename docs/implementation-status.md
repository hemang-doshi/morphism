# Implementation status

Last updated: 2026-07-14

## Current position

The deterministic V1 baseline through milestone 8 remains implemented. The Production UI/UX Revamp is implemented in the isolated `codex/morphism-ui-revamp` worktree and is in final handoff. The final repository `pnpm check`, web UI suite, audit, bundle, performance, responsive, accessibility, and visual gates passed. Security-contract finalization, focused commits, and the pull request remain pending.

## UI revamp implementation snapshot

### Implemented

- Public product vocabulary is Integration with `integrationId === adapter.id`; Project remains an optional Collection filter and the existing database/compiler model is preserved.
- Primary navigation is Integrations, Connections, Activity, and Settings. Integration-local navigation is Overview, Decisions, Canvas, Tests, Context & Rules, Versions, and Export.
- First-use routing requires a currently usable, verified BYOK provider revision and then continues directly into recoverable Integration creation.
- Provider connection tests, intent interpretation, and rule interpretation use explicit server-generated external-call previews. Confirmation tokens are short-lived, single-use, actor/Integration/provider-revision/fingerprint bound, and audited.
- Creation persists the goal, interpreted endpoint descriptors, selected source/target artifacts, optional context rules, current step, and completion state.
- Source acquisition uses the existing CSV/TSV/XLSX/JSON/NDJSON profiling pipeline; pasted representative source JSON goes through the same multipart/worker pipeline. Destination acquisition retains JSON Schema, representative JSON, and the visual builder.
- Persistent Integration build reuses AI analysis tasks, exact Privacy Preview fingerprints, strict provider response validation, draft checksum conflicts, metadata-only provenance, and local verification.
- Unique, compatible, lossless direct deterministic identity/rename mappings with no ambiguity, sensitive-field concern, assumption, risk, or AI contribution are auto-approved; semantic and AI-derived proposals remain reviewable.
- The default workspace is an exception-first decision queue plus focused inspector. Decision resolutions write through to active mappings or clarifications and reject stale checksums with a recoverable `409` payload.
- The optional Canvas is read-only, dynamically imports React Flow only on its route, and includes a complete semantic relationship table.
- Safe deterministic tests are persisted by contract-version ID/checksum. GET is read-only; POST runs the local test bench. No local file execution is labeled live verification.
- Natural-language rules are revisioned, secret-screened, externally confirmed, constrained to existing closed transform/validation schemas and known fields, and snapshotted with immutable versions.
- Versions delegate to existing personal/team approval and publication gates. Export compiles the existing TypeScript package, exposes a normalized checksummed manifest, streams a ZIP, audits the download, and removes temporary output.
- Activity consolidates executions, verification, AI metadata, and hash-chained audit events. Execution detail retains cancel, failed-row rerun, checksums, artifact download, expiry, and deletion.
- Connections exposes real local file/schema methods and explicitly marks OpenAPI, Postman, documentation crawling, databases, business APIs, live verification, and GitHub pull requests unavailable.
- Settings retains provider management, Privacy and AI-history deletion, theme/density, workspace roles/raw-data access/approval policy, portability, and support bundles.
- Additive migration `0010` creates Integration metadata, creation drafts, rules, immutable rule snapshots, and checksum-bound verification runs; it backfills existing adapters without renaming legacy tables.
- Browser presenters strip filesystem paths and enforce raw-data redaction. Sensitive common values are masked during profiling. Default project/package exports are sanitized; value-bearing export requires raw-data permission.
- Draft-only hard deletion is transactionally blocked by published versions, executions, or active AI work and uses tombstone-based file cleanup with startup reconciliation.
- Semantic tokens, light/dark/system theme, comfortable/compact density, pre-paint preference bootstrap, Radix-backed owned primitives, Motion reduced-motion handling, skip navigation, loading/error/not-found boundaries, and mobile navigation are implemented.
- The Precision Ledger and Compiler Atlas design-lab code was removed after selecting Morphism Precision Compiler; the scored decision record remains in documentation.

### Honest capability limits

- GitHub product integration and business API/database connectors do not exist. The production completion path is package download.
- Production live verification routes are not registered. A test-only browser fixture exercises staging/production confirmation UI without changing production capabilities.
- Session-only BYOK credentials require re-entry after API restart.
- `/privacy` and `/settings/team` currently render compatibility aliases of Settings surfaces instead of issuing HTTP redirects. Some legacy redirects land on Integration Overview rather than a contextual source/setup panel.

### Verification state

- Focused API privacy/authorization coverage for restricted clarifications, decision success/conflict responses, version presentation, and raw-authorized behavior has passed during implementation.
- Final `pnpm check` passed; the web UI suite passed 192/192 and `pnpm audit --prod` reported no vulnerabilities.
- The full E2E matrix passed 214/214, accessibility passed 38/38 with zero serious/critical violations, visual passed 114/114 with zero diffs, responsive passed 30/30, and performance passed 3/3.
- Those full browser matrices ran before the last narrow cache/prefetch-only fix. The final fresh real-API and navigation smoke passed 3/3 afterward with zero client errors; the full matrices were not rerun after that narrow fix.
- Decisions measured 284,838 bytes gzip with 17,395 bytes gzip CSS. Canvas measured 281,612 bytes gzip plus route-lazy React Flow at 57,855 bytes JavaScript and 2,649 bytes CSS.

## Baseline milestones 0–8 completed before the revamp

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
- Local organisations, users, projects, adapters, source artifacts, reusable target schemas, contract drafts, jobs, and hash-chained audit events are persisted in SQLite.
- Project create/list/rename/archive/restore/explicit-delete flows and multi-adapter project workspaces are available through the API and designed UI.
- Multipart source uploads queue worker profiling jobs; default temporary raw bytes are removed after profiling, while opt-in retention is gated on an AES-GCM master key.
- Source profiles expose searchable quality/privacy views, masked samples, field statistics, and audited reviewed type, description, sensitivity, and never-share overrides.
- Target schemas can be defined from JSON Schema, representative JSON, or a synchronized visual builder; nested objects, constraints, local references, schema versioning, and explicit V1 array rejection are implemented.
- A deterministic canonical project with a 20,000-row × 38-field profile and 31-leaf target schema is seeded idempotently on local startup.
- Evidence-weighted deterministic matching combines normalized names, abbreviations, semantic pairs, type/pattern/domain compatibility, and target-scoped approved memory.
- The signature three-column Mapping Studio provides independently virtualized source/target lists, accessible SVG connector cards, search, coverage and issue rails, manual one-to-many/many-to-one mapping, validated AST editing, mapping states, approvals, locks, ignore reasons, and debounced local autosave.
- Undo/redo, reversible/lossy indicators, deterministic confidence evidence, and organisation/target-schema-scoped mapping memory with aliases and approved transformations are implemented.
- Mapping contract states and suggestion provenance are now portable contract fields; ADR-0004 records the evidence and memory model.
- Direct OpenAI, Anthropic, Gemini, Mistral, and OpenAI-compatible provider adapters are isolated in `@morphism/provider-sdk` with strict structured output, known-field and closed-AST validation, explicit time/token limits, and no automatic fallback.
- Provider secrets are write-only to the browser and support memory-only sessions, environment variables, or domain-separated AES-256-GCM persistence gated by `MORPHISM_MASTER_KEY`.
- The exact Privacy Preview masks every default sample, excludes detected secrets plus restricted/never-shareable fields, supports per-field/per-sample removal, estimates tokens and configured cost, and requires a fresh context fingerprint before send.
- AI proposals combine deterministic evidence with a model signal capped at 20%, remain unapproved, and enter the mapping draft only through a separate user action.
- AI provider settings, fixed-data connection tests, provenance/call metadata, independently deletable AI history, and the Privacy Console are available in the local UI; ADR-0005 records the trust boundary.
- Profiles now retain at most 1,000 privacy-masked derived preview rows selected from representative, failing, outlier, rare-enum, missing-identifier, and duplicate-identifier evidence.
- The shared deterministic quality pipeline produces partial target previews, field lineage, actionable issues, target-schema and custom validation, explicit quarantine/reject/fail-job policies, and exact reconciliation.
- The Preview workbench provides bounded pagination, sample-kind and rule filtering, source/target comparison, lineage, issue evidence, and a golden-baseline comparison.
- Validation and reconciliation builders persist draft rules, severity, failure policy, row-count checks, aggregates, uniqueness/null checks, and tolerances with audit events.
- The Test Bench gates required mapping completeness, schema/custom validation, reconciliation, deterministic reruns, and golden outputs; expected-output changes require the exact `ACCEPT EXPECTED OUTPUT` action.
- Deterministic edge-case generation covers missing required fields, minimum violations, unknown enums, and malformed unit/date transformations as review-only fixtures; ADR-0006 records the bounded sample and shared-pipeline decision.
- Canonical JSON checksums, typed contract diffs, semantic-version recommendations, immutable published rows, addressable old versions, and separate post-publication drafts are implemented in the governance and database boundaries.
- Personal self-approval is visibly marked; opt-in team mode adds salted-scrypt local accounts, hashed-token sessions, owner/admin/mapper/reviewer/operator/viewer roles, independent raw-data access, one-reviewer and four-eyes policies, and server-side enforcement.
- Publication re-runs blocking tests, rejects unresolved required mappings and clarifications, requires current-checksum approval, confirms semantic impact, and retains inline quality fixtures plus version-scoped approved reconciliation exceptions.
- Clarifications support manual creation, standalone HTML/Markdown/JSON export, offline HTML answer export, validated answer import, complete evidence, and review-only suggestions.
- Manual drift reports likely rename, removed/added field, mapped type change, closed-enum addition, and null-rate shift; it creates a new draft without modifying the published version.
- The Review & Publish, Team & Roles, local Sign In, Versions/Diff, and Audit Timeline surfaces are implemented. Audit JSON/CSV export verifies the append-only hash chain; ADR-0007 records the governance boundary.
- Durable, cancellable, idempotent execution jobs run immutable published or visibly non-production draft contracts through the shared executor and produce JSON/NDJSON/CSV output, JSON/HTML reports, rejected input, optional lineage, checksums, counts, progress, and audit evidence.
- Execution artifacts have explicit expiry, automatic cleanup, failed-input retention, failed-row rerun, permission-gated downloads, and exact deletion with queue cleanup.
- Published contracts compile through esbuild into self-contained Node 24+ adapters with embedded contracts, runtime, types, fixtures, reports, provenance, tests, and GitHub Actions; independent-process parity matches internal execution.
- The CLI implements all PRD commands across five input formats plus project import/export. Portable project bundles preserve adapters, contracts, target schemas, and derived profiles while excluding raw files, provider keys, and AI history.
- Execution list/detail and Review launch/export surfaces are implemented; ADR-0008 records the shared executor and bundle boundary.

## Current work

- Collect hands-on product feedback from the published draft pull request.

## Remaining milestones

1. Retarget [pull request #2](https://github.com/hemang-doshi/morphism/pull/2) to `main` after `codex/fix-ai-mapping-analysis` lands.

## Blockers

No external implementation blocker is known. The canonical diff-focused security scan completed with full coverage and zero surviving reportable findings. The clean branch is published and the stacked draft pull request is open.

## Baseline verification evidence (2026-07-10–11)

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

Milestone 3 evidence (2026-07-10):

- `pnpm check`: lint, strict typecheck, 33 automated tests, and all 14 production package/application builds passed.
- Repository tests cover lifecycle/audit behavior and persisted reviewed source-field overrides; API tests cover project → adapter → target creation, normalized visual schemas, invalid-array errors, OpenAPI, and explicit-delete validation.
- Live browser journey created a project and adapter, uploaded `fixtures/upload-smoke.csv`, and observed the worker finish at 2 rows × 7 fields with zero parse failures.
- SQLite showed the source as `ready` with temporary retention and no encrypted path; `.morphism/temp` contained no uploaded raw file after profiling.
- Browser verification round-tripped representative JSON → visual fields → representative JSON → persisted JSON Schema version, then exercised source-field description/privacy controls.
- Playwright semantic and visual inspection covered canonical dashboard/project/setup/profile screens plus fresh upload states in light and dark themes; final console inspection returned zero errors.
- `pnpm audit --prod`: no known vulnerabilities.

Milestone 4 evidence (2026-07-10):

- `pnpm check`: lint, strict typecheck, 37 automated tests, and all 15 production package/application builds passed.
- Matcher tests cover semantic scoring, approved memory, alias-based AST field rewriting, and two identical 500×500 suggestion runs; the scale test completed in 1.6 seconds in the full gate.
- Repository tests verify target-scoped memory, aliases, and idempotent approval counting. API tests verify heuristic generation, strict mapping-schema persistence, and mandatory ignore reasons for identifier-like fields.
- Browser verification ran the canonical 38→31 matcher, observed all confidence states and evidence, manually replaced a suggestion with a two-source `coalesce`, and exercised undo and redo.
- Approving and locking decisions persisted transformations and aliases in mapping memory; a subsequent matcher run reused `product.sku` memory at 0.995 confidence.
- TanStack Virtual rendered only the visible/overscan rows in both independent field lists; accessible snapshots retained labelled listbox, option, connector, transformation, and status controls.
- Playwright visual inspection covered populated Mapping Studio in light and dark themes at 1440×1000; final console inspection returned zero errors and warnings.
- `pnpm audit --prod`: no known vulnerabilities.

Milestone 5 evidence (2026-07-10):

- `pnpm check`: lint, strict typecheck, 44 automated tests, and all 16 production package/application builds passed.
- Provider tests use AI SDK mock models for structured mapping and fixed connection responses; no paid provider call is made in CI or milestone verification.
- API acceptance verifies write-only session secrets, exact/fresh privacy fingerprints, default tokenized samples, secret and never-share exclusions, strict response processing, no automatic approval, unchanged draft state, and redacted call metadata.
- AES-256-GCM provider-key tests cover round-trip, tamper rejection, and a key domain distinct from retained source files.
- OpenAI-compatible endpoint tests reject credentialed URLs, non-HTTP schemes, non-local cleartext, and link-local targets; the fetch path rejects redirects.
- Playwright verified settings, ephemeral-key messaging, Privacy Console, exact raw JSON disclosure control, field removal, stale-send disabling, refreshed fingerprints, and masked samples in light/dark themes. Final browser console contained development info only, with zero errors or warnings.
- `pnpm audit --prod`: no known vulnerabilities.

Milestone 6 evidence (2026-07-10):

- `pnpm check`: lint, strict typecheck, 48 automated tests, and all 17 production package/application builds passed.
- Profiler tests verify the 1,000-row hard cap, representative and anomalous row selection, identifier heuristics, and sensitive-value masking before derived sample persistence.
- The canonical invalid fixture yields exactly 1 accepted and 6 invalid rows, covering missing SKU, negative price, impossible date, duplicate barcode, unknown enum, and malformed weight; quarantine, reject, and fail-job policies are all asserted.
- Exact reconciliation verifies input equals accepted plus invalid and the accepted price aggregate equals 10,000 minor units with absolute zero tolerance.
- Test Bench tests cover required mapping completeness, schema/custom validation, reconciliation, deterministic reruns, explicit golden acceptance, and review-only deterministic edge suggestions.
- API integration covers quality configuration, bounded preview, row lineage/issues, fixture generation, and phrase-gated expected-output acceptance.
- Playwright inspected preview and Test Bench at 1440×1000 in light and dark themes, including paging/filter controls, masked email/phone/address tokens, partial targets, rule distribution, and reconciliation. Final console inspection returned zero errors and warnings.
- `pnpm audit --prod`: no known vulnerabilities.

Milestone 7 evidence (2026-07-10):

- `pnpm check`: lint, strict typecheck, 54 automated tests, and all 18 production package/application builds passed.
- Governance tests verify stable canonical checksums, typed diff classification, patch/minor/major recommendation, all six canonical drift categories, offline HTML/Markdown/JSON packets, and answer-schema validation.
- API acceptance completes mapper request → independent reviewer approval → owner publication, denies mapper provider/publication access, denies a raw-restricted reviewer source access, and verifies the append-only chain.
- A separate API acceptance self-approves and publishes `1.0.0` in personal mode with the self-approval marker, approved version-scoped reconciliation exception, immutable checksum, and exception-free next draft.
- `pnpm verify:drift` generated and profiled 5,000-row V1/V2 XLSX workbooks and reported `item_code` → `product_code`, `BACKORDER`, removed `tax_rate`, added `country_of_origin`, embedded-unit weight strings, and barcode null rate 0% → 50%; all mapped breaking changes blocked.
- Clarification API acceptance exported a standalone HTML packet, imported typed author/timestamp evidence, and returned suggestions with `automaticallyApplied: false`.
- Playwright inspected Review & Publish in light/dark, Team & Roles, and a 22-event Audit Timeline with a valid chain at 1440×1000. Final console inspection returned zero errors and warnings.
- `pnpm audit --prod`: no known vulnerabilities.

Milestone 8 evidence (2026-07-11):

- `pnpm check`: lint, strict typecheck, 56 automated tests, and all 20 production package/application builds passed.
- Shared executor tests cover approved-only mappings, deterministic rerun, quarantine, exact reconciliation, output checksums, lineage, and spreadsheet-formula-neutralized CSV.
- Compiler parity runs the generated `dist/adapter.mjs` in an independent Node process and compares its output with internal execution. Compilation is independent of the caller working directory.
- API integration uploads a production fixture, verifies idempotent queue reuse, runs the persistent worker, checks 2 accepted/0 rejected rows, downloads semantically exact output, and exports the published adapter.
- Database tests round-trip a portable project bundle and verify its privacy manifest excludes raw files, provider keys, and AI history.
- CLI smoke produced the same canonical output checksum as worker execution with 2 accepted, 0 rejected, and 0 validation issues; migrations remained idempotent across consecutive runs.
- Playwright inspected empty/populated execution states, a completed production detail, and Review launch/export controls in light/dark themes. Accessibility snapshots retained labelled controls; final console inspection returned zero errors and warnings.
- `pnpm audit --prod`: no known vulnerabilities.

## Requirement coverage

See [`requirement-traceability.md`](requirement-traceability.md). Coverage begins as `planned` and changes only when implementation and verification evidence exist.
