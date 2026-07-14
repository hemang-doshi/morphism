# Morphism Production UI/UX Revamp evidence report

Evidence cut: 2026-07-14
Branch: `codex/morphism-ui-revamp`
Baseline: committed `897ae75` on `codex/fix-ai-mapping-analysis`
Status: implementation and final repository gate complete; security-contract finalization, commit synthesis, and pull request remain pending

This report distinguishes implementation proof from the remaining release handoff. The full browser, accessibility, responsive, visual, performance, and bundle matrices were recorded before the last narrow cache/prefetch-only fix; the final real-API and navigation smoke passed afterward with zero client errors.

## Outcome

The public product is now **Integration**. First-use navigation requires a verified BYOK provider and continues into a recoverable Integration creation flow. The workspace defaults to an exception queue instead of an all-fields mapping studio. The detailed Canvas is optional and reads the same state. Safe tests, rules, immutable version approval, Activity, Settings, and a real downloadable TypeScript package are connected to existing compiler and governance behavior.

The revamp does not fabricate absent capabilities. GitHub pull-request creation, live business API verification, database connections, OpenAPI/Postman ingestion, documentation crawling, and hosted execution are not available in production.

## Selected visual direction

**Morphism Precision Compiler** was selected with a weighted score of 97/100 over Precision Ledger (83/100) and Compiler Atlas (65/100). It combines a quiet, dense developer workspace for daily operation with violet/cyan compiler intelligence at onboarding, build progress, empty states, and delivery milestones.

The production grammar is:

- Geist Sans for interface conclusions and Geist Mono for paths, methods, checksums, versions, and artifacts;
- neutral precision surfaces with violet for compiler intelligence/focus, cyan for verified movement, amber/red for consequence and risk;
- source contract blocks → transformation paths → Morphism compiler core → destination contract → production-ready Integration;
- borders and tonal grouping before shadow, with no generic blue SaaS palette, terminal cosplay, cyberpunk neon, or gratuitous glass;
- CSS for focus/hover and Motion only for state-linked layout/presence and compiler progression;
- comfortable default density and compact density without removing content or usable targets;
- React Flow only for the optional, read-only Canvas.

The two rejected lab directions and their route were removed. The scored record remains in [visual-direction-decision.md](design-research/visual-direction-decision.md).

## Component research matrix

The full ledger, sources, version notes, and ownership requirements are in [component-ledger.md](design-research/component-ledger.md).

| Candidate | Intended screens | Accessibility and bundle treatment | Decision |
|---|---|---|---|
| ShadCN-owned wrappers on Radix | Forms, dialogs, alert dialogs, menus, sheets, tabs, tooltips, progress, tables | Owned wrappers preserve Radix keyboard/focus semantics; Morphism names/errors/focus restoration/tokens; route-tree-shaken | Adopt |
| Motion | Onboarding, compiler progress, queue/inspector state, milestones | `LazyMotion` + `m`; `MotionConfig reducedMotion="user"`; no meaning depends on animation; one runtime | Adopt |
| Magic UI beam/grid/file-tree concepts | Compiler paths, restrained empty states, export manifest | Concept adapted into owned SVG/CSS/semantic list; looping glow and faux IDE chrome removed | Adapt |
| React Flow | `/integrations/[id]/canvas` only | Client-only dynamic import; no editing/connect; bounded focus; complete semantic table; large-fixture and route-lazy chunk proof recorded | Conditional adopt |
| Aceternity UI | Upload/progress/background candidates | Label/focus/reduced-motion remediation, duplicate effects/dependencies, and redistribution review outweigh value | Reject |
| 21st.dev | Composition research | Marketplace has no uniform reusable license or accessibility/dependency quality | Reject direct copy |
| TanStack Query v5 | Product server state | Browser singleton; shared query keys/schemas; bounded GET retry; no mutation retry; targeted invalidation | Adopt |
| Testing Library, Playwright, axe | Component and real-browser verification | Accessible-query contract; fresh owned runtime; serious/critical axe gate; no production bundle cost | Adopt |

## Before and after information architecture

| Before | After | Retained authority |
|---|---|---|
| Projects / Dashboard | Integration library; Project as Collection filter | `projects` table/routes retained |
| Adapter Setup / Source | Recoverable Integration creation and Overview | Source/target APIs and active adapter draft retained |
| Mapping Studio | Exception-first Decisions; optional Canvas | Mapping state and closed contract AST retained |
| Quality Workbench | Tests and Context & Rules | Pipeline, fixtures, validation, reconciliation retained |
| Review | Versions and Export | Governance approvals/publication/compiler retained |
| Executions | Activity and execution detail | Durable execution/job/artifact lifecycle retained |
| Audit | Activity technical disclosure | Hash-chain and JSON/CSV export retained |
| Privacy Console | Settings → Privacy | Provider boundary/history/raw policy retained |
| Team settings | Settings → Workspace & approvals | Roles, raw permission, sessions, approval policy retained |

Primary navigation is Integrations, Connections, Activity, Settings. Integration-local navigation is Overview, Decisions, Canvas, Tests, Context & Rules, Versions, Export.

## End-to-end product arc

| Stage | Implemented behavior | Evidence state |
|---|---|---|
| Provider onboarding | Write-only key; session/environment/encrypted storage; fixed no-Integration-data preview; explicit confirmation; current-revision verification | Component/API coverage plus full browser matrix and final focused smoke |
| Plain-language intent | Bounded secret-screened goal; confirmed provider call; strict interpretation; goal preserved on failure; assumptions/clarifications persisted | Component/API coverage plus full browser matrix |
| Endpoint confirmation | Source/destination descriptors persist in creation draft and remain editable | Visual baseline and component coverage |
| Source acquisition | CSV/TSV/XLSX/JSON/NDJSON upload; pasted JSON follows real multipart worker profile path | Component/API coverage plus full browser matrix |
| Destination acquisition | JSON Schema, representative JSON, visual builder use existing normalize/save services | Component/API coverage |
| Optional context/rules | Draft context rules persist; full rule workspace uses explicit provider confirmation and closed schema materialization | Component/API/database coverage |
| Persistent build | Exact Privacy Preview fingerprint; persistent AI task; checksum-safe application; provenance fingerprints; local verification; uniquely compatible direct deterministic mappings auto-approve only when lossless and risk-free | Component/API coverage plus full browser matrix |
| Decisions | Queue + focused inspector, filters, one-by-one mode, scoped shortcuts, evidence/consequence/artifacts, checksum conflict recovery | Component/API coverage plus full browser matrix |
| Canvas | Same Integration/decision data; read-only dynamically loaded graph; semantic table equivalent | Component/model coverage plus passing grouped 500×500 and bundle gates |
| Tests | Current checksum-bound local runs; explicit rerun; automatic runs after build/consequential mutations | Component/API coverage |
| Versions | Existing personal/team approvals, checksum policy, semantic impact, immutable publication | Governance/API/component coverage plus full browser matrix |
| Delivery | Real compiler-backed manifest and streamed ZIP download | API/component coverage plus full browser matrix |

## Domain, schema, and API compatibility

### Public domain

`@morphism/domain` publishes strict Zod schemas for Integration summaries/details/readiness/endpoints, onboarding, creation drafts, decisions/resolutions/conflicts, rules, verification, activity, capabilities, external-call previews, export manifests, and package metadata.

The canonical readiness precedence is archived, drafting, needs review, tests failing, update available, ready for live verification, ready. A ready unpublished draft emits `approve_version`; a published version emits `download_package`. Current production capabilities cannot emit `create_pull_request` or `run_live_verification`.

### Migration 0010

Migration `0010` adds, without renaming existing tables:

- `integration_metadata`;
- `integration_creation_drafts`;
- `integration_rules`;
- `integration_rule_snapshots`;
- `integration_verification_runs`.

It backfills existing adapters into Integration metadata, preserves foreign keys and cascades, stores the hidden default Collection ID in `system_state`, and is idempotent. The upgrade test reconstructs a `0009`-shape database, migrates twice, checks backfill/schema version, and exercises an invalid foreign key.

### API façade

The façade is additive. Integration lifecycle, creation draft, intent preview/interpretation, build, readiness, decisions, rules, verification, activity, capabilities, versions, manifest, and download routes sit beside retained legacy routes. Version actions redirect with `307` to existing active-draft governance endpoints. Source and destination acquisition deliberately reuse adapter/source/target routes.

### Deletion and export

Permanent Integration deletion requires `DELETE`, is limited to draft-only Integrations, and is blocked by published/superseded versions, executions, or active AI work. File cleanup is constrained to Morphism-owned retained/temp roots and uses rollback-safe tombstones plus startup reconciliation.

Browser package export requires a published version, validates normalized relative paths, streams a ZIP from a mode-`0600` temp file, adds a package checksum header, records an audit event, and cleans the temporary archive. Default output is sanitized. Value-bearing output requires raw-data access.

## Security and privacy assessment

### Preserved controls

- Local loopback boundary, configured mutation origins, strict local session cookie, server-side roles, and independent raw-data permission.
- Provider keys remain write-only; session keys stay in memory; optional persisted secrets use domain-separated AES-256-GCM under `MORPHISM_MASTER_KEY`.
- Provider verification is bound to the current provider/model/endpoint/configuration and secret fingerprint. Replacement invalidates verification.
- External provider calls require an explicit server-generated preview and one-use confirmation token bound to actor, Integration/provider revision, operation, and request fingerprint.
- Privacy Preview excludes secrets, restricted, and never-shareable fields, tokenizes default samples, and requires the exact fresh fingerprint.
- Sensitive and never-shareable `commonValues` are masked during profiling. Browser presenters remove paths for every actor and value-bearing profile/contract/schema/clarification/test/drift data for raw-restricted actors.
- AI and activity records retain fingerprints/usage/status, not raw prompts, raw responses, secrets, filesystem paths, or hidden reasoning.
- Default project/package exports are sanitized; explicit value-bearing export requires raw-data permission.
- Startup cleanup removes only expired, unreferenced runtime-owned temp inputs. Hard-delete tombstones are reconciled without sweeping referenced retained files.

### Security review result

The diff scan found two low-severity/P3 variants of the same permission-boundary problem: restricted clarification question/reason/context could reach a raw-restricted reviewer through Versions or Decisions, including decision success/conflict presentation. The centralized clarification presenter and every affected façade response were updated to emit neutral copy, empty restricted context, no answer, and no enum/default/examples. Focused HTTP authorization and privacy regression tests passed after remediation.

The canonical diff-focused security scan finalized successfully with complete coverage and zero surviving reportable findings. Its deterministic contract contains `scan-manifest.json`, `findings.json`, `coverage.json`, and `report.md` for target revision `4c645d5dccd5c811f6d6312051240607ba4e1368`; the two P3 presentation-boundary candidates were remediated before finalization.

### Residual risk

- The product trusts the local OS account and process boundary; it is not a hardened hosted isolation boundary.
- A user can approve a plausible but incorrect provider suggestion. Closed schemas, evidence, decisions, tests, and immutable approval reduce but do not remove semantic review risk.
- SSD snapshots/backups may retain deleted blocks; documentation does not claim forensic erasure.
- Custom OpenAI-compatible endpoints retain normal remote-provider risk after SSRF, redirect, scheme, credential, and private-address controls.

## Accessibility evidence

Implemented controls include skip navigation, semantic landmarks/headings, visible focus, Radix focus restoration, labeled status beyond color, keyboard Decision navigation disabled inside typing controls, mobile sheet navigation, reduced-motion configuration, and a semantic Canvas table.

The real-browser suite enumerates 19 production screens and runs `@axe-core/playwright` with serious/critical violations as failures. Responsive projects cover 768×1024 and 390×844; target checks reject standalone interactive targets below 24×24 CSS pixels. The intended product threshold remains 44px for primary mobile controls.

| Gate | Final result |
|---|---|
| Serious/critical axe violations | 0; accessibility suite passed 38/38 |
| Keyboard-complete onboarding/decision/version/export flows | Full E2E matrix passed 214/214 |
| Visible focus and no color-only status | Accessibility suite passed 38/38 |
| Reduced-motion parity | Full E2E matrix passed 214/214 |
| Canvas visual/list parity | Full E2E and performance matrices passed |
| Mobile overflow and touch targets | Responsive suite passed 30/30 |

Automated axe checks do not replace the final manual keyboard and visual review.

## Screenshot index

The following files exist in the worktree and represent the complete 19-screen 1440×1000 comfortable-light and compact-dark catalogs. `build-unavailable` is an honest missing-provider boundary, not a fabricated successful build.

| Screen | Light comfortable | Dark compact |
|---|---|---|
| Landing | [light](../apps/web/e2e/__screenshots__/visual-1440-light-comfortable/visual.spec.ts/landing.png) | [dark](../apps/web/e2e/__screenshots__/visual-1440-dark-compact/visual.spec.ts/landing.png) |
| Provider onboarding | [light](../apps/web/e2e/__screenshots__/visual-1440-light-comfortable/visual.spec.ts/provider-onboarding.png) | [dark](../apps/web/e2e/__screenshots__/visual-1440-dark-compact/visual.spec.ts/provider-onboarding.png) |
| Integration library | [light](../apps/web/e2e/__screenshots__/visual-1440-light-comfortable/visual.spec.ts/integration-library.png) | [dark](../apps/web/e2e/__screenshots__/visual-1440-dark-compact/visual.spec.ts/integration-library.png) |
| Intent | [light](../apps/web/e2e/__screenshots__/visual-1440-light-comfortable/visual.spec.ts/intent.png) | [dark](../apps/web/e2e/__screenshots__/visual-1440-dark-compact/visual.spec.ts/intent.png) |
| Endpoint confirmation | [light](../apps/web/e2e/__screenshots__/visual-1440-light-comfortable/visual.spec.ts/endpoint-confirmation.png) | [dark](../apps/web/e2e/__screenshots__/visual-1440-dark-compact/visual.spec.ts/endpoint-confirmation.png) |
| Source contract | [light](../apps/web/e2e/__screenshots__/visual-1440-light-comfortable/visual.spec.ts/source-contract.png) | [dark](../apps/web/e2e/__screenshots__/visual-1440-dark-compact/visual.spec.ts/source-contract.png) |
| Destination contract | [light](../apps/web/e2e/__screenshots__/visual-1440-light-comfortable/visual.spec.ts/destination-contract.png) | [dark](../apps/web/e2e/__screenshots__/visual-1440-dark-compact/visual.spec.ts/destination-contract.png) |
| Optional creation context | [light](../apps/web/e2e/__screenshots__/visual-1440-light-comfortable/visual.spec.ts/context.png) | [dark](../apps/web/e2e/__screenshots__/visual-1440-dark-compact/visual.spec.ts/context.png) |
| Build provider boundary | [light](../apps/web/e2e/__screenshots__/visual-1440-light-comfortable/visual.spec.ts/build-unavailable.png) | [dark](../apps/web/e2e/__screenshots__/visual-1440-dark-compact/visual.spec.ts/build-unavailable.png) |
| Overview | [light](../apps/web/e2e/__screenshots__/visual-1440-light-comfortable/visual.spec.ts/overview.png) | [dark](../apps/web/e2e/__screenshots__/visual-1440-dark-compact/visual.spec.ts/overview.png) |
| Decisions | [light](../apps/web/e2e/__screenshots__/visual-1440-light-comfortable/visual.spec.ts/decisions.png) | [dark](../apps/web/e2e/__screenshots__/visual-1440-dark-compact/visual.spec.ts/decisions.png) |
| Canvas | [light](../apps/web/e2e/__screenshots__/visual-1440-light-comfortable/visual.spec.ts/canvas.png) | [dark](../apps/web/e2e/__screenshots__/visual-1440-dark-compact/visual.spec.ts/canvas.png) |
| Tests | [light](../apps/web/e2e/__screenshots__/visual-1440-light-comfortable/visual.spec.ts/tests.png) | [dark](../apps/web/e2e/__screenshots__/visual-1440-dark-compact/visual.spec.ts/tests.png) |
| Context & Rules | [light](../apps/web/e2e/__screenshots__/visual-1440-light-comfortable/visual.spec.ts/rules.png) | [dark](../apps/web/e2e/__screenshots__/visual-1440-dark-compact/visual.spec.ts/rules.png) |
| Versions | [light](../apps/web/e2e/__screenshots__/visual-1440-light-comfortable/visual.spec.ts/versions.png) | [dark](../apps/web/e2e/__screenshots__/visual-1440-dark-compact/visual.spec.ts/versions.png) |
| Export | [light](../apps/web/e2e/__screenshots__/visual-1440-light-comfortable/visual.spec.ts/export.png) | [dark](../apps/web/e2e/__screenshots__/visual-1440-dark-compact/visual.spec.ts/export.png) |
| Connections | [light](../apps/web/e2e/__screenshots__/visual-1440-light-comfortable/visual.spec.ts/connections.png) | [dark](../apps/web/e2e/__screenshots__/visual-1440-dark-compact/visual.spec.ts/connections.png) |
| Activity | [light](../apps/web/e2e/__screenshots__/visual-1440-light-comfortable/visual.spec.ts/activity.png) | [dark](../apps/web/e2e/__screenshots__/visual-1440-dark-compact/visual.spec.ts/activity.png) |
| Settings | [light](../apps/web/e2e/__screenshots__/visual-1440-light-comfortable/visual.spec.ts/settings.png) | [dark](../apps/web/e2e/__screenshots__/visual-1440-dark-compact/visual.spec.ts/settings.png) |

The visual matrix passed 114/114 with zero diffs: all 19 screens across 1440×1000 comfortable light, 1440×1000 compact dark, 1280×800, 768×1024, and 390×844 light/dark projects. These baselines predate the final narrow cache/prefetch-only fix; the focused real-API/navigation smoke passed 3/3 afterward with zero client errors.

## Performance and bundle comparison

Historical evidence recorded approximately 493.7 KB gzip for Mapping Studio and 19.0 KB gzip shared CSS. The revamp removes Streamdown, Mermaid, math, and syntax-highlighting packages from the web application dependency list. React Flow is dynamically imported from `canvas-route.tsx`; the default Decisions route has no React Flow import. Motion is provided once through `LazyMotion`.

The production bundle and performance gates recorded:

- Decisions is smaller than the historical Mapping Studio baseline;
- React Flow is absent from all non-Canvas route chunks;
- removed evidence-rendering libraries are absent from non-owning routes;
- queue/filter interaction is below 200ms;
- 500-row Integration and grouped 500×500 Canvas fixtures remain usable;
- hidden/offline/terminal polling has no idle loop.

- Decisions initial gzip: 284,838 bytes, below the historical 493.7 KiB Mapping Studio baseline.
- Decisions CSS gzip: 17,395 bytes, below the historical approximately 19.0 KiB shared CSS baseline.
- Canvas initial gzip: 281,612 bytes; route-lazy React Flow adds 57,855 bytes of JavaScript and 2,649 bytes of CSS only on Canvas.
- Performance suite: 3/3, covering the 500-item decision queue, 500-row Integration library, and grouped 500×500 Canvas fixture.

## File-area summary

This is the complete implementation-area inventory. The exact path-by-path manifest will be generated from the final commit after stabilization commit synthesis.

| Area | Files and responsibility |
|---|---|
| Canonical/research docs | Approved master spec and brand source, source register, product-pattern research, component shortlist/ledger, design direction scorecard, route parity, screen-state matrix, test-fixture contract, evidence index |
| Shared domain | `packages/domain/src/integration.ts` and tests: Integration schemas, readiness/next action, substantive diff, decisions, rules, verification, capabilities, export |
| Database | Migration/schema/repositories plus `integrations.ts`, `temp-cleanup.ts`, and tests: additive tables, creation state, rules/snapshots, verification, deletion, startup reconciliation, sanitized portability |
| Provider SDK | Bounded intent/rule interpretation, closed output schemas, provenance, provider tests |
| Profiler/pipeline | Sensitive common-value masking and verification/build regression coverage |
| API | Integration routes/service/confirmations, centralized privacy presenters, provider revision/test transport, authorization/facade/privacy/decision tests, retained route integration |
| Web route architecture | Product/workspace route groups, onboarding and Integration routes, Activity/Connections/Settings, loading/error/not-found boundaries, safe login continuation, legacy compatibility routes |
| Frontend foundation | Semantic token/theme/foundation/shell styles, pre-paint preferences, Query client, shared API client, ProductProviders/ProductShell, accessible owned UI primitives |
| Onboarding features | Provider setup, intent/confirmation, contract acquisition, optional context, Privacy Preview, persistent build/progress |
| Workspace features | Integration library/overview, Decisions, Canvas, Tests, Rules, Versions, Export |
| Consolidated surfaces | Connections capability disclosure, Activity aggregation/execution detail, Settings navigation/provider/privacy/workspace/portability |
| Browser verification | Playwright runtime, seeded/test-only provider transports, screen catalog, journey/legacy/navigation/preferences/responsive/a11y/visual specs, screenshots |
| Cleanup | Removed design-lab route/components; removed old workspace navigation/theme toggle and heavyweight AI message rendering; replaced pages reduced to redirects/aliases where parity exists |
| Workspace configuration | Package scripts/dependencies, lockfile, Next config, Vitest setup, ESLint coverage |

## Verification commands

The following results were recorded from the stabilization tree. `pnpm check` runs lint, typecheck, test, and build in sequence.

| Command | Result |
|---|---|
| `pnpm lint` | Passed as part of final `pnpm check` |
| `pnpm typecheck` | Passed as part of final `pnpm check` |
| `pnpm test` | Passed as part of final `pnpm check` |
| `pnpm build` | Passed as part of final `pnpm check` |
| `pnpm check` | Passed |
| `pnpm --filter @morphism/web test:ui` | Passed, 192/192 |
| `pnpm --filter @morphism/web test:e2e` | Passed, 214/214 before the final narrow cache/prefetch fix; focused real-API/navigation smoke passed 3/3 afterward with zero client errors |
| `pnpm --filter @morphism/web test:a11y` | Passed, 38/38; zero serious/critical violations |
| `pnpm --filter @morphism/web test:visual` | Passed, 114/114; zero diffs |
| Responsive browser gate | Passed, 30/30 |
| Performance browser gate | Passed, 3/3 |
| `pnpm audit --prod` | Passed; no vulnerabilities |
| `git diff --check` | Passed after evidence synchronization |

Recorded focused security remediation check:

```text
pnpm --filter @morphism/api exec vitest run \
  src/privacy.test.ts src/integration-authorization.test.ts \
  src/integration-facades.test.ts --reporter=dot

3 files, 16 tests passed
```

The API package typecheck and lint also passed after that remediation, and the final root `pnpm check` passed.

## Known limitations and incomplete evidence

1. GitHub PR creation is not implemented. Export completes through a real package download.
2. Business API/database connections and production live verification are not implemented. The live-call confirmation UI is exercised only with an environment-gated test fixture.
3. OpenAPI, Postman, documentation URL, and database schema acquisition are unavailable disclosures, not interactive actions.
4. Session-only BYOK credentials intentionally require re-entry after API restart.
5. `/privacy` and `/settings/team` render compatibility aliases instead of HTTP redirects. Execution/audit redirects do not preserve planned type filters, and setup/source legacy routes land on Overview.
6. Theme/density controls are available in the shell; there is no dedicated `/settings/preferences` page.
7. The complete browser matrices were run before the last narrow cache/prefetch-only fix; the focused real-API/navigation smoke passed afterward, but the full matrices were not rerun.
8. The final full browser matrices predate the narrow cache/prefetch-only fix, as noted above; final focused browser coverage passed afterward. Branch publication and the stacked repository pull request are release mechanics, not product capabilities.

## Focused commit history

The following commits already exist on the revamp branch:

| Commit | Subject |
|---|---|
| `54ba846` | `docs: add ui revamp source of truth` |
| `df11f4b` | `test: establish revamp research and browser gates` |
| `b5b4919` | `feat(web): establish production workspace foundation` |
| `2f80d02` | `feat(web): deliver byok integration creation flow` |
| `a79d19d` | `feat(core): add integration domain and secure persistence` |
| `7c1ad8f` | `feat(web): add exception-first integration workspace` |
| `7f5db63` | `feat(web): consolidate activity connections and settings` |
| `9e8b55b` | `feat(ai): add bounded intent and rule interpretation` |
| `cd80013` | `feat(web): guard provider interpretation calls` |
| `4c645d5` | `fix(web): surface structured api errors` |
| `c5dd3fb` | `fix(core): harden integration lifecycle invariants` |
| `eace2f2` | `fix(web): stabilize production revamp handoff` |

The final evidence synchronization is committed after this recorded source history.

## Pull request

Intended initial base: `codex/fix-ai-mapping-analysis`, retarget to `main` after that base lands.
Pull request URL: [hemang-doshi/morphism#2](https://github.com/hemang-doshi/morphism/pull/2).

No GitHub product integration is implied by this repository pull request; the shipped application itself does not create GitHub pull requests.
