# Developer-product interaction patterns

This audit extracts interaction principles from current developer products. It is not a visual-cloning brief. Morphism retains its own contract/compiler identity, local-first privacy boundary, and exception-first workflow. Primary public sources were rechecked on 2026-07-14; source pages support the observed interaction model, while Morphism decisions are our synthesis.

## Pattern decisions

| Product | Pattern observed | Why it works | Decision | Exact Morphism screen | Accessibility/complexity risk | Primary source |
|---|---|---|---|---|---|---|
| Linear | Dense lists preserve a highlighted item, keyboard navigation, selection, and contextual actions | Repeated work stays spatially stable and power users can move without losing row context | **Adapt:** one primary row action and scoped queue shortcuts. **Reject:** generic issue styling, hover-only actions, and a premature global command palette | `/integrations`; `/integrations/[id]/decisions` | Shortcuts must not fire in inputs; highlighted/selected/current states need distinct semantics; every action stays discoverable without hover | [Select issues](https://linear.app/docs/select-issues) and [Search](https://linear.app/docs/search) |
| Vercel | Deployment details lead with durable status, build output, resources, logs, errors, and environment filtering | Users can answer “what happened, where, and what can I inspect?” without reading an undifferentiated log stream | **Adapt:** persisted build stages, conclusion, evidence, and recovery. **Reject:** hosted deployment vocabulary or any fabricated infrastructure success | `/integrations/new/build`; `/activity` | Status cannot be color-only; logs/evidence need progressive disclosure and stable reading while updates arrive | [Deployments overview](https://vercel.com/docs/deployments/overview), [Managing deployments](https://vercel.com/docs/deployments/managing-deployments), and [Logs](https://vercel.com/docs/logs) |
| Stripe | Sandbox/test and live modes use explicit credential boundaries and consequences | Environment and credential identity are visible before privileged requests, reducing accidental real effects | **Adapt:** server-generated external-call preview with environment, method, endpoint, masked payload, credential label, and side effect; stronger production confirmation. **Reject:** raw key display or color-only mode distinction | `/onboarding/provider`; `/settings/providers`; any capability-backed live verification panel | Confirmation must restore focus, remain keyboard-complete, and use text plus structure—not warning color alone | [API keys and sandbox/live mode](https://docs.stripe.com/keys) |
| GitHub | Pull-request review separates comment, approval, requested changes, unresolved conversations, and merge policy | A review outcome is bound to a concrete change set and preserves an inspectable history | **Adapt:** checksum-bound approval, affected artifacts, immutable versions, and explicit delivery result. **Reject:** a PR action or success state without real GitHub capability | `/integrations/[id]/versions`; `/integrations/[id]/export` | Large diffs need semantic summaries and contained lazy detail; approval cannot be inferred from visual badges | [About pull request reviews](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/reviewing-changes-in-pull-requests/about-pull-request-reviews) |
| Supabase | Stable product navigation opens into contextual technical tools such as the Table Editor while preserving a clear domain hierarchy | Technical depth is available without promoting storage architecture to the product’s primary noun | **Adapt:** four product-level destinations plus Integration-local technical views. **Reject:** database tables, jobs, and internal services as top-level objects | Workspace shell; `/integrations/[id]/canvas`; `/integrations/[id]/tests`; `/integrations/[id]/versions` | Deep tools need current-location semantics, responsive navigation, and non-visual equivalents for diagrams | [Database overview and Table Editor](https://supabase.com/docs/guides/database/overview) |
| Resend | Concise authentication documentation, masked credential diagnostics, and direct proof of configuration | Developers see the minimum setup, a concrete verification result, and actionable failures without a tutorial maze | **Adapt:** provider, storage mode, write-only key, optional endpoint/model, explicit test preview, then first Integration. **Reject:** connector marketplace or tutorial carousel before the goal | `/onboarding/provider`; `/settings/providers` | Keys remain write-only; validation/retry must preserve non-secret input and avoid announcing secrets or raw errors | [API introduction](https://resend.com/docs/api-reference/introduction) and [CLI diagnostics](https://resend.com/docs/cli) |

## Morphism synthesis: focused intelligence workspace

The queue-plus-focused-inspector model is a Morphism synthesis of the evidence above, not a claim copied from one product. Decisions shows conclusion, evidence, assumptions, consequences, and affected artifacts; it never shows hidden chain-of-thought or raw provider responses and never makes chat the sole operating surface.

## Applied hierarchy

### Library

An Integration row answers four scan questions in order: what it connects, whether it needs attention, why that matters, and what the next action is. Secondary metadata—Collection, version, provider/model provenance, updated time—is available without competing with the action.

### Creation

Creation begins with a plain-language outcome, not a connector marketplace. Morphism interprets the goal, the user confirms source and destination, then adds actual contracts. Optional context and rules remain skippable. Browser refresh and back navigation recover the same server-side draft.

### Workspace

Overview states the conclusion. Decisions contains only ambiguity, risk, missing requirements, consequential assumptions, and failed checks. Canvas is an optional inspection surface synchronized to the same state. Tests and Versions preserve technical depth without turning the default experience into an IDE.

### Delivery

Readiness is a server-derived conclusion, not a progress percentage. A version must be explicitly approved before delivery. The only active completion path is one the system can perform: package download now, real GitHub pull request only when a verified GitHub capability exists.

## Interaction rules derived from the audit

1. A screen has one primary job and one primary action per visible object.
2. Status language states the consequence: “2 decisions block safe tests,” not “Review pending.”
3. Technical evidence is adjacent to the conclusion but collapsed by default when it is not required for action.
4. Every asynchronous operation has a durable server state, a terminal-state definition, and an explicit recovery action.
5. A disabled or unavailable capability explains why and what works now; future methods are never styled as active controls.
6. Production and live side effects require more than a color change: explicit environment text, side-effect summary, and stronger confirmation.
7. Keyboard shortcuts are scoped, discoverable, and never steal keystrokes from form fields.
8. Mobile keeps the same decisions and evidence. Queue and inspector become sequential surfaces rather than compressed columns.
