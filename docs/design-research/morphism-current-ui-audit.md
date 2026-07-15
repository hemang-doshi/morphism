# Current UI audit

Date: 2026-07-14
Baseline commit: `897ae75`
Canonical product object after migration: **Integration** (`integrationId === adapter.id`)

## Executive finding

The existing application has substantial, working compiler, governance, privacy, execution, and export behavior, but the interface exposes the implementation architecture—Projects, Adapters, Mapping, Quality, Executions, Audit, and Privacy—as the user’s mental model. The revamp must preserve that behavior while replacing the visible workflow with onboarding, an adaptive Integration library, exception-first decisions, automatic safe tests, version approval, and an honest delivery path.

The riskiest frontend change is not visual. It is distributing behavior currently concentrated in three client pages without losing a state transition, permission boundary, or deep link.

## Route and ownership inventory

| Current route | Current responsibility | Page size | Migration risk |
|---|---|---:|---|
| `/` | Marketing and workspace entry | 63 lines | Copy says AI optional and both CTAs bypass mandatory onboarding |
| `/login` | Team-mode local authentication | 69 | Redirect is hard-coded to dashboard; `next` is not preserved |
| `/dashboard` | Project list/create/archive | 28 | Empty dashboard is the first-time experience |
| `/projects/[projectId]` | Adapter list/create and Project deletion | 24 | Internal Project/Adapter vocabulary is primary |
| `/adapters/[adapterId]/setup` | Source upload/profile polling and target authoring | 53 | Two distinct contracts share one dense screen and local timer ownership |
| `/adapters/[adapterId]/source` | Full source-profile inspector and privacy overrides | 23 | Dense one-line implementation; raw-profile presentation boundary must remain server-enforced |
| `/adapters/[adapterId]/mapping` | Mapping, AI, privacy preview, selection, undo/redo, virtual lists | 1,298 | Highest-risk monolith and largest route bundle |
| `/adapters/[adapterId]/quality` | Preview, validation, reconciliation, fixture generation, test bench | 868 | Multiple product concepts and mutation paths share one page |
| `/adapters/[adapterId]/review` | Versions, approval, publication, drift, clarifications, execution, export | 570 | Finality, runtime, and delivery are conflated |
| `/executions` | Polling execution list | 84 | Top-level runtime noun; fixed idle polling |
| `/executions/[executionId]` | Execution lifecycle, artifacts, cancel/rerun/delete | 204 | Critical parity surface; fixed one-second polling |
| `/audit` | Audit timeline and CSV/JSON export | 85 | Internal architecture exposed as primary navigation |
| `/privacy` | AI call metadata/history and deletion | 174 | Privacy is isolated rather than contextual plus Settings evidence |
| `/settings` | Provider credentials and workspace links | 310 | Provider setup happens late although AI is mandatory in the new core flow |
| `/settings/team` | Team mode, roles, raw access and approvals | 202 | Must remain available under workspace settings |

Total page code is 4,055 lines. `app/styles.css` is 3,958 lines and mixes two token systems, route-specific rules, legacy paper/orange/forest colors, repeated dark-mode blocks, Georgia headings, and later ShadCN variables.

## Page/component and data dependency map

| Legacy surface | Frontend ownership | Principal API/state ownership | Replacement boundary |
|---|---|---|---|
| Landing/login | Route-local components plus global legacy CSS/theme toggle | Onboarding status is absent; login posts directly then hard-codes dashboard | Marketing feature + validated login continuation + onboarding gate |
| Dashboard/project | Route-local client lists/forms and `WorkspaceNav` | Project/adapter APIs; each route owns fetch/mutation/error state | Integration library presenter/query; Project retained as Collection filter |
| Adapter setup/source | Route-local upload/profile/target builder and timer | Adapter/source/profile/target-schema endpoints; interval belongs to page | Recoverable creation draft plus Source/Destination acquisition features |
| Mapping Studio | One 1,298-line client page | Adapter contract/mapping/AI/privacy/task endpoints plus large local history/filter/selection state | Shared Integration view model; Decisions feature; optional full review; Canvas derives from same state |
| Quality Workbench | One 868-line client page | Preview/validation/reconciliation/fixture state and mutations | Automatic Tests plus Context & Rules features |
| Review | One 570-line client page | Versions, approvals, publication, drift, clarification, execution, export | Versions and Export features; Activity receives lifecycle evidence |
| Executions | List/detail client routes and independent fixed intervals | Execution lifecycle/artifact endpoints | Activity list/detail queries with terminal/visibility/offline-aware polling |
| Audit/privacy/settings/team | Independent route clients | Audit export/chain, AI-call metadata/deletion, provider CRUD/test, workspace/roles/policy | Activity and Settings subfeatures with centralized presenters and permission enforcement |

`app/lib/api.ts` currently carries broad route-facing types, while pages interpret domain state independently. New product routes must consume shared runtime-validated Integration schemas and presenters; route components should compose rather than reinterpret status, privacy, or capability support.

## State and data-flow audit

- Every major page is a client component and owns its fetch lifecycle. There is no shared server-state cache, query-key model, cancellation policy, or route-level recovery boundary.
- Mapping owns more than twenty interdependent state values: contract data, mappings, ignored fields, selection, filters, history, provider selection, Privacy Preview, AI task state, errors, save state, and elapsed-time rendering.
- Setup, execution list, and execution detail implement independent `setInterval` loops. Polling does not consistently stop for hidden pages, offline state, or shared terminal-state rules.
- Loading, empty, partial, unavailable, and error states are authored per page. Skeleton geometry does not consistently match final layouts.
- Mutations commonly refresh whole page models. There is no shared optimistic-concurrency contract tied to the active draft checksum.
- Route components combine route identity, API transport, domain interpretation, orchestration, and presentation. The new routes must be composition-only and delegate those layers.

## Information-architecture audit

Current primary navigation is Projects, Executions, Audit, Privacy console, and Settings. This makes storage grouping, runtime records, and internal evidence stores appear equally important. Integration engineers instead need to know:

1. What am I integrating?
2. What needs my decision?
3. Is the current version safe and approved?
4. What can I deliver now?

The target primary navigation is Integrations, Connections, Activity, and Settings. Project becomes an optional Collection filter. Executions and audit records become Activity types. Privacy becomes a contextual boundary plus Settings evidence. Mapping and Quality become Integration-local Decisions and Tests.

## Visual and interaction debt

- The current identity is editorial paper/orange/forest with frequent Georgia display type. It conflicts with the approved precision-workspace violet/cyan direction.
- Unicode characters are used as navigation and action icons. Their weight, alignment, and accessible meaning vary by platform.
- Many pages present several equal-weight actions. The Integration library and decision queue require one obvious next action.
- Mapping, Quality, and Review display routine fields and implementation detail at the same priority as consequential exceptions.
- The current landing compiler card is a useful source-to-target seed, but it stops before expressing the compiler core, verified destination contract, and production-ready Integration.
- Theme support is a light/dark toggle only. There is no system mode, density preference, synchronized `color-scheme`, or pre-paint hydration-safe preference bootstrap.
- There is no skip link, shared focus-restoration policy, or common live-region policy. Dense pages risk announcing elapsed timers and incidental progress rather than meaningful state changes.

## Measured baseline

The clean baseline `pnpm check` passed before revamp work. Existing automated web coverage was two small Vitest tests and no browser, accessibility, responsive, or visual gate.

Baseline screenshots and accessibility-tree/console captures were **not** produced during this audit pass. Their required 1440×1000 and 390×844 light/dark slots are recorded as pending in `evidence-index.md`; this document does not treat the route/bundle inventory as a substitute for visual evidence.

The current Next build diagnostic records:

| Route | First-load uncompressed JavaScript |
|---|---:|
| Mapping Studio | 2,252,427 bytes |
| Quality Workbench | 535,832 bytes |
| Review | 529,942 bytes |
| Landing | 515,423 bytes |

The emitted shared CSS artifact is 97,029 uncompressed bytes. Mapping’s excess is primarily route-specific evidence-rendering dependencies; Decisions must not import Streamdown, Mermaid, math, syntax-highlighting, or React Flow.

## Capabilities that simplification must not lose

- CSV, TSV, XLSX, JSON, and NDJSON profiling; sheet choice; source retention and privacy classification.
- JSON Schema, representative JSON, and visual target construction.
- Deterministic and AI-assisted mapping with Privacy Preview and provider boundaries.
- Mapping memory, undo/redo semantics, validation, reconciliation, fixtures, and execution test bench.
- Clarification workflows and offline packets with typed author/timestamp evidence.
- Version diff, checksum-bound approvals, semantic versions, immutable publication, and source drift.
- Local execution lifecycle, failed-row reruns, artifacts, checksums, expiry, and deletion.
- Project portability, generated adapter bundles, support bundles, audit-chain validation/export, CLI compatibility, team roles, raw-data access, and approval policy.

The route/capability ledger defines where each capability moves and how parity is tested.

## Required additive API/presenter work for the new UX

- Onboarding status bound to a currently usable, verified provider-configuration revision.
- Integration list/detail/readiness/decision/activity/capability/rule façades over existing adapters/projects/contracts.
- Recoverable creation draft, intent interpretation, persistent build, and expected-checksum decision mutation routes.
- Central profile/Integration/drift/export/support presenter that removes prohibited raw values and every filesystem path.
- Safe local verification, version-approval, export-manifest, and streamed browser ZIP façades delegating to existing services.
- Server-generated external-call preview and short-lived confirmation token for provider tests and any future live capability.

These are additive boundaries; they do not authorize destructive table renames or replacement compiler/runtime semantics.

## Capability gates that must remain explicit

- OpenAPI, Postman, documentation/URL, database schema, and live API acquisition are noninteractive disclosures until real import/connectors exist.
- GitHub pull-request controls remain absent until an authenticated, capability-backed GitHub integration exists.
- Live verification panels remain absent without a real connector; local file execution is never renamed live verification.
- Pasted representative source JSON is active only when routed through the same real profiling/privacy presenter as file inputs.
- React Flow is conditional and Canvas-only; failure or bundle/scale regressions fall back to an owned grouped inspection view.

The complete route migration and preserved-capability matrix is duplicated intentionally in `route-capability-parity.md` as the redirect removal gate.
