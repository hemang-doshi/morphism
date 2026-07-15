# Route and capability parity ledger

This ledger is the migration contract. A legacy route is redirected only when its target surface has interaction, API, permission, empty/error, responsive, and test parity.

## Before and after IA

| Current product vocabulary | New product vocabulary | Internal compatibility |
|---|---|---|
| Project | Collection filter | `projects` table and APIs retained |
| Adapter | Integration | `integrationId === adapter.id`; adapter tables/compiler semantics retained |
| Adapter setup | Integration creation and source-contract panel | Existing source/target services remain authoritative |
| Mapping Studio | Decisions; optional full review and Canvas | Mapping statuses and contract AST remain authoritative |
| Quality Workbench | Tests and Context & Rules | Quality config, fixtures, validation, and reconciliation preserved |
| Review | Versions and Export | Approval/publication/governance services preserved |
| Executions | Activity and execution detail | Execution/job/artifact APIs preserved |
| Audit | Activity technical disclosure/export | Hash-chain audit remains authoritative |
| Privacy Console | Contextual Privacy Preview plus Settings → Privacy | AI-call metadata/deletion and raw-data policy preserved |

## Legacy route mapping

| Legacy route | Target | Migration behavior | Parity test |
|---|---|---|---|
| `/dashboard` | `/integrations` | Server redirect | Exact 307/308 location |
| `/projects/[projectId]` | `/integrations?collection=[projectId]` | Project becomes Collection filter | Seeded project exact query target |
| `/adapters/[adapterId]/setup` | Active `/integrations/new/[step]?draft=[adapterId]` **or** `/integrations/[adapterId]` | Server resolves persisted creation/setup state | Assert redirect remains within one of the two Integration surfaces; do not hard-code a single target |
| `/adapters/[adapterId]/source` | `/integrations/[adapterId]?panel=source-contract` | Source detail remains contextual; Canvas stays optional | Exact location and source panel parity |
| `/adapters/[adapterId]/mapping` | `/integrations/[adapterId]/decisions` | Default becomes exception-first | Exact location plus mapping action parity suite |
| `/adapters/[adapterId]/quality` | `/integrations/[adapterId]/tests` | Quality/test behavior consolidated | Exact location plus quality parity suite |
| `/adapters/[adapterId]/review` | `/integrations/[adapterId]/versions` | Versions are the approval gateway | Exact location plus approval/drift parity suite |
| `/executions` | `/activity?type=execution` | Execution list is an Activity filter | Exact query target |
| `/executions/[executionId]` | `/activity/executions/[executionId]` | Preserve durable detail actions | Exact location plus lifecycle parity suite |
| `/audit` | `/activity?type=audit` | Audit becomes Activity filter/disclosure | Exact query target and export parity |
| `/privacy` | `/settings/privacy` | Privacy policy/evidence consolidates under Settings | Exact location and raw-permission parity |
| `/settings/team` | `/settings/workspace` | Team/approvals remain contextual settings | Exact location and role-policy parity |
| `/login` | `/login` | Keep; add validated `next` continuation | Unsafe-next and onboarding-aware continuation tests |

## Capability preservation ledger

| Existing capability/source of truth | New surface | Required compatibility decision | Acceptance evidence |
|---|---|---|---|
| Project list, create, archive, delete | Integrations Collection filter; Settings portability | Keep APIs/tables; Integration archive is adapter-scoped; Project hard deletion stays advanced | Repository/API tests and project deep-link redirect |
| Adapter and active draft | Integration façade and workspace | Public types use `integrationId`; no destructive DB rename | Presenter schema tests and legacy adapter API tests unchanged |
| CSV/TSV/XLSX/JSON/NDJSON upload and profiling | Creation → Source; source-contract panel | Reuse real multipart/profile pipeline, sheet selection, limits, retention, fingerprint | API + browser upload/profile recovery |
| Source field types, privacy overrides, masked samples | Source-contract panel and Privacy Preview | Raw permission enforced server-side; browser presenters strip paths and prohibited values | Profile/redaction matrix tests |
| JSON Schema, representative JSON, visual target builder | Creation → Destination | Keep normalize/save behavior and closed schema validation | Existing schema tests plus three input-mode interactions |
| Heuristic suggestions and mapping memory | Build and routine mapping summary | Auto-apply only documented unique deterministic safe mappings; audit provenance | Matcher policy unit/API tests |
| AI Privacy Preview, task run/cancel/retry | Provider onboarding, Build, Activity | AI-derived semantic changes remain decisions; persist fingerprints, not raw chain-of-thought/provider responses | Provider/task/privacy acceptance tests |
| Mapping edit, status, ignore, undo/redo | Decisions and optional full review | Stable decision identity writes through to contract; guarded optimistic undo | Component and API checksum-conflict tests |
| Preview, validations, reconciliation config | Tests and Context & Rules | Automatic safe tests call existing deterministic pipeline; results bound to checksum | Test-run invalidation and reconciliation parity |
| Fixture generation and expected-output acceptance | Tests | Preserve real fixtures and explicit acceptance authority | API and interaction parity |
| Reconciliation exceptions | Decisions and Tests | Preserve reason, explicit approval, version embedding, next-draft clearing | Governance/API parity |
| Clarifications CRUD and offline packet export/import | Decisions and Activity | Preserve typed answer, author, timestamp, and suggestion-only semantics | Offline packet round trip and no-auto-apply assertion |
| Version list/diff and semantic version | Versions | Preserve immutable published contracts and substantive draft diff | Governance/checksum/version tests |
| Personal/team approval and publication | Versions | Add explicit `approve_version` next action; delegate to existing policy and role enforcement | Personal, one-reviewer, four-eyes, stale-checksum tests |
| Drift | Versions and Overview | Require raw-data permission for computation; sanitize presented result | Permission/redaction and new-draft tests |
| Execution launch/list/detail/cancel/rerun/delete | Tests where invoked; Activity detail | Never call local file execution “live verification”; preserve artifacts and retention | Full lifecycle API/browser suite |
| Artifact download and checksums | Activity execution detail | Preserve streamed artifact behavior and expiry/error states | Download/hash/expired tests |
| Contract/generated adapter export | Export | Add safe browser ZIP download; preserve CLI/loopback export semantics | Manifest/checksum/path-sanitization and generated-bundle execution |
| Project export/import | Settings → Workspace & approvals | Preserve advanced portability; sanitize default export | Round-trip and raw-permission tests |
| Audit chain and CSV/JSON export | Activity | Plain-language summary plus technical details; chain/export unchanged | Chain validation and format tests |
| AI call history/deletion | Settings → Privacy and Activity | Preserve provider boundary metadata and deletion; never expose prompts/responses/secrets | Privacy API/browser tests |
| Provider CRUD/test | Mandatory onboarding and Settings → Providers | Keys write-only; current credential revision must be verified; external call preview required | Key round-trip exclusion, replacement invalidation, confirmation tests |
| Team roles, raw access, approval policy | Settings → Workspace | Keep server authorization and personal mode | Role/raw/last-owner/four-eyes matrix |
| Support bundle | Settings → Workspace | Preserve diagnostics with secret/path/raw-value scanning | Bundle content security test |
| CLI and deterministic runtime | Export guidance and documentation | UI changes cannot alter compiler/runtime semantics | Existing CLI/golden tests remain green |

## Capability-driven acquisition and delivery

| Method | Current support | UI treatment |
|---|---|---|
| CSV, TSV, XLSX, JSON, NDJSON source file | Implemented | Active creation action |
| Pasted representative JSON source | Requires routing through the real profiling pipeline | Active only when the same presenter/profile guarantees are implemented and tested |
| JSON Schema destination | Implemented | Active creation action |
| Representative JSON destination | Implemented | Active creation action |
| Visual destination builder | Implemented | Active creation action |
| OpenAPI operation | Not implemented | Explanatory future capability; no button that appears executable |
| Postman request | Not implemented | Explanatory future capability |
| Documentation/URL ingestion | Not implemented | Explanatory future capability |
| Database schema/live database | Not implemented | Explanatory future capability |
| Business API connector/live mutation | Not implemented | Connections honest empty state; no live-verification action/status |
| GitHub pull request | Not implemented | Omit PR composer/action; explain package/CLI delivery |
| Downloadable TypeScript-first package | Compiler/export capabilities implemented; browser-safe archive façade required | Primary real delivery path after version approval |

## Removal gate

The old Mapping, Quality, Review, Project, Execution, Audit, and Privacy page implementations can be removed only after:

1. every row above has passing unit/API/interaction/browser evidence;
2. legacy locations redirect server-side and preserve IDs/query semantics;
3. no old URL is referenced by application links or documentation except this ledger;
4. package download and CLI paths are real and successful against the deterministic seeded Integration;
5. absence of GitHub/live connectors is represented honestly;
6. route chunks confirm React Flow and heavyweight evidence rendering are isolated.
