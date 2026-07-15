# Architecture overview

Morphism is a local-first TypeScript monorepo with independent web, API, worker, and CLI processes around one deterministic compiler/runtime. The UI revamp changes the public product model and interaction architecture without changing contract semantics: users operate an **Integration**, while the implementation keeps `Project`, `Adapter`, contract-version, execution, and audit records intact.

```mermaid
flowchart LR
  Browser["Next.js browser app"] -->|"loopback JSON / multipart"| API["Fastify API"]
  API --> DB[("SQLite metadata and durable tasks")]
  API --> Files["restricted local temp / retained files"]
  DB --> Worker["local worker"]
  Files --> Worker
  Worker --> Core["deterministic parser, profiler, matcher, pipeline, executor"]
  CLI --> Core
  API -->|"explicit confirmed minimized request"| Provider["BYOK AI provider"]
  Core --> Contract["morphism.contract.v1"]
  Contract --> Bundle["self-contained TypeScript package"]
```

The contract remains authoritative. UI decisions, legacy APIs, CLI execution, worker jobs, immutable versions, and exported packages consume the same closed transform and validation schemas.

## Public product architecture

The public object mapping is deliberately additive:

| Public concept | Retained implementation authority |
|---|---|
| Integration | `adapters.id`; therefore `integrationId === adapter.id` |
| Collection filter | `projects.id`; the default Integration Collection ID is stored in `system_state` |
| Creation draft | One `integration_creation_drafts` row per early-created adapter |
| Decision | A presentation of active mappings, required destination fields, or clarification rows; there is no UI-only decision table |
| Rule | `integration_rules` revision plus closed transform/validation structure; published snapshots bind revisions to contract versions |
| Safe test run | `integration_verification_runs` bound to active contract-version ID and checksum |
| Approved version | Existing immutable `contract_versions` publication path |
| Package | Existing compiler output, presented through a browser-safe manifest and streamed ZIP |

Projects, adapters, source artifacts, target schemas, mapping memory, approvals, clarifications, executions, audit events, provider configuration, AI task metadata, project portability, support bundles, and CLI behavior remain supported.

## Browser information architecture

Next.js route groups separate the public landing page, onboarding/product flow, and authenticated workspace shell.

```text
Public
└── /

Product onboarding (ProductProviders, no workspace navigation)
├── /onboarding/provider
└── /integrations/new
    ├── confirm
    ├── source
    ├── destination
    ├── context
    └── build

Workspace shell
├── /integrations
│   └── /[integrationId]
│       ├── overview
│       ├── decisions
│       ├── canvas
│       ├── tests
│       ├── context-rules
│       ├── versions
│       └── export
├── /connections
├── /activity
│   └── /executions/[executionId]
└── /settings
    ├── privacy
    ├── portability
    └── workspace
```

The workspace shell exposes only **Integrations, Connections, Activity, Settings**. Integration-local navigation exposes **Overview, Decisions, Canvas, Tests, Context & Rules, Versions, Export**. Internal architecture names do not appear as primary navigation.

Legacy deep links resolve into these surfaces while retained APIs stay available. Most old application routes are server redirects; `/privacy` and `/settings/team` currently render compatibility aliases of their Settings surfaces rather than issuing an HTTP redirect. See the evidence report for the remaining redirect-parity work.

## One Integration state, multiple views

Mutable Integration data has one server authority. TanStack Query supplies a browser-singleton cache under product route groups; Zod-backed `@morphism/domain` schemas validate the public façade. Query keys are feature-owned, GET retries are bounded, mutations do not retry automatically, and successful mutations invalidate only affected Integration/library state.

```mermaid
flowchart TD
  Draft["active contract draft + source + target"] --> Presenter["Integration service / presenters"]
  Presenter --> Library["adaptive Integration library"]
  Presenter --> Overview["readiness overview"]
  Presenter --> Decisions["exception queue + inspector"]
  Presenter --> Canvas["optional read-only Canvas + semantic table"]
  Decisions -->|"checksum-guarded write-through"| Draft
  Rules["revisioned closed rules"] --> Draft
  Draft --> Tests["checksum-bound local verification"]
  Tests --> Versions["approval and immutable publication"]
  Versions --> Export["manifest + streamed package"]
```

Decisions are stable projections, not duplicated business state:

- mapping decisions resolve directly into the active draft mapping list;
- required-target decisions materialize a schema-validated closed mapping;
- clarification decisions validate and persist answers in existing clarification rows;
- stale writes return the current checksum and sanitized current decision while retaining the attempted resolution;
- safe verification runs after build and consequential decision/rule changes when both contracts are ready.

The Canvas derives from the same Integration and decision responses. React Flow is dynamically imported only by the Canvas route, nodes cannot be edited or connected, and a complete semantic table contains every relationship shown visually.

## Readiness model

Readiness is derived server-side, never selected by the browser. The canonical precedence is:

1. `archived`
2. `drafting`
3. `needs_review`
4. `tests_failing`
5. `update_available`
6. `ready_for_live_verification`
7. `ready`

The next action follows the same facts. A locally ready unpublished draft emits `approve_version`; a published version emits `download_package`. `run_live_verification` and `create_pull_request` cannot be emitted by the current capability registry because no production connector or GitHub integration exists. Substantive draft comparison ignores bootstrap timestamps/status/version, cleared approval records, and reconciliation-exception cleanup.

## BYOK AI boundary

AI is required for the core browser build flow, but it is outside the deterministic runtime.

```mermaid
sequenceDiagram
  participant U as User
  participant W as Web
  participant A as Local API
  participant P as BYOK provider

  U->>W: Save write-only provider credential
  W->>A: Request fixed connection-test preview
  A-->>W: Environment, method, endpoint, payload, credential label, side effect, token
  U->>W: Explicitly confirm
  W->>A: Consume one-use confirmation token
  A->>P: Fixed request with no Integration data
  P-->>A: Structured result
  A-->>W: Verified current provider revision
  U->>W: Approve intent/rule/build preview
  W->>A: Exact fingerprint or bound confirmation token
  A->>P: Minimized structured context
  P-->>A: Untrusted structured response
  A->>A: Closed-schema and known-field validation
```

Provider secrets are resolved only at the request/attempt boundary. Session keys live in API memory, environment keys remain outside SQLite, and optional persisted keys use domain-separated AES-256-GCM under `MORPHISM_MASTER_KEY`. Verification binds provider, model, endpoint, non-secret configuration, and a one-way secret fingerprint. Replacing any of them invalidates verification.

The API records provider/model/template/context/response fingerprints, token usage, status, and endpoint host. It does not persist raw prompts, raw responses, credentials, or chain-of-thought. Provider-derived mappings remain reviewable proposals; provider failures preserve the creation goal or rule text for retry.

## Persistence and migration 0010

Migration `0010` is additive and idempotent. It creates:

| Table | Responsibility |
|---|---|
| `integration_metadata` | Adapter-scoped active/archive status, derived setup completion cache, archive actor/time |
| `integration_creation_drafts` | Recoverable goal, descriptors, selected artifacts, optional context rules, current step, completion time |
| `integration_rules` | Natural language, validated closed structure, status, origin, revision, actor/timestamps |
| `integration_rule_snapshots` | Normalized rule revision bound to an immutable contract version |
| `integration_verification_runs` | Contract-version ID/checksum, local/live kind, environment, status, redacted summary, actor/timestamps |

The migration backfills `integration_metadata` for every existing adapter, keeps all legacy tables, writes schema version `0010` to `system_state`, and retains foreign-key/cascade boundaries. Tests construct a `0009`-shaped database, migrate it twice, verify legacy adapter backfill, and assert foreign-key enforcement.

## Privacy presentation and file lifecycle

The database and compiler may need richer local data than the browser. A centralized presentation layer narrows every browser response:

- source presenters strip encrypted paths for all actors;
- execution presenters strip output/report/lineage/rejected paths and expose boolean artifact availability;
- sensitive or never-shareable common values are masked when profiles are created;
- raw-restricted actors do not receive common values, samples, preview rows, numeric distributions, value-bearing fixtures, JSON Schema examples/defaults, restricted clarification content, or sensitive drift values;
- default project and package exports are sanitized; explicit value-bearing export requires raw-data permission;
- browser ZIP manifests accept only normalized package-relative paths.

Temporary source, execution, rerun, and export inputs use runtime-owned names. Startup cleanup removes only expired unreferenced runtime-owned temp files. Hard-delete cleanup stages files as durable tombstones so database rollback can restore them; startup reconciliation removes or restores tombstones after interruption. Referenced retained files are never swept by the generic startup cleanup.

## Durable work and polling

Source profiling, AI analysis, execution, and verification have explicit persisted status. Browser polling uses recursive timeouts or TanStack Query intervals, stops on terminal states, and pauses when the page is hidden or the browser is offline. Component unmount removes timers and visibility/network listeners. Activity itself does not poll idly.

An API restart marks unfinished AI analysis tasks failed because memory-only credentials and in-flight provider requests cannot survive the process boundary. Users receive a recoverable failure rather than a task that appears to run forever.

## Deterministic delivery boundary

Version approval and publication still use existing governance services. Publication checks the current canonical checksum, role/approval policy, semantic-version impact, blocking tests, required mappings, and open clarifications. Publication writes an immutable checksummed row and creates a separate next draft.

The active browser delivery path compiles the latest published version into the existing TypeScript-first package, validates relative paths, exposes a checksummed manifest, streams a ZIP, audits the download, and cleans temporary output. Exported packages embed the reviewed contract and deterministic runtime and need neither the Morphism service nor an AI provider to run.

Morphism does not currently provide GitHub pull-request creation, business API connections, database synchronization, or live verification. Test-only capability fixtures exercise confirmation UI without changing production capability responses.

## Frontend foundation

- Geist Sans and Geist Mono remain the type system.
- Semantic token, theme, foundation, shell, and feature style layers replace the former paper/orange/forest vocabulary.
- A pre-paint script synchronizes `data-theme-preference`, resolved `data-theme`, `.dark`, `color-scheme`, and `data-density` from local storage.
- Theme options are light/dark/system; density options are comfortable/compact.
- Radix-backed owned primitives handle dialogs, sheets, menus, tabs, tooltips, progress, and form controls.
- Motion uses `LazyMotion` and `MotionConfig reducedMotion="user"`; state meaning remains in static text and structure.
- The shell includes skip navigation, visible focus, desktop collapse persistence, and an accessible mobile sheet.

## Related references

- [Local API reference](../api.md)
- [Requirement traceability](../requirement-traceability.md)
- [Threat model](../threat-model/README.md)
- [UI revamp evidence](../MORPHISM_UI_REVAMP_EVIDENCE.md)
