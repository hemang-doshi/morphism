# Morphism UI/UX Revamp — Research and Implementation Specification

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recommended) or `superpowers:executing-plans` to implement this plan task-by-task. Track all execution steps with checkboxes and preserve review gates between independently testable workstreams.

> **Target executor:** Sol Ultra Reasoning operating autonomously with repository access, browser research, component-registry/MCP access, terminal access, and subagents.
>
> **Required execution method:** Research first, synthesize a visual direction, then implement in reviewable phases. Do not stop at research, wireframes, prototypes, or a partial reskin. Deliver a fully working UI/UX revamp integrated with the existing Morphism application.
>
> **Required companion artifact:** `morphism_brand_pack_source_of_truth.html`. Treat that file and this specification as the canonical product and brand requirements. When they appear to conflict with existing UI copy or information architecture, the brand pack and this specification win unless preserving data or security behavior requires an explicit compatibility layer.

## Plan header

**Goal:** Replace Morphism’s current architecture-exposing interface with a polished, exception-first Integration workspace that guides first-time users from mandatory BYOK provider setup through Integration creation, semantic review, verification, versioning, and Git-first delivery.

**Architecture:** Preserve the proven compiler, privacy, persistence, audit, versioning, execution, and export systems. Introduce a user-facing Integration facade over the existing Project/Adapter backend model, decompose the oversized Mapping Studio into focused feature modules, add a coherent design system, and expose advanced evidence only through progressive disclosure. Use one shared Integration state model so the queue, canvas, tests, rules, versions, activity, and export views cannot drift.

**Existing stack to preserve:** pnpm 11, Node 24+, Turborepo, Next.js App Router 16, React, TypeScript 5.9, Tailwind CSS 4, ShadCN, Radix, Lucide, TanStack Virtual, Vitest, Fastify, SQLite/Drizzle, the AI SDK, the current worker, and the current domain packages.

**Likely additions, subject to the research gate:** Motion for React for state-driven animation; `@xyflow/react` for the optional detailed canvas; React Testing Library, Playwright, and axe tooling for UI verification. Do not add a global state library or animation dependency without an explicit decision record showing why existing React and server state are insufficient.

---

# 1. Executor operating contract

## 1.1 Autonomy

Work autonomously. Do not ask the user to make ordinary design, library, naming, layout, or implementation decisions that are already constrained by this specification. Make the decision, record the rationale, and continue. Ask only when blocked by unavailable credentials, a destructive migration that cannot be made backward-compatible, or a direct contradiction between canonical requirements.

## 1.2 Required work modes

Use parallel subagents only for independent work. Recommended initial allocation:

1. **Repository and domain audit:** routes, APIs, schema, existing features, compatibility risks, test commands, and current visual debt.
2. **Component and visual research:** ShadCN registry, Aceternity UI, Magic UI, 21st.dev, Motion, React Flow, and best-in-class developer products.
3. **UX, content, and accessibility audit:** information architecture, flow integrity, keyboard behavior, state copy, screen-reader and reduced-motion requirements.
4. **Testing and performance plan:** unit, interaction, end-to-end, visual, accessibility, bundle, and responsiveness gates.

The coordinator must synthesize these outputs into one direction before implementation. During implementation, use fresh subagents for bounded workstreams, review every result, and never allow two subagents to modify the same files concurrently.

## 1.3 Branch and commit discipline

Create an isolated branch or worktree named:

```text
codex/morphism-ui-revamp
```

Use small, meaningful commits. Recommended commit sequence:

```text
docs: add Morphism redesign research and route plan
feat(web): add Morphism design tokens and application shell
feat(api): add integration facade and onboarding status
feat(web): add mandatory provider onboarding
feat(web): add adaptive integration library and creation flow
feat(web): add exception-first integration workspace
feat(web): add source-to-destination canvas
feat(web): redesign verification rules versions and export
feat(web): consolidate activity connections and settings
feat(web): revamp Morphism landing experience
test(web): add accessibility visual and journey coverage
refactor(web): remove legacy architecture-exposing surfaces
```

Do not combine the entire redesign into one unreviewable commit.

## 1.4 Do not ship a visual fake

Every visible primary action must do one of the following:

- perform a real supported action;
- navigate to a real implemented screen;
- explain why the capability is unavailable;
- be feature-gated and absent from production UI.

Do not ship dead buttons, fake GitHub success states, fabricated test results, simulated provider verification, nonfunctional connector cards, or placeholder charts. Do not use lorem ipsum, `TODO`, `TBD`, or “coming soon” inside core task flows.

## 1.5 Preservation requirements

The redesign must preserve or improve:

- raw-file local processing and retention rules;
- provider-key security and write-only behavior;
- Privacy Preview fingerprint integrity;
- AI task persistence, retries, cancellation, and validated structured output;
- deterministic mapping and bounded transform runtime;
- source profiling, validation, reconciliation, fixtures, and test gating;
- immutable approved/published contract versions;
- audit evidence, approvals, clarification items, and drift handling;
- execution and export behavior;
- dark theme, keyboard accessibility, and local/offline operation.

The redesign may hide these mechanisms by default. It may not weaken them.

---

# 2. Canonical product decisions

The following decisions are approved. Do not reopen them during research.

1. The primary persona is an **integration engineer**.
2. The primary job is turning an unfamiliar partner file, API contract, sample, or schema into a working internal Integration quickly.
3. The user-facing product object is **Integration**. “Adapter” may remain an internal or generated-artifact term.
4. V1’s primary interaction shape is **one source → one destination**.
5. The internal architecture must remain extensible to multiple sources and destinations later.
6. New Integration creation begins with a natural-language goal and then confirms the detected source and destination.
7. API onboarding is flexible but contract-first: OpenAPI, Postman, samples, documentation, or a live connection when supported.
8. The default automation model is **autopilot with exception review**.
9. AI is mandatory for the core experience because semantic ambiguity cannot be resolved deterministically.
10. BYOK provider connection is mandatory during first-time onboarding.
11. All supported providers are presented neutrally; no provider is framed as the “correct” choice.
12. Home is adaptive: first-time users continue creation; returning users see an Integration library.
13. Creation is guided; after source and destination are understood, the user enters a persistent workspace.
14. The Integration workspace defaults to an exception queue.
15. A detailed Source → Destination canvas is available as an optional alternate view.
16. Exception review uses a full queue plus a focused panel and an optional one-by-one review mode.
17. Safe local tests run automatically; live calls require explicit confirmation.
18. V1 is code-first; hosted deployment is a future expansion.
19. TypeScript is the polished default compiler target; compiler architecture remains language-agnostic.
20. One generated core supports library, CLI, HTTP, and worker entry points.
21. Context and requirements are optional at setup, encouraged early, and editable later.
22. Natural-language rules compile into structured, inspectable, versioned policies.
23. High-confidence contract updates apply automatically only inside a new draft version.
24. Contract refresh is always manual-capable and may also be monitored automatically when supported.
25. Live credentials are reusable and environment-aware: development, staging, production.
26. Collaboration is individual-first with lightweight review handoff.
27. Delivery is Git-first with direct download always available.
28. Generated code has a regenerable core and protected human extension points.
29. Common logic can be authored in Morphism; arbitrary TypeScript belongs in repository extension points.
30. AI activity uses progressive disclosure.
31. Interface density is adaptive, comfortable by default, compact in Expert mode.
32. Visual personality combines developer-native credibility with a modern intelligence workspace.
33. Theme follows the system, with light mode as the primary design reference.
34. Signature motif: contracts enter, transformation paths pass through a Morphism compiler core, and verified output emerges.
35. The complete wow arc is: instant draft → intelligent review → automatic verification → production-ready GitHub pull request.

## 2.1 North-star product promise

> **Morphism does the integration work. The engineer reviews only the decisions that require engineering judgment.**

Every screen must reinforce this promise.

## 2.2 Experience principles

- **Simple by default.** Show the next meaningful task, not the internal subsystem.
- **Powerful on demand.** Full schemas, evidence, transforms, test fixtures, diagnostics, and generated code remain accessible.
- **Transparent when consequential.** Business-impacting assumptions are visible, reversible, and evidence-backed.
- **Autopilot, not abdication.** Morphism performs routine work but preserves human approval at semantic and external-effect boundaries.
- **One state, many views.** Queue, canvas, tests, rules, versions, and export represent the same Integration state.
- **Confidence through evidence.** Show conclusions and supporting signals, never theatrical chain-of-thought.
- **Code ownership is a feature.** The output belongs to the engineer and their repository.
- **Safety is contextual.** Local verification is automatic; live or production effects are explicit.

---

# 3. Current repository baseline and mandatory refactor targets

## 3.1 Confirmed stack and structure

The repository is a pnpm/Turborepo TypeScript monorepo:

```text
apps/web      Next.js App Router interface
apps/api      Fastify local API
apps/worker   persistent local worker
apps/cli      local and CI CLI
packages/*    domain, database, parser, runtime, provider, and related packages
```

The web package already includes Next.js, React, Tailwind 4, ShadCN, Radix, Lucide, TanStack Virtual, the AI SDK, and Streamdown-related packages. Use these foundations.

## 3.2 Existing routes and files that must be audited

At minimum inspect:

```text
apps/web/app/layout.tsx
apps/web/app/page.tsx
apps/web/app/styles.css
apps/web/app/theme-toggle.tsx
apps/web/app/workspace-nav.tsx
apps/web/app/lib/api.ts
apps/web/app/dashboard/page.tsx
apps/web/app/projects/[projectId]/page.tsx
apps/web/app/adapters/[adapterId]/setup/page.tsx
apps/web/app/adapters/[adapterId]/source/page.tsx
apps/web/app/adapters/[adapterId]/mapping/page.tsx
apps/web/app/settings/page.tsx
apps/web/app/privacy/page.tsx
apps/web/app/executions/page.tsx
apps/web/app/audit/page.tsx
```

Discover and record every other adapter quality, review, test, publish, version, execution, and export route before designing redirects.

## 3.3 Existing backend/domain capabilities to reuse

The database already models organizations, users, memberships, projects, adapters, source artifacts, target schemas, contract versions, clarification items, approvals, audit events, mapping memory, AI providers, AI analysis tasks, AI calls, executions, and jobs. The domain already implements most of the hard compiler and governance functionality.

The redesign must use these capabilities instead of inventing parallel state.

## 3.4 Required architecture correction

The current `apps/web/app/adapters/[adapterId]/mapping/page.tsx` is approximately 1,300 lines and owns domain types, source and target virtualization, mapping state, undo/redo, autosave, provider selection, Privacy Preview, AI task polling, proposal review, detailed transform editing, evidence, risks, and issue navigation.

This is a critical refactor target. The final page route must become composition-only. No new page component should contain the entire feature implementation.

Required decomposition:

```text
features/integrations/
  api/
  model/
  hooks/
  components/
features/decisions/
features/canvas/
features/evidence/
features/testing/
features/rules/
features/versions/
features/export/
features/onboarding/
features/connections/
features/activity/
```

A page should fetch/resolve route identity, render a feature shell, and delegate behavior to focused modules.

## 3.5 Product vocabulary migration

User-facing vocabulary must change:

```text
Project        → hidden internal grouping or workspace collection
Adapter        → Integration
Mapping Studio → Decisions or Canvas, depending on view
Quality Workbench → Tests
Privacy Console → privacy controls and evidence within Settings/Activity/contextual drawers
Executions     → Activity and live verification history
Publish        → Approve version / Integration ready
Compile adapter → Build Integration / Generate package
```

Do not destructively rename database tables during this redesign. Create an Integration facade over existing adapters and preserve compatibility routes. The backend may continue using `adapterId`; the web application should use `integrationId` in feature-facing TypeScript types and route semantics.

---

# 4. Mandatory research specification

No production implementation begins until the research artifacts in this section exist and pass the research gate. Research must inform visual execution, not reopen product decisions.

## 4.1 Repository UX audit

Create:

```text
docs/design-research/morphism-current-ui-audit.md
```

It must contain:

- complete current route inventory;
- current page/component dependency map;
- screenshots of populated and empty states in light and dark themes;
- current navigation and domain vocabulary;
- every place internal architecture leaks into primary UX;
- every important capability that risks being lost in simplification;
- keyboard, responsive, loading, error, and empty-state gaps;
- current bundle and route-level performance observations;
- a migration table mapping every existing route to keep, replace, redirect, or remove;
- a list of API additions genuinely required for the new UX;
- a list of features that must be feature-gated rather than faked.

## 4.2 Competitive pattern research

Research current versions of at least six high-quality developer products. Include products known for different strengths, such as:

- Linear: hierarchy, keyboard interaction, dense/calm balance;
- Vercel: build/deployment progress, readiness, logs, status;
- Supabase: developer-facing navigation and data detail;
- Resend: onboarding simplicity and developer trust;
- Stripe or WorkOS: integration setup, credentials, environments, and explicit live-mode boundaries;
- Raycast or GitHub: command interaction, review, and handoff.

Do not copy their branding. Extract reusable interaction patterns and explicitly state what is inappropriate for Morphism.

Create:

```text
docs/design-research/developer-product-patterns.md
```

For each product record:

- pattern observed;
- why it works;
- whether Morphism should adopt, adapt, or reject it;
- the exact Morphism screen where it applies;
- accessibility or complexity risk.

## 4.3 Component ecosystem research

Research current official documentation and registries for:

1. **ShadCN:** mandatory base primitives and open-code composition model.
2. **Aceternity UI:** candidate animated backgrounds, file upload, multi-step loader, glowing effects, expandable cards, animated tabs, and developer-centric visual blocks.
3. **Magic UI:** candidate Animated Beam, Animated List, Blur Fade, Border Beam, grid/dot patterns, File Tree, code comparison, and restrained progress effects.
4. **21st.dev:** community candidates for polished hero, background path, spotlight, display-card, and developer-workspace patterns.
5. **Motion for React:** state, layout, presence, gesture, and reduced-motion animation foundation.
6. **React Flow:** optional detailed canvas with custom nodes/edges, keyboard accessibility, performance, TypeScript, and testing support.

Create:

```text
docs/design-research/component-shortlist.md
```

Use this matrix for every candidate:

| Field | Required content |
|---|---|
| Surface | Exact Morphism screen and component |
| Candidate | Component/library name |
| Role | What user understanding or interaction it improves |
| Compatibility | Next.js, React, Tailwind 4, SSR/client boundary |
| Accessibility | Keyboard, semantics, focus, reduced motion |
| Performance | Bundle, canvas/WebGL cost, lazy-load strategy |
| Ownership | Copied open code vs runtime dependency |
| Theming | Light/dark and Morphism tokens |
| Modification required | Exact changes needed |
| Risk | Maintenance, license, fragility, over-animation |
| Decision | adopt, adapt, reject |

### Component-selection rules

- ShadCN/Radix primitives are the default for controls, dialogs, menus, tabs, sheets, forms, tooltips, tables, and toasts.
- Motion is the preferred single animation runtime if adopted.
- React Flow must be route-level lazy-loaded and used only for the Canvas view.
- Copy or wrap expressive components into Morphism-owned code. Do not make the product visually depend on a third-party registry remaining online.
- Use no more than one dominant expressive effect on a core application screen.
- Avoid magnetic buttons, noisy cursor effects, 3D tilt, shaders, meteors, stars, confetti, terminal cosplay, and constant glowing borders in the application workspace.
- WebGL or shader effects are prohibited in core application routes. A lightweight landing-page effect may be considered only if it passes reduced-motion, GPU, mobile, and bundle checks.
- Do not use an animated component solely because it looks impressive. It must improve orientation, state comprehension, transformation understanding, or perceived continuity.

## 4.4 Visual direction exploration

Create exactly three visual directions in a development-only design lab. All three must use the approved violet/cyan system and product motif; they should differ in composition, density, and motion—not product strategy.

Create:

```text
apps/web/app/design-lab/page.tsx
apps/web/features/design-lab/
```

The three directions:

1. **Precision workspace:** restrained surfaces, strong typography, thin paths, minimal motion.
2. **Compiler intelligence:** more expressive contract blocks, path motion, compiler pulse, and build transitions.
3. **Hybrid recommended:** precision workspace for daily use, compiler intelligence reserved for onboarding, progress, empty states, and major milestones.

The design lab must include at least:

- landing hero;
- provider onboarding card set;
- Integration library row/card;
- creation intent composer;
- contract import selector;
- build progress state;
- exception queue and decision inspector;
- canvas node and edge;
- test-readiness panel;
- version-impact card;
- GitHub PR completion state;
- light, dark, comfortable, and compact variants.

Create:

```text
docs/design-research/visual-direction-decision.md
```

Choose one direction using a rubric weighted as follows:

```text
Product clarity               25%
Daily-use calmness             20%
Developer credibility          15%
Distinctive Morphism identity  15%
Accessibility                  10%
Performance                    10%
Implementation maintainability 5%
```

The expected choice is the hybrid direction unless evidence strongly contradicts it.

## 4.5 Screen-state matrix

Create:

```text
docs/design-research/screen-state-matrix.md
```

For every production route list:

- first load;
- loading;
- empty;
- populated;
- partial data;
- validation error;
- network/API error;
- retrying background work;
- stale data;
- permission/restriction state;
- light/dark;
- comfortable/compact;
- desktop/tablet/mobile;
- reduced motion;
- keyboard-only flow.

No screen is considered designed until these states are addressed.

## 4.6 Research gate

Before implementation, the coordinator must verify:

- all five research documents exist;
- the route migration is complete;
- one visual direction is selected;
- every imported expressive component has an adopt/adapt/reject decision;
- there is no unresolved conflict with the canonical product decisions;
- unsupported backend capabilities are explicitly feature-gated;
- the implementation file map is updated to match the actual repository.

Record the gate in:

```text
docs/design-research/research-gate.md
```

Then proceed without waiting for user approval unless the canonical requirements are contradicted.

---
# 5. Target product model and information architecture

## 5.1 Top-level navigation

The production application has exactly four primary destinations:

```text
Integrations
Connections
Activity
Settings
```

Navigation requirements:

- desktop: persistent sidebar;
- tablet: collapsible sidebar;
- mobile: sheet/drawer navigation;
- current route announced semantically;
- theme and density available from the sidebar footer or user/preferences menu;
- “Local workspace” trust indicator remains available but is not a competing navigation item;
- no top-level Projects, Executions, Audit, or Privacy Console items.

## 5.2 Integration-local navigation

Inside an Integration, expose:

```text
Overview
Decisions
Canvas
Tests
Context & Rules
Versions
Export
```

Rules:

- Overview is a concise readiness and next-action summary.
- Decisions is the default working surface while unresolved decisions exist.
- Canvas is an optional visual inspection surface.
- Tests becomes the primary next surface when decisions are resolved.
- Context & Rules is always editable.
- Versions exists from the first draft onward.
- Export is visible but disabled with an explicit reason until readiness requirements pass.
- Evidence and activity are contextual drawers or panels, not additional permanent tabs.

## 5.3 Project/Adapter compatibility strategy

Do not perform a destructive database rename in this redesign.

- Existing `adapters` are presented as Integrations.
- Existing `projects` remain internal organizational containers.
- For the personal/local default experience, aggregate adapters across active projects into one Integration library.
- Existing project metadata may appear as a secondary “Partner” or “Collection” filter in Expert mode, but not as a required concept.
- Creating a new Integration should create or reuse an internal default project automatically unless the engineer explicitly chooses an existing internal collection through an advanced option.
- Keep old API routes and legacy UI redirects during migration.
- Add a typed Integration facade at the API/presenter layer rather than duplicating source-of-truth records.

## 5.4 Format capability model

The UX must be format-agnostic while remaining honest about implementation support.

Create a shared capability registry:

```ts
export type ContractKind =
  | 'file'
  | 'openapi'
  | 'postman'
  | 'sample_json'
  | 'json_schema'
  | 'documentation'
  | 'live_api'
  | 'database_schema'
  | 'generated_code';

export type ContractCapability = {
  kind: ContractKind;
  direction: 'source' | 'destination' | 'both';
  status: 'available' | 'experimental' | 'unavailable';
  inputMethods: string[];
  requiresConnection: boolean;
  recommendedRank: number;
  description: string;
};
```

Requirements:

- available capabilities come from a single registry or API response;
- production selectors show only available or explicitly experimental capabilities;
- unavailable capabilities may appear only in a noninteractive “future support” disclosure outside the task path;
- the layout and data types must support OpenAPI, Postman, documentation, live API, database, and generated-code connectors later;
- the current file and target-schema workflows must remain fully functional;
- do not present unsupported API/database connectors as usable.

---

# 6. Target route map

Use route groups where useful, but preserve clear URLs.

## 6.1 Public and onboarding routes

```text
/                                  Landing
/onboarding/provider               Mandatory BYOK provider setup
/onboarding/provider/verify        Optional transition state if needed
/integrations/new                  Creation entry and intent
/integrations/new/confirm          Confirm detected source/destination
/integrations/new/source           Define source contract
/integrations/new/destination      Define destination contract
/integrations/new/context          Optional requirements and context
/integrations/new/build            Build first draft and transition to workspace
```

The creation flow may use one route with URL-addressable steps if that produces better state recovery. Requirements:

- browser back/forward works;
- refresh preserves completed work;
- validation errors do not erase input;
- abandoned drafts are recoverable;
- no stepper becomes the permanent workspace navigation.

## 6.2 Application routes

```text
/integrations
/integrations/[integrationId]
/integrations/[integrationId]/decisions
/integrations/[integrationId]/canvas
/integrations/[integrationId]/tests
/integrations/[integrationId]/rules
/integrations/[integrationId]/versions
/integrations/[integrationId]/export
/connections
/activity
/settings
/settings/providers
/settings/privacy
/settings/preferences
```

## 6.3 Legacy redirects

After the new routes are functional:

```text
/dashboard                              → /integrations
/projects/[projectId]                   → /integrations?collection=[projectId]
/adapters/[adapterId]/setup             → /integrations/[adapterId] or active creation step
/adapters/[adapterId]/mapping           → /integrations/[adapterId]/decisions
/adapters/[adapterId]/source            → contextual contract detail under Integration
/executions                             → /activity?type=execution
/audit                                  → /activity?type=audit
/privacy                                → /settings/privacy
```

Discover all other routes and create an explicit mapping. Preserve deep links where possible.

---

# 7. Design system implementation

## 7.1 Brand tokens

Replace the current orange/green editorial visual system and mixed legacy/ShadCN variables with semantic Morphism tokens.

### Light reference

```css
--background: #f4f5f8;
--surface: #ffffff;
--surface-subtle: #f8f8fb;
--surface-muted: #f0f1f5;
--foreground: #171822;
--foreground-soft: #434758;
--muted-foreground: #707587;
--border: #e1e3ea;
--border-strong: #cfd2dc;
--brand: #6d52f4;
--brand-hover: #5f45e8;
--brand-strong: #5137d8;
--brand-subtle: #ede9ff;
--data: #1d8fd1;
--data-subtle: #e8f5fc;
--success: #168b63;
--success-subtle: #e7f6ef;
--warning: #b97312;
--warning-subtle: #fff2dd;
--danger: #bb4c55;
--danger-subtle: #fdecee;
--code-background: #171922;
--code-foreground: #f4f5fb;
```

### Dark reference

```css
--background: #0f1117;
--surface: #171a22;
--surface-subtle: #1c2029;
--surface-muted: #232733;
--foreground: #f5f6fb;
--foreground-soft: #c5c9d6;
--muted-foreground: #9298aa;
--border: #2c313d;
--border-strong: #3b4250;
--brand: #8f7cff;
--brand-hover: #9d8cff;
--brand-strong: #b1a5ff;
--brand-subtle: #282243;
--data: #54b7eb;
--data-subtle: #173044;
--success: #46c291;
--success-subtle: #17382d;
--warning: #efb866;
--warning-subtle: #3b2b17;
--danger: #ef7f88;
--danger-subtle: #3b2024;
--code-background: #0d0f14;
--code-foreground: #f2f4fb;
```

Map all ShadCN variables to these semantic roles. Do not maintain parallel brand and ShadCN color systems.

## 7.2 Typography

- Keep Geist as the primary application font unless research proves a materially better locally loadable alternative.
- Use native monospace for field paths, schemas, code, shortcuts, checksums, and generated artifacts.
- Remove Georgia/editorial headings from the application.
- Page titles: 28–36px, tight tracking, 1.1 line height.
- Section titles: 22–28px.
- Body: 14–16px, 1.5–1.6 line height.
- Metadata: 11–12px.
- Avoid oversized marketing typography inside the workspace.

## 7.3 Radius, depth, and spacing

```text
Radius: 10 / 16 / 24 / 32px
Spacing scale: 4, 8, 12, 16, 24, 32, 48, 64
```

- Use borders for structure, restrained shadows for elevation, and blur only for sticky chrome.
- Core cards must not look like floating glass panels.
- Comfortable density is default.
- Compact mode reduces vertical padding and metadata spacing, not text legibility or touch targets.

## 7.4 Theme and density preferences

Implement a single preference provider that supports:

```ts
type ThemePreference = 'system' | 'light' | 'dark';
type DensityPreference = 'comfortable' | 'compact';
```

Persist locally. The default theme is `system`; default density is `comfortable`. Avoid hydration flashes by applying the saved preference before paint.

## 7.5 Status system

Use the same semantic status language everywhere:

```text
Drafting
Needs review
Tests failing
Ready for live verification
Ready
Update available
Archived
```

Status must never be encoded by color alone. Every status uses text plus an icon/shape.

## 7.6 Motion

Use CSS transitions for simple hover/focus changes. Use Motion for state-linked layout, presence, and path animation if selected.

```text
Hover/focus         120–180ms
Panel transition    180–240ms
Decision resolved   240–360ms
Compiler progress   700–1200ms staged
Version impact      500–800ms
Success milestone   400–600ms
```

Requirements:

- respect `prefers-reduced-motion`;
- no essential information depends on movement;
- no looping animation in a focused review panel;
- pause or remove decorative animation when the tab is hidden;
- do not animate large layout shifts during dense expert use;
- success uses a subtle verification pulse, not confetti.

---

# 8. Application shell specification

## 8.1 Desktop shell

Create:

```text
apps/web/features/shell/components/app-shell.tsx
apps/web/features/shell/components/primary-sidebar.tsx
apps/web/features/shell/components/mobile-navigation.tsx
apps/web/features/shell/components/workspace-topbar.tsx
apps/web/features/preferences/preference-provider.tsx
```

Sidebar content:

```text
Morphism logo and wordmark
Integrations
Connections
Activity
Settings

Local workspace indicator
Theme preference
Density preference
```

Rules:

- icons use Lucide, not Unicode glyphs;
- active navigation uses brand-subtle background and clear text;
- collapsed state shows accessible tooltips;
- mobile uses a sheet opened by a labeled menu button;
- no “Local mode” pill should dominate the interface;
- no architecture terms such as audit or executions in the primary sidebar.

## 8.2 Integration workspace shell

Create:

```text
apps/web/features/integrations/components/integration-shell.tsx
apps/web/features/integrations/components/integration-header.tsx
apps/web/features/integrations/components/integration-local-nav.tsx
apps/web/features/integrations/components/readiness-summary.tsx
```

Header contains:

- breadcrumbs: `Integrations / [name]`;
- title: `[Source label] → [Destination label]` or the Integration name if labels are unavailable;
- concise purpose line;
- readiness status;
- latest approved version;
- overflow actions: rename, archive, duplicate metadata, delete with confirmation;
- one primary next-action button determined by readiness.

Do not show trace IDs, task IDs, provider model, field counts, or checksums in the header.

---

# 9. Screen-by-screen implementation contracts

Every screen below must be implemented with its loading, empty, success, partial, error, reduced-motion, dark, compact, mobile, and keyboard states.

## 9.1 Landing page `/`

### Purpose

Explain Morphism as an integration compiler and move the engineer into provider onboarding or their Integration library.

### Hero copy

**Eyebrow:** `Open-source integration compiler`

**Heading:** `Turn arbitrary partner data into verified, versioned integrations.`

**Body:** `Give Morphism what you have and what you need. It builds the bridge, asks only about consequential ambiguity, verifies the result, and ships code you own.`

### Primary actions

- signed/new local user with no provider: `Build your first integration` → `/onboarding/provider`;
- configured returning user: `Open integrations` → `/integrations`;
- secondary: `See how it works` scrolls to the product arc.

### Required visuals

- signature source contract → Morphism compiler → destination contract motif;
- one restrained animated path or beam implementation selected by research;
- local-first, BYOK, open-source, TypeScript-output trust row;
- product arc: `Describe → Build → Review → Verify → Create PR`;
- actual product UI preview, not generic feature cards;
- no “AI optional” copy; AI/BYOK is now core.

### Prohibited

- generic gradient blobs as the only identity;
- terminal window as the hero’s primary metaphor;
- fake customer logos or metrics;
- excessive scroll animation;
- more than two CTA styles.

## 9.2 Mandatory provider onboarding `/onboarding/provider`

### Purpose

Connect a supported provider before any Integration can be built.

### Layout

- focused centered onboarding shell, not the full workspace sidebar;
- left/top: concise outcome and privacy explanation;
- provider choice grid;
- selected provider configuration panel;
- capability verification result;
- compact progress indicator: `Provider → Integration → Build`.

### Provider cards

Show every supported provider neutrally:

```text
OpenAI
Anthropic
Gemini
Mistral
OpenAI-compatible / self-hosted
```

Each card shows provider name, one-line compatibility note, and selected state. Do not display pricing claims unless fetched from a maintained source.

### Form fields

Standard providers:

```text
API key       required, password input, never echoed
Model         recommended value selected, editable through Advanced setup
```

Compatible provider:

```text
Endpoint URL  required
API key       required when endpoint needs it
Model         required
Trust confirmation for custom endpoint
```

### Exact copy

**Title:** `Choose your AI provider`

**Body:** `Morphism uses your provider to resolve semantic ambiguity. You control the model, billing, and data relationship.`

**Privacy note:** `Your key is write-only in the browser. Morphism sends no Integration data during verification.`

### Buttons

- primary: `Connect provider`;
- while verifying: `Verifying compatibility…`;
- success: `Continue to your first integration`;
- secondary: `Advanced setup`;
- tertiary contextual link: `Review privacy details`.

### Verification success

```text
Provider connected
✓ Structured integration analysis supported
✓ Credentials stored using the current security mode
✓ No project data sent during verification
```

### Behavior

- use existing provider APIs and security modes;
- never expose the key after submission;
- show the actual persistence mode: session, environment, or encrypted;
- if provider/model is incompatible, give a supported recovery path;
- onboarding gate redirects unconfigured users away from Integration creation;
- Settings remains the later place to add or change providers.

## 9.3 Adaptive Integration home `/integrations`

### First-time state

If provider is configured but no Integrations exist, do not render an empty library. Redirect or transition directly to `/integrations/new` with a recoverable back link.

### Returning state

Display an Integration library. Default to a list on desktop because status and next action matter more than decorative cards. A compact card grid may be used on smaller widths.

Each row contains:

- Integration purpose/name;
- source → destination labels and type icons;
- state;
- latest approved version;
- next required action;
- last verified/exported time;
- update available indicator;
- overflow menu.

### Header

**Title:** `Integrations`

**Body:** `Build, verify, and maintain the contracts connecting partner data to your systems.`

**Primary button:** `New integration`

### Filters

```text
Needs attention
Ready
Drafts
Updates
Archived
```

Search by name, source, destination, partner/internal collection. Filters must be URL-addressable.

### Empty filtered state

`No Integrations match these filters.` with `Clear filters`.

### Row next actions

- Needs review → `Review decisions`;
- Tests failing → `Resolve failures`;
- Ready for live verification → `Verify live`;
- Ready → `Create PR` or `Open Integration` if already exported;
- Update available → `Review update`.

## 9.4 New Integration: intent `/integrations/new`

### Purpose

Capture the engineer’s desired outcome without starting with a connector marketplace.

### Layout

- focused creation shell;
- large intent composer;
- three concise examples below;
- optional “Start from existing sample” only if it loads a real seeded Integration.

### Exact copy

**Title:** `What are you trying to connect?`

**Body:** `Describe the source you have, the destination you need, and the result the Integration should produce.`

**Placeholder:** `Take supplier product data from their API and send it into our internal catalogue API.`

### Buttons

- primary: `Understand this integration`;
- secondary: `Use a sample integration` only when real;
- cancel/back: `Back to integrations`.

### Behavior

- persist the draft goal before navigating;
- analyze intent using the configured AI provider with a minimized prompt;
- show calm progress, not provider traces;
- failure preserves the goal and offers retry/edit;
- analysis returns structured proposed source and destination descriptors, not free text only.

## 9.5 Confirm interpretation `/integrations/new/confirm`

### Exact copy

**Title:** `Morphism understood this as`

Show two editable contract summary cards:

```text
Source
Supplier Products API
Likely input: OpenAPI or sample response

Destination
Internal Catalogue API
Likely input: OpenAPI request operation or sample request
```

### Actions

- edit source label/type;
- edit destination label/type;
- swap source/destination;
- primary: `Confirm and provide contracts`;
- secondary: `Edit description`.

### Rules

- AI interpretation is a proposal, not a confirmed fact;
- avoid confidence percentages unless they help distinguish two candidates;
- unsupported detected connector types must be explained and redirected to a supported contract representation rather than silently accepted.

## 9.6 Source contract `/integrations/new/source`

### Purpose

Let the engineer provide the strongest source representation they actually have.

### Heading

`How would you like to define the source?`

### Method picker

Rank available methods. For API-like sources, recommended order:

```text
OpenAPI specification
Postman collection
Sample response
API documentation
Connect live API
```

For the currently supported file flow:

```text
Upload data file
Representative sample
Schema/contract file
```

Only display usable methods as actions. Show a noninteractive note for planned types if useful.

### Required component behavior

- method cards use ShadCN primitives;
- file dropzone may adapt a researched Aceternity/Magic component only after accessibility review;
- show exactly what Morphism can infer from the selected method;
- show local/privacy behavior before upload;
- surface sheet selection for XLSX contextually;
- retention control remains available but secondary;
- profiling progress uses the compiler/build progress language;
- after success show a compact quality summary, not the full profile.

### Success summary

```text
Source understood
✓ 42 fields detected
✓ Nested structure understood
△ Required fields inferred from samples
△ Pagination not provided
```

Primary: `Continue to destination`
Secondary: `Inspect source details`

## 9.7 Destination contract `/integrations/new/destination`

### Purpose

Define what valid output means and, when applicable, which operation receives it.

### Heading

`How would you like to define the destination?`

### Supported current methods

Preserve JSON Schema, representative JSON, and visual schema builder. Present the recommended method first. The visual builder is an expert fallback, not equal visual weight to contract import.

### Future-compatible methods

Architecture supports OpenAPI operation, Postman request, database schema, file schema, and generated service target. Show only capability-backed actions.

### Components

- contract method picker;
- operation selector when an API spec contains multiple write operations;
- schema editor with code/visual tabs;
- validation summary;
- side-effect label for destination operations;
- target contract name/version handled automatically with an optional advanced edit.

### Buttons

- primary: `Validate destination` then `Continue`;
- secondary: `Inspect normalized contract`;
- back: `Back to source`.

## 9.8 Optional context `/integrations/new/context`

### Exact copy

**Title:** `Add requirements or context`

**Body:** `Known rules improve the first draft. You can skip this and add or change context later.`

### Inputs

- natural-language rule composer;
- paste text or attach supported documentation when functionality exists;
- examples of useful context:
  - `Convert incoming timestamps to UTC. If no timezone is present, assume Asia/Kolkata and emit a warning.`
  - `Omit inactive products.`
  - `Never overwrite an existing customer email.`

### Buttons

- primary: `Build the first version`;
- secondary: `Continue without context`;
- tertiary: `Add another rule`.

### Rule preview

After a rule is entered, Morphism may show a compact structured interpretation and ask confirmation only if ambiguous. It must not turn this screen into a full policy builder.

## 9.9 Build progress `/integrations/new/build`

### Exact copy

**Title:** `Building the first version of your Integration`

### Calm stages

```text
Understanding both contracts
Applying known context and rules
Building transformations
Generating validation and tests
Identifying decisions that need you
```

### Required behavior

- use persistent AI tasks and existing polling/cancellation;
- show one active stage and completed stages;
- provide `View activity & evidence` disclosure;
- disclosure may show provider, elapsed time, retry state, and approved context summary;
- raw task IDs, trace IDs, token counts, and attempt internals do not appear in default view;
- allow cancel with a clear consequence;
- failure state says what failed and what remains saved;
- completion transitions to the Integration workspace and announces the number of decisions.

### Candidate visual component

Research custom Motion choreography, Magic UI Animated Beam/List, or Aceternity Multi Step Loader. Adapt only if it meets accessibility and performance requirements. The animation should depict contracts flowing through a compiler, not generic spinning AI particles.

## 9.10 Integration Overview `/integrations/[integrationId]`

### Purpose

Give returning engineers immediate readiness and one next action.

### Required sections

1. source → destination summary;
2. current status and primary action;
3. approved version and active draft;
4. unresolved decisions/failures/update counts;
5. recent meaningful activity;
6. compact context/rules summary;
7. export/GitHub status when available.

### Default messages

- `Morphism built the first version. Review 3 decisions before testing.`
- `All decisions are resolved. Morphism is running local verification.`
- `18 tests pass. The destination contract is satisfied.`
- `Integration ready.`
- `A new draft is ready. v1.0 remains approved.`

Do not build a generic KPI dashboard.

## 9.11 Decisions `/integrations/[integrationId]/decisions`

### Layout

Desktop:

```text
Left: queue, filters, progress
Right: focused decision inspector
Bottom/optional: shortcut bar
```

Mobile:

```text
Queue list → focused full-screen decision → next/back
```

### Queue filters

```text
All
Business ambiguity
Missing context
Risk
Required field
Validation conflict
```

### Decision data contract

```ts
export type IntegrationDecision = {
  id: string;
  integrationId: string;
  title: string;
  question: string;
  category:
    | 'business_ambiguity'
    | 'missing_context'
    | 'semantic_conflict'
    | 'required_field'
    | 'risk'
    | 'validation_conflict';
  severity: 'blocking' | 'warning';
  status: 'open' | 'resolved' | 'skipped';
  recommendation: DecisionOption | null;
  options: DecisionOption[];
  sourceRefs: FieldReference[];
  destinationRefs: FieldReference[];
  evidence: EvidenceItem[];
  consequences: Consequence[];
  affectedArtifacts: AffectedArtifact[];
  canPromoteToRule: boolean;
};
```

### Focused inspector anatomy

- `Decision N of M`;
- plain-language question;
- category/severity;
- source and destination context;
- Morphism recommendation;
- why this is recommended;
- consequences of options;
- affected mappings/tests/rules/code;
- actions.

### Exact actions

- primary: `Accept recommendation`;
- alternative: `Choose another option` or the option label;
- `Explain evidence` opens evidence drawer;
- `Open in canvas`;
- `Skip for now` only for nonblocking decisions;
- checkbox/action: `Save this answer as a permanent rule`;
- keyboard: `A` accept, `E` evidence, `C` canvas, `J/K` next/previous; avoid shortcuts when typing.

### Resolution motion

When resolved:

- focused card confirms the choice;
- queue item compresses into resolved state;
- count decrements;
- linked canvas path updates;
- focus moves predictably to the next decision;
- screen reader receives a polite live-region announcement.

### Evidence drawer

Show:

- relevant names, types, descriptions, patterns, and masked examples;
- destination requirements;
- deterministic signals;
- AI conclusion summary;
- recorded risks and assumptions;
- provider/context fingerprint only under Technical details;
- no raw chain-of-thought.

## 9.12 Canvas `/integrations/[integrationId]/canvas`

### Purpose

Provide a detailed visual model for engineers who prefer spatial inspection. It is not a separate workflow.

### Required model

- source contract node/group;
- destination contract node/group;
- Morphism compiler/transformation layer;
- field-level connections or grouped paths;
- transform labels;
- rule markers;
- validation boundaries;
- ambiguous/risky paths;
- custom extension points;
- filters and search;
- mini-map only when the graph warrants it.

### React Flow constraints

- route-level dynamic import;
- custom accessible nodes and edges;
- keyboard selection and navigation;
- list/table equivalent for screen readers;
- no freeform graph editing in default mode;
- source on left, destination on right, compiler/transform context between them;
- no draggable node movement unless it is saved only as a personal view preference;
- selecting ambiguity opens the same decision inspector;
- resolving a decision updates the canvas without duplicate save logic;
- compact mode may group fields to maintain performance;
- large contracts require virtualization/grouping and progressive expansion.

### Toolbar

```text
Search fields
Show: All / Open decisions / Risks / Rules / Custom logic
Fit view
Reset layout
Comfortable / Compact field grouping
Open selected decision
```

### Visual language

- verified path: brand/data gradient with stable opacity;
- open decision: warning marker and stronger path;
- failing path: danger marker;
- ignored path: muted/dashed;
- custom code: code/extension glyph;
- do not animate every edge continuously.

## 9.13 Tests `/integrations/[integrationId]/tests`

### Default behavior

Safe local verification begins automatically after blocking decisions are resolved. The page shows outcome, not a complex configuration workbench.

### Summary

```text
18 tests pass
Destination contract satisfied
0 blocking failures
2 warnings
```

### Sections

- blocking failures;
- warnings;
- generated fixtures and edge cases;
- schema validation;
- transformation tests;
- reconciliation;
- deterministic rerun/golden comparison;
- live verification.

Collapse passing groups by default. Failures open automatically.

### Live verification guard

Before any live call, display a modal with:

```text
Environment: Staging / Production
Method and endpoint
Credential/connection label
Payload preview with secret masking
Expected side effect
Whether data may be created or modified
Cleanup/rollback guidance if available
```

Buttons:

- nonproduction: `Send test request`;
- production: require an explicit checkbox and button `Send one request to Production`;
- cancel: `Cancel`.

Never hide a live call behind `Run tests`.

## 9.14 Context & Rules `/integrations/[integrationId]/rules`

### Primary model

Separate:

```text
Confirmed rules
Morphism assumptions
Unresolved decisions
```

### Rule card

```text
Natural-language instruction
Structured interpretation
Scope
Transformation/fallback/validation
Origin and author label
Version introduced
Affected mappings/tests/code
Enabled state
```

### Primary actions

- `Add rule`;
- `Edit rule`;
- `Disable rule`;
- `Review impact` before saving a changed rule;
- `Convert assumption to confirmed rule`;
- `Open affected decisions`.

### Impact preview

Example:

```text
New rule: Omit inactive products

This affects:
• 1 mapping rule
• 2 generated fixtures
• 6 sampled records
• Draft version 1.1
```

Nothing changes until `Apply to draft` is confirmed. Approved versions remain immutable.

## 9.15 Versions `/integrations/[integrationId]/versions`

### Required hierarchy

- latest approved version prominent;
- active draft visible separately;
- timeline of prior versions;
- update/drift event source;
- impact summary before technical diff.

### Draft card

```text
Draft v1.1
14 safe updates applied
3 tests regenerated
2 decisions need review
1 breaking destination change
```

### Views

```text
Impact
Contract diff
Rules and decisions
Tests
Generated code diff
Evidence
```

### Actions

- `Review decisions`;
- `Run verification`;
- `Approve version` only after gates;
- `Discard draft` with confirmation;
- `Refresh source contract`;
- `Refresh destination contract`.

### Contract drift

Manual refresh always works. Optional monitoring may create a draft. Never say an Integration was “updated” if only a draft was created.

## 9.16 Export `/integrations/[integrationId]/export`

### Ready state

```text
Integration ready
✓ mappings verified
✓ tests passing
✓ destination contract satisfied
✓ no unresolved blocking decisions
```

### Primary completion

`Create GitHub pull request`

### GitHub composer fields

```text
Repository
Base branch
Generated branch name
Destination path
Package entry points: Library, CLI, HTTP, Worker
PR title
PR summary preview
```

Preselect all entry points unless current generated output cannot support them. Explain that entry-point choice changes scaffolding, not the core transformation.

### PR contents preview

- generated TypeScript core;
- source/destination contracts;
- validation and transforms;
- fixtures and tests;
- context/rule summary;
- decisions and assumptions;
- verification evidence;
- contract-change impact when applicable;
- README and CI workflow;
- protected extension points.

### Secondary actions

- `Download package`;
- `View generated code`;
- `Copy local export command` when real;
- `Run live verification` if not yet performed.

### Success

Use a restrained verified milestone and link to the actual PR. Never fake a PR URL.

## 9.17 Connections `/connections`

### Purpose

Manage reusable environment-aware external-system connections when connector support exists.

### Model

```text
System connection
├── Development
├── Staging
└── Production
```

### Requirements

- page is present in navigation;
- capability-backed connection types can be created and edited;
- unsupported connector types are not presented as functional;
- if no live connector support exists, render an honest empty state explaining that file/schema Integrations need no connection;
- credentials remain write-only and use existing encryption/security utilities;
- production environments are visually distinct;
- replacing credentials does not rebuild Integrations;
- show which Integrations use each connection without revealing secrets.

### Actions

- `New connection` only when at least one connection type is supported;
- `Add environment`;
- `Test connection` using fixed nonproject data where supported;
- `Replace credentials`;
- `Disable environment`;
- `View usage`.

## 9.18 Activity `/activity`

### Purpose

Consolidate executions, audit, AI activity, monitoring, version changes, exports, and live verification into one understandable timeline.

### Filters

```text
All
Builds
Decisions
Tests
Live verification
Versions
Exports
AI/provider
Security
```

### Event card

- action in plain language;
- Integration identity;
- actor label;
- time;
- outcome;
- important evidence;
- expandable technical details.

Examples:

- `Morphism built draft v1.1 after a source contract refresh.`
- `Hemang approved the timezone rule.`
- `18 local tests passed.`
- `One request was sent to Catalogue Staging.`
- `A GitHub pull request was created.`

Retain the hash-chain and audit/export functionality under technical details.

## 9.19 Settings `/settings`

Use settings categories:

```text
AI providers
Privacy and data
Preferences
GitHub
Advanced local settings
```

### AI providers

Reuse provider management with calmer cards. Show configured model, host, persistence mode, last verification, replace key, test, and delete.

### Privacy and data

Explain minimized context, masked samples, raw-value opt-in, retained files, master-key security, AI history deletion, execution artifact retention, and exact Privacy Preview behavior.

### Preferences

Theme: System, Light, Dark.
Density: Comfortable, Compact.
Reduced-motion preference should follow system, with an optional product override only if accessible.

### GitHub

Show actual connection state and permissions. Do not imply GitHub integration exists if it is not implemented; in that case, export remains download/CLI and the UI must explain the limitation.

---
# 10. Component architecture and ownership

## 10.1 Directory structure

The final file map must follow the actual repository conventions, but target this feature-oriented structure:

```text
apps/web/
  app/
    (marketing)/
      page.tsx
    (onboarding)/
      onboarding/provider/page.tsx
      integrations/new/page.tsx
      integrations/new/confirm/page.tsx
      integrations/new/source/page.tsx
      integrations/new/destination/page.tsx
      integrations/new/context/page.tsx
      integrations/new/build/page.tsx
    (workspace)/
      layout.tsx
      integrations/page.tsx
      integrations/[integrationId]/page.tsx
      integrations/[integrationId]/decisions/page.tsx
      integrations/[integrationId]/canvas/page.tsx
      integrations/[integrationId]/tests/page.tsx
      integrations/[integrationId]/rules/page.tsx
      integrations/[integrationId]/versions/page.tsx
      integrations/[integrationId]/export/page.tsx
      connections/page.tsx
      activity/page.tsx
      settings/page.tsx
      settings/providers/page.tsx
      settings/privacy/page.tsx
      settings/preferences/page.tsx
    design-lab/page.tsx
    layout.tsx
    styles.css
  components/
    ui/
  features/
    shell/
    preferences/
    onboarding/
    integrations/
    contracts/
    decisions/
    evidence/
    canvas/
    testing/
    rules/
    versions/
    export/
    connections/
    activity/
    providers/
  lib/
    api-client.ts
    routes.ts
    capability-registry.ts
    formatting.ts
    accessibility.ts
```

Do not create one giant `components` directory with unrelated files.

## 10.2 Required shared components

### Shell

```text
AppShell
PrimarySidebar
MobileNavigation
WorkspaceTopbar
PageHeader
IntegrationShell
IntegrationLocalNav
```

### Status and feedback

```text
IntegrationStatusBadge
ReadinessSummary
StatePanel
InlineNotice
ErrorRecoveryPanel
LoadingSkeleton
BackgroundTaskDisclosure
```

### Onboarding

```text
ProviderChoiceGrid
ProviderCard
ProviderConfigurationForm
ProviderVerificationResult
IntentComposer
IntentExample
SourceDestinationConfirmation
ContractMethodPicker
ContractImportPanel
ContractQualitySummary
ContextRuleComposer
BuildProgress
CompilerVisualization
```

### Integration library

```text
IntegrationList
IntegrationRow
IntegrationFilterBar
IntegrationNextAction
IntegrationOverflowMenu
```

### Decisions and evidence

```text
DecisionQueue
DecisionQueueItem
DecisionInspector
DecisionOptionCard
RecommendationPanel
ConsequenceList
EvidenceDrawer
AffectedArtifacts
ReviewModeToggle
KeyboardShortcutBar
```

### Canvas

```text
IntegrationCanvas
SourceContractNode
DestinationContractNode
CompilerNode
FieldGroupNode
MappingEdge
DecisionMarker
RuleMarker
CanvasToolbar
CanvasAccessibleList
```

### Tests

```text
TestReadinessSummary
TestGroup
TestFailureCard
FixturePreview
LiveVerificationPanel
LiveCallGuardDialog
```

### Rules

```text
RuleComposer
RuleCard
StructuredPolicyView
AssumptionCard
RuleImpactDialog
```

### Versions and export

```text
VersionTimeline
VersionCard
ImpactSummary
ContractDiffView
GeneratedCodeDiff
ExportReadinessPanel
GitHubPRComposer
PackageEntryPointSelector
ExportSuccessPanel
```

### Connections and activity

```text
ConnectionCard
EnvironmentCard
SecretStatus
ConnectionUsageDrawer
ActivityTimeline
ActivityEvent
ActivityTechnicalDetails
```

## 10.3 Component boundaries

- Page files should generally remain below 150 lines.
- Feature components should generally remain below 300 lines.
- Hooks own fetching/mutation orchestration; visual components receive typed data and callbacks.
- Domain transformations belong in pure model functions with unit tests.
- Imported registry components must live in `components/ui` or a clearly named `components/visual` area and be restyled through Morphism tokens.
- Do not fork the same component separately for light and dark themes.
- Do not encode business readiness in class-name strings spread across pages; centralize status derivation.

## 10.4 Recommended expressive-component mapping

The research phase must make the final choice. Use this as a constrained candidate set, not a mandate to use everything.

| Morphism surface | Preferred candidate | Acceptable alternative | Notes |
|---|---|---|---|
| Landing/compiler motif | Magic UI Animated Beam adapted to contract blocks | custom Motion SVG paths; Aceternity Background Lines | One restrained motif, lazy where possible |
| Provider/intent entry | ShadCN cards/forms with Motion layout | 21st.dev display-card pattern adapted | No 3D or magnetic effects |
| Contract upload | accessible custom/ShadCN dropzone | Aceternity File Upload after audit | Must support keyboard and clear file constraints |
| Build progress | custom Motion staged compiler | Magic UI Animated List; Aceternity Multi Step Loader adapted | Persistent task state is source of truth |
| Decision resolution | Motion layout/presence | CSS only for reduced complexity | State-linked, not decorative |
| Canvas | React Flow custom nodes/edges | custom SVG only if React Flow overhead is unjustified | Lazy-load route |
| Activity | ShadCN timeline/list with subtle Motion | Magic UI Animated List for new events | No infinite motion |
| PR success | Blur Fade / restrained Border Beam | custom verification pulse | No confetti |
| Landing background | dot/grid pattern | subtle Aceternity/21st background paths | No WebGL by default |

---

# 11. Domain, API, and state requirements

## 11.1 Web-facing Integration types

Create a user-facing model independent of legacy Project/Adapter naming.

```ts
export type IntegrationStatus =
  | 'drafting'
  | 'needs_review'
  | 'tests_failing'
  | 'ready_for_live_verification'
  | 'ready'
  | 'update_available'
  | 'archived';

export type IntegrationEndpointSummary = {
  label: string;
  kind: ContractKind;
  format?: string;
  operation?: string;
  environment?: 'development' | 'staging' | 'production';
};

export type IntegrationSummary = {
  id: string;
  name: string;
  purpose: string;
  source: IntegrationEndpointSummary | null;
  destination: IntegrationEndpointSummary | null;
  status: IntegrationStatus;
  nextAction:
    | 'continue_setup'
    | 'review_decisions'
    | 'resolve_tests'
    | 'run_live_verification'
    | 'review_update'
    | 'create_pull_request'
    | 'open';
  openDecisionCount: number;
  blockingFailureCount: number;
  warningCount: number;
  activeDraftVersion: string | null;
  approvedVersion: string | null;
  lastVerifiedAt: string | null;
  lastExportedAt: string | null;
  updatedAt: string;
};
```

Centralize `deriveIntegrationStatus()` and `deriveNextAction()` in pure functions. Do not derive states differently on each page.

## 11.2 Integration facade API

Prefer a new facade over client-side aggregation of many endpoints.

Recommended routes:

```text
GET    /api/v1/onboarding/status
GET    /api/v1/integrations
POST   /api/v1/integrations
GET    /api/v1/integrations/:integrationId
PATCH  /api/v1/integrations/:integrationId
DELETE /api/v1/integrations/:integrationId
GET    /api/v1/integrations/:integrationId/decisions
PATCH  /api/v1/integrations/:integrationId/decisions/:decisionId
GET    /api/v1/integrations/:integrationId/readiness
GET    /api/v1/integrations/:integrationId/activity
GET    /api/v1/integrations/:integrationId/capabilities
```

These routes may compose existing adapter/project/source/contract/clarification/approval/execution data. Keep legacy routes until all callers migrate.

## 11.3 Onboarding status

```ts
export type OnboardingStatus = {
  providerConfigured: boolean;
  providerCount: number;
  integrationCount: number;
  hasRecoverableCreationDraft: boolean;
  nextRoute:
    | '/onboarding/provider'
    | '/integrations/new'
    | '/integrations';
};
```

The server, not scattered client effects, should determine the next route.

## 11.4 Creation draft

Persist creation progress. Do not rely only on browser component state.

```ts
export type IntegrationCreationDraft = {
  id: string;
  goal: string;
  sourceDescriptor: IntegrationEndpointSummary | null;
  destinationDescriptor: IntegrationEndpointSummary | null;
  sourceArtifactId: string | null;
  targetSchemaId: string | null;
  contextRules: DraftRule[];
  currentStep: 'intent' | 'confirm' | 'source' | 'destination' | 'context' | 'build';
  createdIntegrationId: string | null;
  updatedAt: string;
};
```

Implementation options:

- add a dedicated creation-draft table;
- create the adapter/Integration early and persist setup metadata against it.

Choose the smallest backward-compatible approach and document it. Refresh and back navigation must not lose work.

## 11.5 Decisions

Use existing mappings and clarification items as the source. Add a presenter that converts low-level statuses, risks, assumptions, required fields, and clarifications into `IntegrationDecision` objects.

Requirements:

- stable decision IDs;
- resolution writes through to existing mapping/clarification structures;
- queue and canvas consume the same endpoint/model;
- promoting an answer to a rule creates a structured rule and records provenance;
- resolving a decision triggers readiness invalidation and appropriate test regeneration;
- no duplicate “UI-only decision state.”

## 11.6 Rules

If current contract JSON cannot support the required authoring and provenance cleanly, add a focused table rather than overloading audit metadata.

Recommended schema:

```ts
integrationRules = sqliteTable('integration_rules', {
  id: text('id').primaryKey(),
  adapterId: text('adapter_id').notNull().references(() => adapters.id),
  naturalLanguage: text('natural_language').notNull(),
  structuredJson: text('structured_json').notNull(),
  status: text('status').notNull(),
  origin: text('origin').notNull(),
  sourceDecisionId: text('source_decision_id'),
  createdBy: text('created_by').notNull().references(() => users.id),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});
```

Create migration, repository methods, API validation, audit events, tests, and contract materialization. If an equivalent existing policy store exists, reuse it and document the mapping instead.

## 11.7 Connections

Do not build a broad credential platform unless capability-backed connectors need it. If implemented now, use a small extensible model:

```ts
connections
connection_environments
integration_connection_bindings
```

Secrets must use existing encryption boundaries. Never return secrets to the browser. A connection test uses fixed nonproject data and must not trigger business side effects.

## 11.8 Query and mutation state

Evaluate TanStack Query during research. If adopted:

- one QueryClient provider in workspace layout;
- typed query keys by feature;
- server state remains canonical;
- optimistic update only for reversible low-risk actions such as resolving a decision, with rollback on failure;
- background task polling is encapsulated;
- invalidate integration summary, decisions, canvas, tests, and activity after relevant mutations.

If not adopted, implement equivalent typed hooks and cache invalidation without duplicating fetch logic.

## 11.9 AI and Privacy Preview

The default build flow should use provider configuration automatically. The user should not choose a provider inside every mapping screen unless multiple configured providers require an advanced override.

Privacy behavior:

- keep exact preview/fingerprint enforcement;
- default build may use workspace privacy defaults;
- when a new sensitive category or raw-value request requires explicit consent, interrupt with a focused Privacy Review dialog;
- normal repeated builds should not require a giant modal unless context materially changed;
- detailed outbound JSON remains available under technical disclosure;
- preserve cancellation and durable polling.

---

# 12. Detailed implementation plan

> **Execution rule:** Each task ends in a working, independently reviewable state. Write or update tests before changing behavior where practical. Run the scoped test after each change, then run the full gate at phase boundaries.

## Task 1: Establish research artifacts and design lab

**Create:**

```text
docs/design-research/morphism-current-ui-audit.md
docs/design-research/developer-product-patterns.md
docs/design-research/component-shortlist.md
docs/design-research/visual-direction-decision.md
docs/design-research/screen-state-matrix.md
docs/design-research/research-gate.md
apps/web/app/design-lab/page.tsx
apps/web/features/design-lab/*
```

**Modify:**

```text
apps/web/package.json
apps/web/app/styles.css
```

**Steps:**

- [ ] Inventory every current web route and map it to keep, replace, redirect, or remove.
- [ ] Capture baseline screenshots in light and dark at 1440×1000 and 390×844.
- [ ] Record current accessibility tree and console errors.
- [ ] Research the required products and component registries.
- [ ] Build three design directions in the dev-only design lab.
- [ ] Score all three with the required rubric.
- [ ] Select the direction and write the research gate.
- [ ] Add no production navigation link to the design lab.
- [ ] Commit research and design decision.

**Verification:**

```bash
pnpm --filter @morphism/web lint
pnpm --filter @morphism/web typecheck
pnpm --filter @morphism/web build
```

Expected: all pass; design lab loads directly in development; production navigation does not expose it.

## Task 2: Add test infrastructure for the redesign

**Modify:**

```text
apps/web/package.json
apps/web/vitest.config.ts or existing Vitest configuration
package.json
```

**Create:**

```text
apps/web/test/setup.ts
apps/web/e2e/playwright.config.ts or repository-standard location
apps/web/e2e/helpers/*
apps/web/e2e/baseline.spec.ts
```

**Dependencies, if not already available:**

```text
@testing-library/react
@testing-library/user-event
@testing-library/jest-dom
jsdom
@playwright/test
@axe-core/playwright
```

**Required scripts:**

```json
{
  "test:ui": "vitest run app features components",
  "test:e2e": "playwright test",
  "test:a11y": "playwright test --grep @a11y",
  "test:visual": "playwright test --grep @visual"
}
```

Adapt paths to repository conventions.

**Tests to add first:**

- theme preference applies before interaction;
- density preference persists;
- sidebar navigation is keyboard accessible;
- onboarding redirects depend on server status;
- legacy route redirect baseline;
- zero serious axe violations on current key pages as a recorded baseline.

**Verification:** run each script and record baseline failures that the redesign must eliminate.

## Task 3: Implement semantic tokens, preferences, and primitives

**Modify:**

```text
apps/web/app/styles.css
apps/web/app/layout.tsx
apps/web/app/theme-toggle.tsx
```

**Create:**

```text
apps/web/features/preferences/preference-provider.tsx
apps/web/features/preferences/preference-menu.tsx
apps/web/features/preferences/preferences.test.tsx
apps/web/components/ui/* required ShadCN primitives
apps/web/lib/cn.ts or preserve existing utility
```

**Requirements:**

- map ShadCN semantic variables to the approved Morphism palette;
- implement system/light/dark, comfortable/compact;
- remove legacy orange, green, paper, navy, and Georgia dependencies from active new screens;
- prevent theme flash;
- implement visible focus rings;
- ensure reduced-motion tokens exist;
- centralize shadows, radii, spacing, and status colors.

**Tests:**

- saved system/light/dark preference;
- system media change behavior when preference is system;
- density attribute/class persistence;
- no inaccessible icon-only preference button;
- dark theme screenshot smoke.

## Task 4: Build the new application shell and navigation

**Replace:**

```text
apps/web/app/workspace-nav.tsx
```

**Create:**

```text
apps/web/features/shell/components/app-shell.tsx
apps/web/features/shell/components/primary-sidebar.tsx
apps/web/features/shell/components/mobile-navigation.tsx
apps/web/features/shell/components/workspace-topbar.tsx
apps/web/features/shell/components/page-header.tsx
apps/web/app/(workspace)/layout.tsx
apps/web/features/shell/shell.test.tsx
```

**Requirements:**

- exactly four primary destinations;
- desktop, collapsed tablet, mobile sheet;
- Lucide icons;
- semantic active state;
- local workspace trust indicator;
- preference access;
- no legacy nav items;
- route content can render without sidebar on onboarding/marketing pages.

**Tests:**

- all destinations reachable by keyboard;
- mobile menu traps focus and returns focus on close;
- active route announced;
- no top-level Projects/Executions/Audit/Privacy links;
- reduced-motion and dark/compact snapshots.

## Task 5: Add Integration facade types, presenters, and API routes

**Create/modify in API and domain packages after actual structure audit:**

```text
apps/api/src/routes/integrations.ts
apps/api/src/routes/onboarding.ts
apps/api/src/presenters/integration-presenter.ts
apps/api/src/services/integration-readiness.ts
apps/api/test/integrations.test.ts
apps/web/features/integrations/model/types.ts
apps/web/features/integrations/model/readiness.ts
apps/web/features/integrations/api/integrations.ts
apps/web/features/integrations/model/readiness.test.ts
```

**Interfaces produced:**

```ts
deriveIntegrationStatus(input: ReadinessInput): IntegrationStatus
deriveNextAction(input: ReadinessInput): IntegrationSummary['nextAction']
GET /api/v1/onboarding/status
GET /api/v1/integrations
GET /api/v1/integrations/:id
```

**Required tests:**

- each readiness state and next action;
- archived Integration;
- active draft with approved prior version;
- unresolved required mapping;
- open clarification;
- blocking test failure;
- ready with and without live verification;
- update available preserves approved version;
- API never exposes provider secrets or raw source values.

**Migration rule:** no destructive rename of projects/adapters.

## Task 6: Implement onboarding route guard and mandatory provider setup

**Create:**

```text
apps/web/app/(onboarding)/onboarding/provider/page.tsx
apps/web/features/providers/components/provider-choice-grid.tsx
apps/web/features/providers/components/provider-card.tsx
apps/web/features/providers/components/provider-configuration-form.tsx
apps/web/features/providers/components/provider-verification-result.tsx
apps/web/features/providers/api/providers.ts
apps/web/features/providers/provider-onboarding.test.tsx
```

**Modify:**

```text
apps/web/app/layout.tsx or route middleware according to research decision
apps/web/app/settings/page.tsx and provider settings callers
```

**Requirements:** exact screen contract in Section 9.2; use existing provider APIs; all provider choices neutral; advanced config progressive; write-only key behavior; actual security mode; recovery errors; redirect configured users appropriately.

**Tests:**

- no provider → Integration route redirects;
- configured provider → onboarding redirects to next route;
- key value is not repopulated;
- verification sends no project data;
- compatible provider URL validation errors are useful;
- keyboard and axe coverage.

## Task 7: Implement adaptive Integration library

**Replace/redirect:**

```text
apps/web/app/dashboard/page.tsx
apps/web/app/projects/[projectId]/page.tsx
```

**Create:**

```text
apps/web/app/(workspace)/integrations/page.tsx
apps/web/features/integrations/components/integration-list.tsx
apps/web/features/integrations/components/integration-row.tsx
apps/web/features/integrations/components/integration-filter-bar.tsx
apps/web/features/integrations/components/integration-next-action.tsx
apps/web/features/integrations/components/integration-overflow-menu.tsx
apps/web/features/integrations/integration-library.test.tsx
```

**Requirements:** first-time users continue to creation; returning list; URL filters; next action; archived handling; internal project/partner secondary only; no metrics dashboard.

**Tests:**

- empty configured workspace redirects to creation;
- row copy/action for every status;
- filter/search URL behavior;
- keyboard table/list navigation;
- responsive snapshots.

## Task 8: Implement recoverable Integration creation draft and intent flow

**Create backend support or reuse early adapter creation after decision record.**

**Create web files:**

```text
apps/web/app/(onboarding)/integrations/new/page.tsx
apps/web/app/(onboarding)/integrations/new/confirm/page.tsx
apps/web/features/onboarding/components/creation-shell.tsx
apps/web/features/onboarding/components/intent-composer.tsx
apps/web/features/onboarding/components/source-destination-confirmation.tsx
apps/web/features/onboarding/api/creation-draft.ts
apps/web/features/onboarding/model/creation-draft.ts
apps/web/features/onboarding/intent-flow.test.tsx
```

**Requirements:** exact copy; persisted goal; structured AI interpretation; edit/swap; unsupported connector recovery; back/refresh recovery; no connector grid first.

**Tests:**

- goal persists after refresh;
- AI failure preserves input;
- confirm/edit/swap updates draft;
- unsupported detected kind offers supported representation;
- no provider guard bypass.

## Task 9: Redesign source and destination contract acquisition

**Refactor from:**

```text
apps/web/app/adapters/[adapterId]/setup/page.tsx
```

**Create:**

```text
apps/web/app/(onboarding)/integrations/new/source/page.tsx
apps/web/app/(onboarding)/integrations/new/destination/page.tsx
apps/web/features/contracts/components/contract-method-picker.tsx
apps/web/features/contracts/components/file-contract-import.tsx
apps/web/features/contracts/components/schema-contract-import.tsx
apps/web/features/contracts/components/contract-quality-summary.tsx
apps/web/features/contracts/components/schema-editor.tsx
apps/web/features/contracts/model/capabilities.ts
apps/web/features/contracts/contract-import.test.tsx
```

**Requirements:** capability-driven methods; preserve file profiling, XLSX sheet, retention, JSON Schema/sample/visual builder; summary instead of full profile; future-compatible types; no fake methods.

**Tests:**

- available methods only;
- file validation and limits;
- profiling pending/success/failure;
- retention availability and copy;
- schema mode synchronization;
- unsupported arrays remain clear;
- refresh/back recovery.

## Task 10: Add optional context and structured rule compilation

**Create:**

```text
apps/web/app/(onboarding)/integrations/new/context/page.tsx
apps/web/features/rules/components/context-rule-composer.tsx
apps/web/features/rules/components/structured-policy-view.tsx
apps/web/features/rules/api/rules.ts
apps/web/features/rules/model/types.ts
apps/web/features/rules/rules.test.tsx
```

**Potential backend:** migration/table/repository/routes described in Section 11.6.

**Requirements:** optional; natural language; structured interpretation; skip; impact/provenance; later edit; no full policy-builder complexity during onboarding.

**Tests:**

- skip proceeds;
- rule persists;
- ambiguous parse requests confirmation;
- secrets are excluded from AI context;
- generated structured rule validates against closed schema.

## Task 11: Implement build progress and AI activity disclosure

**Create:**

```text
apps/web/app/(onboarding)/integrations/new/build/page.tsx
apps/web/features/onboarding/components/build-progress.tsx
apps/web/features/onboarding/components/compiler-visualization.tsx
apps/web/features/activity/components/background-task-disclosure.tsx
apps/web/features/providers/hooks/use-ai-analysis-task.ts
apps/web/features/onboarding/build-progress.test.tsx
```

**Refactor/reuse:**

```text
apps/web/app/adapters/[adapterId]/mapping/ai-task-polling.ts
```

**Requirements:** persistent task; calm stages; retries/cancel under disclosure; completion transition; privacy prompt only when required; selected research animation; reduced-motion alternative.

**Tests:**

- queued/preparing/analyzing/retrying/completed/failed/cancelled;
- polling cleanup;
- cancellation;
- stale fingerprint prompt;
- completion route and live-region announcement;
- reduced motion static state.

## Task 12: Build Integration shell and Overview

**Create:**

```text
apps/web/app/(workspace)/integrations/[integrationId]/page.tsx
apps/web/features/integrations/components/integration-shell.tsx
apps/web/features/integrations/components/integration-header.tsx
apps/web/features/integrations/components/integration-local-nav.tsx
apps/web/features/integrations/components/readiness-summary.tsx
apps/web/features/integrations/components/integration-overview.tsx
apps/web/features/integrations/integration-overview.test.tsx
```

**Requirements:** source/destination summary; one next action; approved/draft separation; recent meaningful activity; no generic KPIs; status copy exact.

**Tests:** every readiness message/action, loading/error/retry, archived state, mobile nav.

## Task 13: Decompose Mapping Studio and implement exception-first Decisions

**Refactor/replace:**

```text
apps/web/app/adapters/[adapterId]/mapping/page.tsx
```

**Create:**

```text
apps/web/app/(workspace)/integrations/[integrationId]/decisions/page.tsx
apps/web/features/decisions/model/types.ts
apps/web/features/decisions/model/presenter.ts
apps/web/features/decisions/api/decisions.ts
apps/web/features/decisions/components/decision-workspace.tsx
apps/web/features/decisions/components/decision-queue.tsx
apps/web/features/decisions/components/decision-queue-item.tsx
apps/web/features/decisions/components/decision-inspector.tsx
apps/web/features/decisions/components/decision-option-card.tsx
apps/web/features/decisions/components/recommendation-panel.tsx
apps/web/features/decisions/components/consequence-list.tsx
apps/web/features/decisions/components/review-mode-toggle.tsx
apps/web/features/decisions/components/keyboard-shortcut-bar.tsx
apps/web/features/evidence/components/evidence-drawer.tsx
apps/web/features/evidence/components/affected-artifacts.tsx
apps/web/features/decisions/decisions.test.tsx
```

**Requirements:** mapping/clarification presenter; full queue + focused inspector; one-by-one mode; filters; shortcuts; evidence; promote to rule; autosave/undo where meaningful; same source of truth as canvas; no default field mapper.

**Tests:**

- decision derivation from required unmapped target, clarification, lossy transform, risk, invalid mapping;
- accept/alternative/skip;
- blocking cannot skip;
- promote to rule;
- optimistic rollback or mutation error recovery;
- keyboard focus and shortcuts;
- queue/canvas invalidation event;
- no raw secret in evidence;
- axe and visual states.

## Task 14: Implement optional Source → Destination Canvas

**Add dependency only after research approval:**

```text
@xyflow/react
```

**Create:**

```text
apps/web/app/(workspace)/integrations/[integrationId]/canvas/page.tsx
apps/web/features/canvas/components/integration-canvas.tsx
apps/web/features/canvas/components/source-contract-node.tsx
apps/web/features/canvas/components/destination-contract-node.tsx
apps/web/features/canvas/components/compiler-node.tsx
apps/web/features/canvas/components/field-group-node.tsx
apps/web/features/canvas/components/mapping-edge.tsx
apps/web/features/canvas/components/canvas-toolbar.tsx
apps/web/features/canvas/components/canvas-accessible-list.tsx
apps/web/features/canvas/model/build-canvas-model.ts
apps/web/features/canvas/canvas.test.tsx
```

**Requirements:** dynamic import; no default freeform editing; synchronized decisions; accessibility list; large-contract grouping; stable layout; no continuous edge animation; expert filters.

**Tests:**

- model generation from same Integration state;
- decision path selection opens decision;
- resolved decision changes edge state;
- field search/filter;
- 500×500 stress/performance smoke based on existing scale fixtures;
- keyboard and accessible list parity;
- route bundle excludes React Flow from noncanvas routes.

## Task 15: Redesign automatic Tests and live verification

**Discover and refactor existing quality/test routes. Create:**

```text
apps/web/app/(workspace)/integrations/[integrationId]/tests/page.tsx
apps/web/features/testing/components/test-readiness-summary.tsx
apps/web/features/testing/components/test-group.tsx
apps/web/features/testing/components/test-failure-card.tsx
apps/web/features/testing/components/fixture-preview.tsx
apps/web/features/testing/components/live-verification-panel.tsx
apps/web/features/testing/components/live-call-guard-dialog.tsx
apps/web/features/testing/testing.test.tsx
```

**Requirements:** auto-run safe tests; passing groups collapsed; failures open; live modal exact; production explicit; reuse current quality pipeline and executions; no hidden live calls.

**Tests:** local auto-run trigger, blocking failure, warnings, stale tests after rule change, staging confirmation, production confirmation, masked payload, cancellation, activity entry.

## Task 16: Implement full Context & Rules workspace

**Create:**

```text
apps/web/app/(workspace)/integrations/[integrationId]/rules/page.tsx
apps/web/features/rules/components/rule-list.tsx
apps/web/features/rules/components/rule-card.tsx
apps/web/features/rules/components/assumption-card.tsx
apps/web/features/rules/components/rule-impact-dialog.tsx
apps/web/features/rules/rule-workspace.test.tsx
```

**Requirements:** confirmed/assumed/unresolved separation; edit and impact; immutable approved version; provenance; promote assumption; disable rule; regenerate affected draft/test state.

**Tests:** add/edit/disable, impact report, approved version unchanged, audit event, affected tests stale, rule-origin rendering.

## Task 17: Redesign Versions and drift review

**Discover/refactor current versions/diff/review routes. Create:**

```text
apps/web/app/(workspace)/integrations/[integrationId]/versions/page.tsx
apps/web/features/versions/components/version-timeline.tsx
apps/web/features/versions/components/version-card.tsx
apps/web/features/versions/components/impact-summary.tsx
apps/web/features/versions/components/contract-diff-view.tsx
apps/web/features/versions/components/generated-code-diff.tsx
apps/web/features/versions/version-workspace.test.tsx
```

**Requirements:** approved vs draft; business impact first; technical diffs; safe updates; breaking changes; manual refresh; monitoring event; approval gates; no silent update wording.

**Tests:** drift creates draft, approved immutable, impact counts, semantic-version recommendation, discard confirmation, approval blocked until decisions/tests pass.

## Task 18: Redesign Export and Git-first delivery

**Discover current export/review endpoints and GitHub capability. Create:**

```text
apps/web/app/(workspace)/integrations/[integrationId]/export/page.tsx
apps/web/features/export/components/export-readiness-panel.tsx
apps/web/features/export/components/github-pr-composer.tsx
apps/web/features/export/components/package-entry-point-selector.tsx
apps/web/features/export/components/generated-file-tree.tsx
apps/web/features/export/components/export-success-panel.tsx
apps/web/features/export/export.test.tsx
```

**Requirements:** readiness gates; real GitHub connection only; download fallback; generated/human-owned separation; same path update for new version; actual PR link; package entry points; evidence summary.

**Tests:** blocked readiness, download, GitHub unavailable honest state, PR request payload, existing export update path, no secrets/raw data, success link.

## Task 19: Consolidate Activity, Connections, and Settings

**Replace/redirect:**

```text
apps/web/app/executions/page.tsx
apps/web/app/audit/page.tsx
apps/web/app/privacy/page.tsx
apps/web/app/settings/page.tsx
```

**Create:**

```text
apps/web/app/(workspace)/activity/page.tsx
apps/web/app/(workspace)/connections/page.tsx
apps/web/app/(workspace)/settings/page.tsx
apps/web/app/(workspace)/settings/providers/page.tsx
apps/web/app/(workspace)/settings/privacy/page.tsx
apps/web/app/(workspace)/settings/preferences/page.tsx
apps/web/features/activity/*
apps/web/features/connections/*
apps/web/features/providers/settings/*
```

**Requirements:** plain-language activity; technical details; hash-chain export; honest connection capability; provider/privacy/preference settings; redirects; no lost functionality.

**Tests:** filters, audit detail, execution detail, AI deletion, connection empty state, provider management, privacy controls, legacy deep links.

## Task 20: Revamp the landing page

**Replace:**

```text
apps/web/app/page.tsx
```

**Create:**

```text
apps/web/features/marketing/components/compiler-hero.tsx
apps/web/features/marketing/components/product-arc.tsx
apps/web/features/marketing/components/trust-row.tsx
apps/web/features/marketing/components/product-preview.tsx
```

**Requirements:** exact Section 9.1; selected expressive component; current product screenshot; no fake logos; CTA routing depends on onboarding status; accessible reduced-motion alternative.

**Tests:** CTA route states, no AI-optional copy, mobile, dark, reduced motion, LCP and bundle checks.

## Task 21: Legacy cleanup and route migration

**Requirements:**

- add redirects;
- delete replaced UI only after all routes are covered;
- retain shared business logic extracted from legacy pages;
- remove obsolete CSS classes and duplicate tokens;
- remove Unicode icons;
- update metadata title/description;
- update README and UI documentation;
- update requirement traceability and implementation status;
- ensure no user-facing `Project`, `Adapter`, `Mapping Studio`, `Quality Workbench`, or `Privacy Console` remains except compatibility/help text.

**Verification searches:**

```bash
rg "Projects|New project|Adapter setup|New adapter|Mapping Studio|Quality Workbench|Privacy Console|AI optional" apps/web
rg "#e95832|Georgia|var\(--paper\)|var\(--accent\)" apps/web
```

Every remaining match must be justified.

## Task 22: Full accessibility, responsive, performance, and visual regression pass

**Required E2E journeys:**

1. fresh workspace → provider setup → describe Integration → import source/destination → skip context → build → review decisions → tests → export;
2. returning user → open Needs review Integration → resolve with keyboard → test;
3. add timezone rule → review impact → verify version draft;
4. contract drift → new draft → review impact;
5. live staging verification confirmation;
6. production guard cancellation;
7. dark/compact preference persistence;
8. mobile creation and decision review;
9. legacy route redirect;
10. provider failure and retry.

**Visual snapshots:**

```text
1440×1000 light comfortable
1440×1000 dark compact
1280×800 light
768×1024 light
390×844 light and dark
```

For landing, provider onboarding, Integration library, intent, contract import, build, decisions, canvas, tests, rules, versions, export, activity, settings.

**Accessibility gates:**

- no serious/critical axe violations;
- all workflows keyboard-complete;
- visible focus;
- canvas list parity;
- live regions do not spam;
- no color-only status;
- reduced motion works;
- touch targets remain usable in compact mode.

**Performance gates:**

- canvas code excluded from noncanvas route bundles;
- no core-route WebGL;
- no unnecessary animation library duplication;
- Integration list handles at least 500 rows without jank;
- decision queue handles large canonical fixtures;
- Canvas handles the existing 500×500 scale case with grouping or virtualization;
- no React hydration warnings;
- no console errors or warnings in final journeys;
- no regression of existing parser/compiler benchmark gates.

**Final command:**

```bash
pnpm check
pnpm --filter @morphism/web test:e2e
pnpm --filter @morphism/web test:a11y
pnpm --filter @morphism/web test:visual
pnpm audit --prod
```

All must pass or the final report must explicitly identify a pre-existing external blocker with evidence. Do not declare completion while failures caused by the branch remain.

---
# 13. Interaction, content, and state rules

## 13.1 Primary-action rule

Every screen has one visually dominant primary action. Secondary actions use outline/ghost treatment. Destructive actions use danger styling and never share the brand-primary treatment.

Examples:

```text
Provider onboarding     Connect provider
Intent                   Understand this integration
Confirm                  Confirm and provide contracts
Source                   Continue to destination
Destination              Validate destination / Continue
Context                  Build the first version
Decisions                Accept recommendation
Tests                    Resolve failure or Run live verification
Versions                 Review decisions / Approve version
Export                   Create GitHub pull request
```

Do not place multiple equally weighted purple buttons in one panel.

## 13.2 Error-message contract

Every error message must answer:

1. What failed?
2. What was preserved?
3. What can the engineer do now?
4. Is any external system affected?

Examples:

**Provider verification:**

```text
The provider rejected this key.
No Integration data was sent. Check the key or choose another provider.
```

**Build failure:**

```text
Morphism could not validate the provider response.
Your contracts and context are saved. Run the analysis again or inspect technical details.
```

**Autosave failure:**

```text
This decision was not saved.
The previous server version is still active. Retry before leaving this screen.
```

**Live call failure:**

```text
The Staging request failed before a valid response was returned.
Review the response details. Morphism did not mark the Integration as live-verified.
```

Never use `Something went wrong` without specific recovery.

## 13.3 Loading-state contract

- initial route loads use layout-matched skeletons;
- known short mutations use button states and local feedback;
- persistent tasks use resumable build/activity components;
- never replace a populated screen with a full-page spinner for a background refresh;
- stale visible data may remain with a subtle refreshing label;
- announce completion only for meaningful operations.

## 13.4 Empty-state contract

Every empty state must explain why it is empty and offer one real action.

Examples:

```text
No Integrations need attention.
Everything is ready or waiting on an optional action.
[View all integrations]
```

```text
No live connections yet.
File and schema Integrations do not require a connection. Add one when a supported live connector is used.
```

Do not use decorative empty states that hide the next task.

## 13.5 Content terminology

Always use:

```text
Integration
source contract
destination contract
decision
recommendation
assumption
confirmed rule
draft version
approved version
local verification
live verification
create pull request
```

Avoid in primary UX:

```text
adapter
project
mapping rule ID
AST
provider task
execution fingerprint
quality workbench
mapping studio
publish contract
pipeline
workflow node
```

These may appear in expert technical details or generated-code documentation where technically correct.

## 13.6 AI-language rules

- Say `Morphism recommends`, not `The AI thinks`.
- Say `Morphism could not determine`, not `AI confidence is low` unless the numeric score is useful and explained.
- Say `Review evidence`, not `View reasoning` where the latter suggests hidden chain-of-thought.
- Say `Building the first version`, not `Generating AI mappings`.
- Provider/model details live under technical disclosure or Settings.
- Never imply certainty unsupported by evidence.

---

# 14. Responsive behavior

## 14.1 Breakpoint intent

Use Tailwind breakpoints or project-standard equivalents, but design around these behavior transitions:

```text
≥1280px   full sidebar, two-pane review, detailed summary
1024px    narrower sidebar, two-pane review retained
768px     collapsible sidebar, queue/inspector resizable or stacked
<768px    navigation sheet, single-pane review, canvas defaults to accessible list/overview
```

## 14.2 Mobile priorities

- creation flow is fully usable on mobile;
- decision review is single-pane with sticky next/previous controls;
- code/schema editors use horizontal scrolling and full-screen expansion;
- Canvas may offer overview plus accessible mapping list rather than forcing dense graph interaction;
- tables become cards or preserve meaningful columns through horizontal scroll;
- no hover-only actions;
- no compact mode target smaller than 40px on touch.

## 14.3 Desktop priorities

- preserve queue context while inspecting a decision;
- allow dense field/evidence views in Expert mode;
- use sticky local navigation and decision progress where it aids continuity;
- avoid excessively wide text blocks;
- let canvas use available space without hiding the Integration header entirely.

---

# 15. Accessibility specification

Meet WCAG 2.2 AA for all redesigned production surfaces.

## 15.1 Keyboard

- logical tab order;
- skip link to main content;
- sidebar and local navigation keyboard operable;
- dialogs/sheets trap and restore focus;
- queue navigation does not steal arrow keys from form controls;
- documented shortcuts ignore text inputs and are disableable;
- every canvas selection has an accessible list equivalent;
- drag/drop always has a file-picker alternative;
- no action requires pointer precision.

## 15.2 Screen readers

- page and panel landmarks;
- one H1 per page;
- status labels include text;
- decision resolution uses polite live regions;
- background task progress is not announced every polling interval;
- test failures identify affected rule/field and recovery;
- canvas nodes have meaningful labels and connection descriptions;
- decorative compiler animation is hidden from accessibility APIs.

## 15.3 Visual accessibility

- AA contrast for text and controls;
- focus ring visible on all surfaces;
- color is never the sole signal;
- code font remains legible at 200% zoom;
- layouts remain usable at 400% zoom for primary flows;
- light and dark themes are independently checked, not mechanically inverted.

## 15.4 Motion

- use `useReducedMotion` or CSS media query consistently;
- reduce path animation to static highlighting;
- remove parallax, shader, or continuous glow in reduced mode;
- no flashing or rapid color cycling;
- motion does not delay task completion.

---

# 16. Security and privacy specification

## 16.1 Provider credentials

- remain write-only;
- never stored in React state longer than required for submission;
- never logged, rendered in errors, included in analytics, screenshots, or test fixtures;
- browser autocomplete settings chosen deliberately;
- custom endpoint URL validation and redirect/SSRF protections remain enforced server-side;
- UI displays storage mode without exposing secret material.

## 16.2 Source data

- raw files remain local by default;
- file-retention mode shown before upload and after profile;
- masked previews only in default evidence;
- restricted/never-shareable fields excluded from AI context;
- no decorative component receives raw data as props when masked summary suffices;
- copied sample components are reviewed for accidental telemetry or external requests.

## 16.3 Live environments

- production uses explicit visual and textual distinction;
- live-call confirmation never relies on color alone;
- payload preview masks secrets and restricted values;
- side effects are stated in plain language;
- connection-test calls use fixed safe payloads where possible;
- no automatic fallback from staging to production.

## 16.4 Third-party components

For every copied registry component:

- verify license;
- remove analytics, external image dependencies, remote fonts, or network calls;
- review package dependencies;
- replace arbitrary colors with semantic tokens;
- add reduced-motion behavior;
- add accessible semantics and keyboard behavior;
- pin runtime dependencies if any;
- document source and modifications.

Create:

```text
docs/design-research/third-party-component-attribution.md
```

when attribution is required.

---

# 17. Performance specification

## 17.1 Bundle strategy

- use Server Components for static/data-fetching shells where practical;
- keep client boundaries narrow;
- dynamically import React Flow and code-diff editors;
- do not import landing animation into workspace layout;
- use one animation runtime;
- remove unused Streamdown/AI UI dependencies from routes that do not need them;
- preserve existing TanStack Virtual behavior for large lists;
- avoid rendering full 500×500 field relationships simultaneously.

## 17.2 Runtime targets

Local-development values may vary, but the final production build should target:

```text
No route-level hydration warnings
No continuous idle CPU use in ordinary workspace screens
No unbounded polling
No layout shift from theme initialization
Interaction response under 200ms for queue selection and filters
Smooth scrolling for 500 Integration rows and large field lists
Canvas grouped/virtualized for the canonical scale fixture
```

Document route bundle sizes before and after. Any large increase must be explained.

## 17.3 Animation performance

- animate transform and opacity where possible;
- avoid animating box shadow, large filters, width/height on large trees;
- limit backdrop blur areas;
- avoid infinite canvas effects;
- pause nonessential animation outside viewport;
- test low-power/mobile emulation.

---

# 18. Testing strategy and required test cases

## 18.1 Unit tests

At minimum cover:

- Integration status derivation;
- next-action derivation;
- capability ordering and availability;
- creation-step validation;
- decision presenter and categorization;
- rule impact derivation;
- canvas model generation;
- status copy mapping;
- legacy vocabulary absence in user-facing selectors;
- theme/density preference behavior;
- privacy/evidence redaction presenters.

## 18.2 Component interaction tests

At minimum cover:

- provider form selection and verification states;
- intent compose/persist/retry;
- source method selection and file error recovery;
- destination schema mode switch;
- context skip and rule add;
- build cancel/retry/complete;
- queue filters and keyboard review;
- evidence drawer;
- decision-to-rule promotion;
- live-call guard;
- version impact tabs;
- export readiness and GitHub unavailable state;
- responsive/mobile navigation.

## 18.3 API tests

At minimum cover:

- onboarding status;
- Integration list/presenter;
- Integration detail/readiness;
- decision list and resolution;
- rule CRUD/impact if added;
- no raw secrets in responses;
- legacy route compatibility;
- status changes after decisions/tests/version approval;
- draft creation recovery;
- activity aggregation.

## 18.4 End-to-end tests

Use seeded deterministic data and mocked provider behavior. No paid provider call in tests.

Required journey assertions:

- exact copy on critical screens;
- back/refresh state recovery;
- all primary buttons perform real actions;
- first-time adaptive routing;
- provider gate;
- queue/canvas synchronization;
- local test auto-run;
- production live-call guard;
- approved version remains unchanged after drift;
- PR/download completion based on actual capability;
- legacy URLs redirect.

## 18.5 Visual regression

Snapshots should mask volatile timestamps and IDs. Establish approved baselines only after visual review. Test:

- light/dark;
- comfortable/compact;
- populated/empty/error;
- desktop/mobile;
- reduced motion when visually distinct.

## 18.6 Accessibility tests

Use automated axe checks plus manual keyboard journeys. Automated passing does not replace manual review of canvas, dialogs, live regions, and focus transitions.

---

# 19. Documentation and traceability deliverables

Update or create:

```text
docs/ui-architecture.md
docs/integration-experience.md
docs/design-system.md
docs/accessibility.md
docs/implementation-status.md
docs/requirement-traceability.md
docs/api.md
README.md
```

Required documentation content:

- new route map;
- Project/Adapter compatibility model;
- Integration status derivation;
- onboarding gate;
- component ownership and third-party sources;
- theme/density tokens;
- decision/evidence model;
- queue/canvas shared state;
- live-call safety;
- rule/version impact behavior;
- GitHub/download export behavior;
- keyboard shortcuts;
- testing commands;
- screenshots of final key screens.

Create a requirement traceability table linking each of the 35 approved decisions to implementation files and tests.

---

# 20. Definition of done

The redesign is complete only when all of the following are true.

## 20.1 Product comprehension

- A new engineer can state what Morphism produces after seeing the landing and first creation screen.
- First-time users are guided through provider setup and Integration creation without encountering an empty dashboard.
- Returning users can identify the next required action for every Integration from the library.
- “Integration” is the dominant product object everywhere.

## 20.2 Workflow integrity

- The full wow arc is functional: draft → exceptions → verification → PR/download.
- The default workspace shows only consequential decisions.
- Detailed mapping information remains available through canvas/evidence/expert views.
- Rules are optional early and editable later.
- Contract drift creates a new draft and preserves the approved version.
- Safe tests are automatic; live effects are explicit.

## 20.3 Visual quality

- The product has a recognizable contract-path-compiler visual language.
- It does not look like generic ShadCN defaults, a copied template, an IDE clone, or cyberpunk terminal cosplay.
- Light and dark themes feel intentionally designed.
- Daily-use surfaces remain calm.
- Expressive animation is concentrated in onboarding, progress, empty states, and milestones.

## 20.4 Engineering quality

- No giant replacement page recreates the current monolith.
- Domain and state derivation are centralized and tested.
- No fake functionality.
- No secret/raw-data regression.
- No serious accessibility violations.
- No console errors or hydration warnings.
- Full `pnpm check` and redesign test gates pass.
- Legacy deep links redirect safely.
- Existing compiler, security, privacy, versioning, execution, and export tests remain green.

## 20.5 Handoff quality

- Research documents explain component choices.
- Third-party components are owned, themed, accessible, and documented.
- Final screenshots and route inventory exist.
- Implementation status and traceability are updated.
- PR description explains architecture, migrations, visual direction, tests, risks, and follow-up items.

---

# 21. Explicit non-goals for this redesign

Do not turn this task into:

- a hosted Morphism runtime or SaaS control plane;
- multi-source/multi-destination orchestration UI;
- support for every possible connector backend;
- a full collaborative realtime editor;
- a custom code IDE;
- a billing/organization-admin system;
- a rewrite of deterministic compiler packages;
- a database-table rename solely for vocabulary purity;
- a marketing-site-only exercise;
- a prototype that does not use real application state.

The UX and architecture must leave room for these future directions without implementing them now.

---

# 22. Final executor report

At completion, produce a report containing:

1. Executive summary of the redesign.
2. Before/after route and information architecture map.
3. Visual direction chosen and why.
4. Components adopted/adapted/rejected from each registry.
5. Complete file-change summary by workstream.
6. Domain/API additions and compatibility behavior.
7. Screenshots of every major screen in light and dark.
8. Test commands and exact results.
9. Accessibility results and manual keyboard checks.
10. Bundle/performance comparison.
11. Security/privacy regression assessment.
12. Any remaining limitations, specifically distinguishing product non-goals from incomplete work.
13. PR link or final branch/commit list.

Do not claim “complete” without evidence from the final commands.

---

# 23. Final self-review checklist for Sol Ultra

Before opening the final PR, answer yes to every item:

- [ ] Did I read the brand pack and this entire specification before implementation?
- [ ] Did I audit the current repository and preserve hard-earned capabilities?
- [ ] Did I research components instead of indiscriminately installing them?
- [ ] Did I choose one coherent visual direction?
- [ ] Is ShadCN/Radix still the accessible primitive foundation?
- [ ] Is animation restrained and meaningful?
- [ ] Is AI mandatory during onboarding?
- [ ] Does the first-time flow avoid an empty dashboard?
- [ ] Is the default Integration workspace exception-first?
- [ ] Is the Canvas optional and synchronized with Decisions?
- [ ] Are rules optional early and editable later?
- [ ] Are local tests automatic and live calls explicit?
- [ ] Are approved versions immutable?
- [ ] Is Git-first delivery the primary ready-state action?
- [ ] Are generated and human-owned code clearly separated?
- [ ] Are unsupported connectors absent or honestly feature-gated?
- [ ] Are all primary actions real?
- [ ] Are legacy routes redirected?
- [ ] Are light/dark and comfortable/compact complete?
- [ ] Are keyboard, screen-reader, mobile, and reduced-motion flows verified?
- [ ] Are secrets and raw data protected?
- [ ] Did the full repository gate pass?
- [ ] Did I update documentation and traceability?

If any answer is no, continue working before presenting the result.
