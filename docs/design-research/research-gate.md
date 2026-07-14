# UI research gate

Gate date: 2026-07-14
Result: **Passed — research decisions and final design evidence recorded**

This record freezes the component and visual-direction decisions without reopening ordinary design choices. The research gate is complete: the selected production direction has an approved six-project visual matrix, accessibility evidence, responsive evidence, and an implemented test-only provider boundary. This is not the production release gate; the complete end-to-end suite and repeated final repository commands are recorded separately only after the coordinator completes them.

## Evidence reviewed

- Canonical Morphism master specification and approved brand source of truth.
- Complete current route/page/style inventory and current Next route bundle diagnostics.
- Current domain/API/database/security/test audit, including versioning, execution, export, raw-data permissions, provider boundaries, and legacy deep links.
- Official documentation/registries for ShadCN, Radix, Motion, React Flow, Magic UI, Aceternity UI, 21st.dev, Playwright, and axe integrations.
- Developer-product interaction audits for queue hierarchy, build readiness, environment confirmation, review/version history, contextual technical depth, and concise onboarding.
- Three implementation-level design-lab directions using one shared typed Morphism fixture across all required representative surfaces and state variants.

## Evidence status

| Required evidence | Status | Evidence or blocker |
|---|---|---|
| Canonical repository/route/API/privacy audit | Recorded | `morphism-current-ui-audit.md` and `route-capability-parity.md` |
| Official component research and license/source traceability | Recorded | `component-shortlist.md`, `component-ledger.md`, and `source-register.md` |
| Six-product interaction research | Recorded | `developer-product-patterns.md`; primary public sources are linked per row |
| Exact three-direction lab and weighted seven-factor decision | Recorded | Experiment removed after selection; scorecard retained in `visual-direction-decision.md` |
| Historical legacy baseline | Documented limitation | The pre-revamp UI was not captured and has not been reconstructed; before/after IA evidence uses the repository and route audits instead |
| Six-project final visual matrix | **Passed** | 114 approved snapshots: 19 screens across 1440 light comfortable, 1440 dark compact, 1280 light comfortable, 768 light comfortable, 390 light comfortable, and 390 dark compact; a deterministic rerun produced no diffs |
| Accessibility and client-error matrix | **Passed** | 38/38 desktop/mobile screen cases, zero serious or critical axe violations, and no console, page, or hydration errors |
| Responsive behavior matrix | **Passed** | 30/30 responsive cases across the configured browser/viewport coverage |
| Canonical browser journeys | Release verification in progress | The fixture-backed suite exists, but this research record does not claim the currently running complete end-to-end command |
| In-process test provider transport | **Implemented, test-only** | Enabled only by test configuration; it exercises provider boundaries without creating a production provider, connector, live call, or GitHub capability |
| Final lint/typecheck/unit/build/check and full browser gate | Release verification in progress | Earlier scoped results are not promoted here; repeated final commands belong in the final evidence report |

## Gate decisions

| Gate | Result | Binding condition |
|---|---|---|
| Accessible primitive foundation | Adopt decision | ShadCN source is owned locally and Radix semantics/focus behavior must be preserved and tested |
| Semantic tokens and themes | Adopt decision | No registry palette survives; light/dark/system, density, pre-paint sync, focus, forced-colors, and reduced motion require final evidence |
| Motion runtime | Adopt decision | Motion is the only JS animation runtime; use `LazyMotion`/`m`; simple hover/focus remains CSS; no infinite core-route animation |
| Signature compiler motif | Adapt decision | Owned contract blocks + SVG/Motion paths + compiler core + verified destination; textual equivalent always present |
| React Flow | Conditional adoption | Canvas only, route-lazy, read-only, semantic table equivalent, no free-form graph-builder behavior, no dependency in other chunks |
| Magic UI | Conditional adaptation | Only clearly licensed source/concepts; owned/rethemed/simplified; source notice recorded; no runtime dependency required |
| Aceternity UI | Reject | Current candidates add licensing/accessibility/adaptation burden without unique product value |
| 21st.dev | Research only | Marketplace composition may inform hierarchy; direct code copy is disallowed without per-component license verification |
| WebGL/shaders | Reject | No core-route use; current landing need is satisfied with SVG/CSS/Motion |
| Shared server-state layer | Adopt decision | TanStack Query is limited to server state; no global client-domain store; typed keys, cancellation, bounded retry, no mutation retry |
| Browser and accessibility test stack | Adopted and evidenced | Playwright owns the server/runtime, runs one worker until worker isolation exists, fails warnings/errors/hydration, and has axe gates; visual, accessibility, and responsive matrices passed, while the full journey command remains a separate release gate |

## Screen-level adoption gate

No researched component can enter a production route until all answers are yes:

- Does it solve a user job present in the canonical flow?
- Is the underlying action backed by a real API/capability?
- Is source/license use documented and permitted?
- Are keyboard order, names, descriptions, focus restoration, error linkage, zoom, touch, and screen-reader output correct?
- Does it work in light/dark, comfortable/compact, 390px width, and reduced motion?
- Does it expose loading, empty, partial, error, unavailable, and permission states as applicable?
- Is its route/bundle impact measured and isolated?
- Does it avoid provider secrets, raw responses, hidden reasoning, raw values, and filesystem paths?
- Is there a focused test proving the behavior rather than a snapshot alone?

## React Flow continuation gate

React Flow remains adopted only if the production Canvas fixture demonstrates all of the following:

1. grouped 500-source × 500-destination data remains responsive;
2. React Flow code is absent from every non-Canvas first-load chunk;
3. nodes are non-draggable and edges are noninteractive unless they focus a real decision;
4. keyboard traversal is bounded and does not create hundreds of meaningless tab stops;
5. the synchronized semantic list/table supports every inspection and decision navigation task;
6. reduced motion stops animated edges and the diagram remains understandable;
7. a load/runtime failure leaves the Integration workspace usable.

If any condition fails, replace the Canvas renderer with an owned grouped SVG/HTML inspection view while retaining the same view model and semantic table.

## Performance budgets

- Decisions must be smaller than the current 2,252,427-byte uncompressed Mapping first-load baseline.
- React Flow, Streamdown, Mermaid, math, and syntax-highlighting packages must be absent from Decisions and all routes that do not own them.
- Shared CSS must decrease from the current 97,029-byte uncompressed artifact or have an evidence-backed explanation.
- Queue/filter feedback is under 200 ms with 500 Integrations/decisions.
- No idle elapsed-time render loop or polling continues when a page is hidden, offline, unmounted, or in a terminal state.
- No core route uses WebGL, continuous glow, or animation that consumes idle CPU.

## Research-to-implementation trace

| Research conclusion | Implementation evidence |
|---|---|
| Product object is Integration | Integration façade schemas/API and all visible route/copy tests |
| Default is exception-first | Decisions presenter tests and “full review” opt-in interaction |
| Canvas is optional | Overview/Decisions complete without Canvas; lazy chunk and semantic parity tests |
| AI is mandatory and BYOK | Onboarding route guard, verified-revision boundary, and test-only provider transport |
| Delivery is capability-honest | Download implementation and capability presenters; GitHub/live controls remain absent without real capability support |
| Production requires stronger confirmation | External-call preview schema and staging/production confirmation fixtures that never enable production capability |
| Approved versions are immutable | Existing governance tests plus façade/checksum tests |
| Privacy boundary is architectural | Central presenter/redaction/export/path tests, not UI hiding |

## Final gate status

The research gate is closed: the source register, selected direction, removed design lab, complete 114-snapshot index, 38-case accessibility matrix, 30-case responsive matrix, and test-only provider boundary are recorded. Production acceptance remains separate and cannot be inferred from this document until the coordinator records the complete end-to-end and final repository gates. This record cannot waive a failed behavior, privacy, accessibility, bundle, browser, or legacy-parity test.
