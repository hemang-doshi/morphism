# Requirement traceability

This document is the verification index for `MORPHISM_PRODUCT_SPEC_v0.1.md` and the executable UI revamp specification in [`MORPHISM_SOL_ULTRA_UI_REVAMP_MASTER_SPEC.md`](MORPHISM_SOL_ULTRA_UI_REVAMP_HANDOFF/MORPHISM_SOL_ULTRA_UI_REVAMP_MASTER_SPEC.md). The revamp specification and approved brand pack override interface vocabulary and information architecture; the original PRD and repository remain authoritative for compiler, execution, versioning, privacy, and data-integrity behavior. A row is not marked verified on architectural intent alone.

## Production UI/UX revamp traceability

| Revamp requirement | Implementation evidence | Verification evidence | Status |
|---|---|---|---|
| Canonical research, component gate, design lab, selected direction | `docs/design-research/*`; selected Morphism Precision Compiler scorecard; rejected lab code removed | Source register, component ledger, route parity ledger, screen-state matrix, final evidence report | Verified |
| Public Integration identity without destructive model rename | `@morphism/domain` Integration schemas; Integration service/routes; `integrationId === adapter.id`; default Collection in `system_state` | Domain/API/database tests; final `pnpm check` | Verified |
| Primary IA: Integrations, Connections, Activity, Settings | Workspace route group, product shell, primary navigation, Integration-local navigation | Shell interaction tests, screen catalog, full browser matrix and final navigation smoke | Verified |
| First-use mandatory verified BYOK onboarding | Provider revision fingerprint, fixed call preview/confirmation, onboarding status/next route, onboarding UI | Provider/API/component tests; full browser matrix and final real-API smoke | Verified |
| Recoverable intent → confirm → source → destination → optional context/rules → build | `integration_creation_drafts`; creation route group; real source/target APIs; persistent AI task build | Creation/component/API tests and full browser matrix | Verified |
| Honest acquisition capability registry | Active file/pasted JSON/JSON Schema/sample/visual paths; unavailable OpenAPI/Postman/docs/database/live API disclosures | Capability model tests and Connections screen | Implemented |
| Exception-first workspace and checksum-safe decisions | Integration decision presenter; queue/inspector; mapping/clarification write-through; conflict response retains attempted resolution | Decision unit/component/API tests including sanitized success/conflict; browser matrix | Verified |
| Optional synchronized Canvas | Canvas view model from Integration/decision state; dynamic React Flow; non-editable nodes; complete semantic table | Canvas model/component tests; bundle gate and 500×500 performance fixture | Verified |
| Automatic safe deterministic tests | Local verification service/run table; build and consequential mutations persist checksum-bound runs; GET is read-only | API/component tests and full browser matrix | Verified |
| Context & Rules | External-call preview; strict rule interpretation; known source/target checks; revisions, archive/delete policy, immutable snapshots | Rule façade/database/component tests and full browser matrix | Verified |
| Immutable versions and existing approval policy | Integration façade redirects to existing checksum/role/test/semantic-version publication services | Governance/API/version component tests and full browser matrix | Verified |
| Real browser package download | Compiler-backed manifest, safe relative paths, streaming ZIP, checksum header, audit event, temp cleanup | Export API/component tests and full browser matrix | Verified |
| No fabricated GitHub/live connector state | Capability registry hard-codes GitHub/live false; Connections and Export omit fake actions; test-only fixture is environment-gated | Capability and browser fixture tests | Implemented |
| Activity and execution detail consolidation | Aggregate execution/audit/verification/AI metadata; technical disclosure; retained lifecycle/artifact operations | Activity/execution component tests and browser matrix | Verified |
| Settings consolidation | Provider management, Privacy/history, theme/density, workspace policy, roles/raw permission, portability/support | Settings component coverage and full browser matrix | Verified |
| Additive migration `0010` | Five Integration tables; adapter backfill; retained legacy tables; foreign keys; idempotent migration | Real `0009`-shape upgrade/idempotency/FK tests; final `pnpm check` | Verified |
| Privacy presenter prerequisite | Masked sensitive common values; source/target/contract/clarification/test/execution presenters; sanitized default exports; raw permission gates | Privacy/authorization/API tests; security diff scan remediation | Focused coverage passed; final scan contract pending |
| Safe draft-only deletion and startup cleanup | Published/execution/active-task blockers; tombstone quarantine/rollback/reconciliation; runtime-owned expired temp cleanup | Database cleanup/deletion tests; final `pnpm check` | Verified |
| Theme, density, accessibility and motion foundation | Pre-paint preference bootstrap, semantic tokens, owned Radix wrappers, skip link, mobile sheet, `LazyMotion`, reduced-motion config | UI 192/192; axe 38/38; responsive 30/30; visual 114/114 | Verified |
| Legacy deep-link parity | Redirects for dashboard/project/adapter mapping-quality-review/setup-source/execution/audit; compatibility aliases for privacy/team | Full browser matrix and final navigation smoke | Verified for implemented compatibility behavior; route-alias limitations documented below |
| Full release and performance gates | Root gates plus Playwright UI/E2E/a11y/visual projects and production audit | Final `pnpm check`; UI 192/192; E2E 214/214; axe 38/38; responsive 30/30; visual 114/114; performance 3/3; audit clean; bundle measured | Verified except pending security contract and PR handoff |

### Retained capability mapping

| Existing capability | Revamped surface | Compatibility decision |
|---|---|---|
| Project lifecycle and portability | Integration Collection filter; Settings → Portability | Tables/routes retained; default Integration Collection is internal |
| Adapter active draft | Integration façade/workspace | ID preserved; no destructive database rename |
| Five source formats and profiling | Creation → Source | Existing multipart worker pipeline reused |
| JSON Schema, representative JSON, visual builder | Creation → Destination | Existing normalization/save services reused |
| Matcher, mappings, mapping memory | Build, Decisions, optional Canvas | Contract mapping state stays authoritative; safe direct deterministic mappings may auto-approve, while semantic/AI proposals require review |
| Privacy Preview and persistent AI task | Build and Activity | Exact fingerprint, no automatic mutation retry, metadata-only provenance |
| Quality pipeline, fixtures, reconciliation | Tests and Context & Rules | Existing deterministic pipeline and publication gates retained |
| Clarifications and offline packets | Decisions plus retained legacy API | Typed answers write through; offline export/import remains available |
| Version diff, approvals, publication, drift | Versions | Existing governance services remain authoritative |
| Execution jobs/artifacts | Activity and execution detail | Cancel/rerun/download/delete/expiry retained; never called live verification |
| Compiler and generated adapter export | Export | Browser-safe ZIP added; legacy loopback and CLI paths retained |
| Hash-chained audit | Activity technical disclosure | Existing audit chain and JSON/CSV export retained |
| Roles and independent raw-data access | Settings → Workspace | Existing server role matrix and approval policy retained |
| Provider configuration/history | Onboarding and Settings | Secrets write-only; current revision verification required |

### Open parity items

- `/privacy` and `/settings/team` are compatibility render aliases, not HTTP redirects to `/settings/privacy` and `/settings/workspace`.
- `/executions` and `/audit` redirect to `/activity` without preserving the planned `type` query filter.
- legacy adapter setup/source routes currently land on Integration Overview rather than a state-resolved creation step or contextual source-contract panel.
- the full browser matrices passed before the last narrow cache/prefetch-only fix; the focused final real-API/navigation smoke passed afterward, but the full matrices were not rerun.
- the canonical diff-focused security scan completed with full coverage and zero surviving reportable findings; the stacked review is [pull request #2](https://github.com/hemang-doshi/morphism/pull/2).

## Original V1 PRD traceability

| PRD area | Requirement IDs | Owning milestone | Implementation | Verification | Status |
|---|---|---:|---|---|---|
| Projects and adapters | FR-PROJ-001…006 | 3, 8 | SQLite repositories, UI, privacy-safe portable project bundle | Repository/API tests and browser journey | Verified |
| Source ingestion | FR-SRC-001…012 | 2–3 | Parser/profiler, upload worker, profile/override UI | Unit/scale/repository tests and live upload | Verified |
| Target schema | FR-TGT-001…007 | 3 | `packages/schema`, versioned repository, synchronized setup UI | Schema/API tests and browser round-trip | Verified except breaking impact analysis (M7) |
| Mapping suggestions | FR-MAP-001…010 | 4–5 | Deterministic matcher, Mapping Studio, scoped memory, validated BYOK proposals | Matcher/provider/API/repository tests and browser journey | Verified |
| Transformations | FR-TRN-001…010 | 1, 4 | Typed runtime plus Studio recipes/raw AST editor | Runtime tests and browser multi-source edit | Verified |
| Preview | FR-PRV-001…006 | 6 | Bounded derived samples and shared quality workbench | Profiler/pipeline/API tests and browser journey | Verified |
| Validation | FR-VAL-001…005 | 1, 6 | Shared validation runtime, builder, masking, failure policies | Validation/pipeline/API tests and browser journey | Verified |
| Reconciliation | FR-REC-001…003 | 1, 6–7 | Exact checks and builder | Pipeline tests and browser journey | Checks verified; exception ownership due M7 |
| Test generation | FR-TST-001…006 | 6–7 | Test Bench, explicit golden acceptance, edge suggestions | Pipeline/API tests and browser journey | Verified except publication gate (M7) |
| Execution | FR-EXE-001…010 | 8 | Shared executor, SQLite queue, worker, artifacts, reports, CLI, standalone compiler | Executor/compiler/API-worker parity tests and browser journey | Verified |
| Versioning and drift | FR-VER-001…011 | 7 | Immutable versions, typed diff/recommendation, profile drift drafts | Governance/repository/API tests and browser review | Verified |
| Roles and approvals | FR-RBAC-001…009 | 7 | Personal/team identity, roles, raw permission, checksum approvals, publication gates | Repository/API tests and team UI | Verified |
| Clarification | FR-CLR-001…007 | 4, 7 | Version-scoped evidence and offline HTML/Markdown/JSON packets | Governance/API tests and review UI | Verified |
| Auditability | FR-AUD-001…005 | 7 | Insertion-order SHA-256 chain, timeline, JSON/CSV export | Repository/API tests and browser timeline | Verified |
| Canonical acceptance | AC-001…026 | 0–9 | — | — | Planned |

## Foundation evidence

| Criterion | Implementation | Verification | Status |
|---|---|---|---|
| AC-001 fresh start foundation | `package.json`, workspace apps/packages, migrations, `scripts/seed.ts` | install/build/dev/live health and canonical seeded dashboard smoke 2026-07-10 | Verified |
| AC-026 designed landing and empty dashboard | `apps/web/app/page.tsx`, `apps/web/app/dashboard/page.tsx`, `theme-toggle.tsx`, `styles.css` | Playwright semantic snapshot and visual inspection, light/dark, zero final console errors 2026-07-10 | Foundation states verified; all V1 pages due later milestones |

## Deterministic core evidence

| Requirement | Implementation | Verification | Status |
|---|---|---|---|
| FR-TRN-001 typed AST | `packages/contract/src/types.ts`, `schema.ts` | `contract.test.ts`, `transform.test.ts` | Verified |
| FR-TRN-002 no arbitrary code | Contract discriminated union; `packages/transform/src/index.ts` | Unsupported `javascript` operation rejection | Verified |
| FR-TRN-003 restricted expressions | `TransformNode.expression` accepts only row fields, literals, lookup tables, and closed operators | Complete operation test | Verified |
| FR-TRN-004 resource-limited deterministic expressions | Operation/depth/string/regex limits in transform runtime | Budget, regex, deterministic rerun, fast-check tests | Verified |
| FR-TRN-005 no transformation network calls | Framework-independent transform package exposes no provider/network interface | Code inspection; complete operation test | Verified |
| FR-TRN-006 fixed currency only | `parse_currency`, `currency_to_minor`, exact Decimal.js configuration | INR localized currency and rounding tests | Verified |
| FR-TRN-007 one source to multiple targets | Contract mapping model permits repeated source references | Schema test; UI scenario due M4 | Implemented, UI pending |
| FR-TRN-008 multiple sources to one target | `sources[]`, `concatenate`, `coalesce`, `nested_object`, expression AST | Canonical title coalesce and complete-operation tests | Verified |
| FR-TRN-009 lossy transformations flagged | Mapping `lossy` property | Canonical currency mapping parse test | Implemented, UI pending M4 |
| FR-TRN-010 reversibility classification | Mapping `reversible` full/partial/none/boolean compatibility | Contract round-trip with canonical classifications | Implemented, UI pending M4 |
| FR-VAL-001 error/warning rules | Contract validation severity and issue runtime | `validation.test.ts` | Verified |
| FR-VAL-002 execution policy primitives | `partitionRows`, invalid-row indexes; default quarantine used by CLI | CLI golden execution and validation tests | Core verified; policy UI/job due M6/M8 |
| FR-VAL-003 decimal arithmetic | Decimal.js-only numeric validation and transformation | Exact arithmetic, minimum, precision tests | Verified |
| FR-VAL-004 actionable error reports | `ValidationIssue` row/field/rule/value/message/remediation | `validation.test.ts` | Verified |
| FR-VAL-005 sensitive masking | `ValidationOptions.rawDataPermission/sensitiveFields` | Masked and permitted-value tests | Verified |
| FR-REC-001 blocking/informational checks | Reconciliation severity model | `reconciliation.test.ts` | Verified |
| FR-REC-002 reason and approval for exceptions | Reasoned reconciliation-exception request and separate decision | Pipeline/API tests | Verified |
| FR-REC-003 version-scoped exceptions | Published quality snapshot retains approved exception; next draft clears it | Personal publication API test | Verified |
| FR-TST-001 publishable test definitions | Contract fixtures and mandatory test requirements | Canonical contract round-trip/CLI deterministic rerun | Core implemented; publication gate due M7 |
| FR-TST-005 golden updates explicit | Golden fixture is a reviewed repository artifact; no update code path | CLI compares without mutation | Core verified; audited accept action due M6 |
| FR-TST-006 blocking tests gate publication | Publication re-runs Test Bench and rejects blocking results | Personal/team API tests | Verified |
| AC-009 mapping completion core | Required target list and mapping model | Canonical contract maps all required core targets | Core verified; UI due M4 |
| AC-011 validation core | Required/minimum/enum/uniqueness runtime | Validation tests | Core verified; full canonical XLSX due M6 |
| AC-012 quarantine core | `partitionRows` and CLI classification | CLI golden execution | Core verified; full job/report due M6/M8 |
| AC-013 reconciliation core | Exact counts and sums | Reconciliation and CLI tests | Verified for core fixture |
| AC-014 tests core | Round-trip, mapping definition, rerun, golden fixture, validation, reconciliation | 15 tests and CLI `test` | Core verified; generated test bench due M6 |
| AC-025 manual deterministic core | No provider dependency in contract/transform/validation/reconciliation/CLI | CLI run with AI disabled | Core verified; complete UI workflow due later milestones |

## Parsing and profiling evidence

| Requirement | Implementation | Verification | Status |
|---|---|---|---|
| FR-SRC-001 five source formats | `packages/parsers/src/index.ts` | CSV/JSON/XLSX tests; TSV/NDJSON share bounded text paths | Verified |
| FR-SRC-002 delimiter/encoding/header/malformed/duplicate/blank detection | Delimited finite-state parser and decoder | Parser tests plus 100-run fast-check property | Verified |
| FR-SRC-003 XLSX sheet/formula/macro behavior | yauzl metadata preflight + ExcelJS streaming reader | Hidden sheet, required selection, cached formula, XLSM/macro tests | Verified |
| FR-SRC-004 one logical dataset | `ParsedDataset` and one selected worksheet | Multi-sheet selection test | Verified |
| FR-SRC-005 ZIP rejection | Extension, MIME, and magic preflight | Archive fixture | Verified |
| FR-SRC-006 no default raw persistence | Parser/profiler accept memory/stream inputs and perform no writes | Code inspection; CLI profile path | Verified |
| FR-SRC-007 encrypted opt-in retention | AES-256-GCM security package, worker retained storage, master-key-gated setup control | Round-trip/tamper tests; ephemeral UI and live discard smoke | Verified |
| FR-SRC-008 full profile | `packages/profiler/src/index.ts` | Profiler unit test and both scale benchmarks | Verified |
| FR-SRC-009 reviewed overrides | `ProfileOverrides`, audited source-field repository/API, profile inspector controls | Profiler and repository tests; browser inspector smoke | Verified |
| FR-SRC-010 never share externally | Profile override plus automatic secret restriction | Profiler/secret tests | Core verified; AI enforcement due M5 |
| FR-SRC-011 representative/failing/outlier rows | `DatasetProfile` sampled row indexes | Profiler test and canonical benchmark | Verified |
| FR-SRC-012 source limits | `SOURCE_LIMITS`, preflight and streaming checks | Oversize/depth/field/cell/row code paths; scale benchmarks | Verified |
| AC-002 local XLSX parsing | Canonical generator/parser plus multipart API, worker, and setup UI | Canonical benchmark and live upload/worker browser journey | Verified |
| AC-003 canonical profiling | Parser/profiler/security packages | Final gate: 20k×38 XLSX 2.061s; 100k×50 CSV 8.841s | Verified on local benchmark machine |
| AC-024 raw-file privacy core | No parser/profiler network dependency or persistence; secrets restricted | Code inspection and secret tests | Core verified; traffic inspection due M5/M9 |
| AC-025 offline parsing/profile core | CLI and all source packages have no provider dependency | `pnpm morphism profile` smoke | Verified for core |

Every functional requirement and acceptance criterion will have at least one Given/When/Then automated or documented manual test before V1 completion.

## Project, source, and target UI evidence

| Requirement | Implementation | Verification | Status |
|---|---|---|---|
| FR-PROJ-001, 002, 004, 006 | SQLite repositories, API routes, dashboard/project modals, active draft creation, hash-chained deletion audit | Repository/API tests and browser create flow | Verified |
| FR-PROJ-003 | One active draft ID per adapter and immutable checksummed published versions | Repository/API tests | Verified |
| FR-PROJ-005 | Portable project bundle | Version-remapped JSON bundle with contracts, schemas, and derived profiles; explicit privacy manifest | Repository export/import round-trip | Verified |
| FR-TGT-001…006 | `packages/schema`, normalization API, three-mode synchronized editor, reusable/versioned target rows | Schema/API tests and browser visual round-trip | Verified |
| FR-TGT-007 | Typed target diff and breaking drift-created draft | Governance/API tests | Verified |
| AC-004 target import | Canonical 31-leaf target schema seed plus JSON Schema/sample/visual input modes | Schema tests and browser save | Verified |
| AC-024 raw-file privacy UI | Temporary upload path, worker deletion, explicit encrypted-retention gate | Live upload left no temporary/raw retained file | Verified for local ingestion |

## Mapping Studio evidence

| Requirement | Implementation | Verification | Status |
|---|---|---|---|
| FR-MAP-001 | `@morphism/matcher` name/token/abbreviation/type/pattern/domain/description-ready/memory scoring | Semantic and 500×500 deterministic tests | Verified |
| FR-MAP-002, 004 | Suggestion structure separates deterministic/model signals; current matcher uses approved local metadata only | Matcher/API tests | Deterministic portion verified; AI contribution due M5 |
| FR-MAP-003 | Connector and inspector show sources, target, type, deterministic/combined confidence, evidence, assumptions, risks, and approval state | Browser semantic snapshot | Verified |
| FR-MAP-005 | Safe/review/clarification/invalid/unmapped classification; only uniquely compatible, lossless, risk-free direct deterministic mappings may auto-approve; semantic/AI proposals remain unapproved | Matcher tests and canonical browser run | Verified |
| FR-MAP-006…009 | Portable mapping states, approval/rejection, lock, reason-gated ignore, required-target coverage rail | Contract/API tests and browser manual flow | Verified |
| FR-MAP-010 | SQLite organisation/target-schema memory stores aliases and validated approved transforms without samples | Repository/matcher tests and live SQLite inspection | Verified |
| FR-TRN-007…010 | Multi-source/manual decisions, reusable sources, lossy and reversibility display, raw closed-AST editing | Browser two-source `coalesce` plus API schema validation | Verified |
| AC-009 manual mapping | Virtualized 38→31 canonical Studio and validated deterministic transform editor | Live matcher, manual replacement, undo/redo | Verified for M4; complete required approval set due full journey |
| AC-025 offline mapping | Matcher, memory, Studio, and transform editor have no provider dependency | Browser run with no provider key | Verified for mapping stage |

## BYOK AI evidence

| Requirement | Implementation | Verification | Status |
|---|---|---|---|
| FR-MAP-002, 004 model evidence | `@morphism/provider-sdk` structured proposals combined with deterministic suggestions at an 80/20 cap | Provider and API mocked-response tests | Verified |
| FR-SRC-010 never share externally | Privacy preparation excludes secret, restricted, and never-shareable fields before payload construction | Provider/API exact-payload assertions | Verified |
| AI 10.1–10.3 provider configuration and key storage | Direct four-provider abstraction; session/environment/encrypted key modes; write-only API; settings UI | Security/API tests and settings browser inspection | Verified |
| AI 10.5–10.6 Privacy Preview/default policy | Readable/raw payload, type/privacy tokens, field/sample removal, endpoint/tokens/cost/retention, exact fingerprint | Provider/API tests and light/dark browser flow | Verified |
| AI 10.7 structured response | Strict proposal schema, known-field checks, closed transform schema | Unsupported operation and unknown-field tests | Verified |
| AI 10.8 confidence | `combineAIWithDeterministic` caps model contribution at 20% | Ambiguous-price mocked API test | Verified |
| AI 10.9 failure/history | No fallback, redacted error, metadata-only independently deletable ledger | API code paths and Privacy Console | Verified |
| AI 10.10 provenance | Provider/model/host/template/context/response/timestamp/user and acceptance arrays returned with proposals | API mocked-flow assertion and code inspection | Verified |
| AC-006 AI privacy preview | Exact outbound context is tokenized and excludes blocked fields | API acceptance and browser raw-view flow | Verified |
| AC-007 AI structured suggestions | Mocked response is validated and displayed with evidence/combined confidence | Provider/API tests; AI Elements response rendering | Verified |
| AC-008 no automatic semantic approval | Ambiguous price proposal remains `needs_clarification`; draft is unchanged until explicit add | API acceptance test | Verified |

## Preview and quality evidence

| Requirement | Implementation | Verification | Status |
|---|---|---|---|
| FR-PRV-001…003 | `@morphism/pipeline` partial target execution and `quality/page.tsx` source/target/lineage workbench | Pipeline/API tests; browser preview journey | Verified |
| FR-PRV-004 | Profile-derived first-100 plus failing, outlier, rare, missing-ID, and duplicate-ID samples, hard-capped at 1,000 | Profiler tests and canonical 101-row browser sample | Verified |
| FR-PRV-005, 006 | Golden comparison plus issue/sample-kind/mapping-rule filters and bounded paging | API integration and browser inspection | Verified |
| FR-VAL-001…005 | Target-schema/custom rule builder, severity, exact decimal checks, three failure policies, masked issue values | Validation/pipeline tests and browser builder | Verified |
| FR-REC-001 | Row count, sum, null/unique count, extrema, and identifier hash with exact/absolute/percentage tolerance | Reconciliation and pipeline tests; browser builder | Verified |
| FR-REC-002, 003 | Reconciliation results plus reasoned, approved, version-scoped exception workflow | Pipeline and personal publication API tests | Verified |
| FR-TST-001…004 | Fixture Test Bench for completeness, transform, schema/custom validation, reconciliation, deterministic rerun, golden diff, and generated edge suggestions | Pipeline/API tests and browser Test Bench | Verified |
| FR-TST-005 | Phrase-gated expected-output acceptance with no implicit mutation | API rejection/acceptance assertions | Verified |
| FR-TST-006 | Blocking result model and publication enforcement | Test Bench and publication API tests | Verified |
| AC-010 preview | Canonical bounded masked samples, partial targets, field lineage, and per-row errors | Browser light/dark journey | Verified |
| AC-011, 012 validation/quarantine | Canonical invalid fixture covers missing SKU, negative price, impossible date, duplicate barcode, unknown enum, malformed weight; 1 accepted and 6 invalid | Pipeline automated test under quarantine/reject/fail-job | Verified |
| AC-013 reconciliation | Input balance and accepted price sum of 10,000 with absolute zero tolerance | Pipeline automated test | Verified |
| AC-014 Test Bench | Completeness, transform, schema/custom validation, reconciliation, rerun, and golden guard | Pipeline/API tests and browser journey | Verified |

## Governance, clarification, and drift evidence

| Requirement | Implementation | Verification | Status |
|---|---|---|---|
| FR-VER-001, 002, 006, 011 | Active mutable draft IDs, canonical checksummed published rows, new draft on publication/drift, addressable historical versions | Repository immutability and API publication/drift tests | Verified |
| FR-VER-003…005 | `@morphism/governance` typed source/target/mapping/transform/validation/test/approval/metadata diff and patch/minor/major recommendation with explicit human confirmation | Governance tests and Review & Publish browser page | Verified |
| FR-VER-007…010 | Profile comparison, review-only likely rename, mapped removal/type blockers, closed-enum blocker, null-rate evidence | Governance test, `pnpm verify:drift`, and API drift draft | Verified |
| FR-RBAC-001…003 | API pre-handler role matrix, independent raw permission, owner/admin provider gate, local sessions | Team API denial tests and Team & Roles UI | Verified |
| FR-RBAC-004, 005 | Contract-checksum-bound approvals become stale on changes; rejection comment required | API/repository paths | Verified |
| FR-RBAC-006 | Publication re-runs Test Bench and rejects unresolved required mappings, open clarifications, stale/insufficient approval, or invalid semantic confirmation | Personal/team API publication acceptance | Verified |
| FR-RBAC-007…009 | One-reviewer and four-eyes policy, independent approver, whole-contract approval with mapping decisions retained as evidence | Team API flow and governance repository test | Verified |
| FR-CLR-001, 002 | Manual/AI-ready clarification entity with question, reason, mapping, schema, selected context, and sensitivity | Repository/API tests and review form | Verified |
| FR-CLR-003, 004 | Standalone JSON, Markdown, and offline HTML packet; HTML downloads completed answer JSON without a server | Governance tests and API/browser export | Verified |
| FR-CLR-005, 006, 007 | Imported typed answers retain exact evidence and create suggestions only; hosted links intentionally absent | API import acceptance | Verified |
| FR-AUD-001…004 | Append-only insertion-order hash chain, no event deletion, explicit project destructive flow, reference/hash/masked metadata | Repository chain and API audit tests | Verified |
| FR-AUD-005 | Filtered JSON and formula-neutralized quoted CSV export | Audit API and timeline links | Verified |
| FR-REC-002, 003 | Reasoned, separately approved reconciliation exceptions embedded in one published version and cleared from its next draft | Pipeline and personal publication API tests | Verified |
| FR-TST-006 | Blocking Test Bench results enforced again by publication | Personal/team API publication tests | Verified |
| FR-TGT-007 | Target/source semantic changes appear in affected diff; breaking drift creates a fresh draft | Governance diff/drift tests | Verified |
| AC-015 | Mapper request, independent reviewer approval, owner publication; mapper cannot publish | Team API acceptance | Verified |
| AC-016, 017 | Personal owner self-approval visibly marked; `1.0.0` immutable with checksum | Personal API acceptance | Verified |
| AC-020, 021 | Generated V2 XLSX reports rename, enum, removed/added field, weight type, barcode null shift and preserves published checksum | Drift script and API acceptance | Verified |
| AC-022 | Offline HTML opens independently and exports valid response JSON | Governance/API test and browser link | Verified |
| AC-023 | Audit contains source, AI, mapping, test/quality, approval, publication, clarification, and drift evidence | API/browser audit; execution/export events due M8 | Partial, due M8 |
