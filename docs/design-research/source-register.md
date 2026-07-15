# Research source register

Access date: 2026-07-14. This register distinguishes primary-source observations from Morphism-specific inferences. Links support the feature or policy observed; adopt/adapt/reject decisions remain Morphism design judgments.

## Component and testing sources

| Source owner | Primary source | What it supports | License/terms treatment | Morphism decision trace |
|---|---|---|---|---|
| ShadCN | [Components](https://ui.shadcn.com/docs/components) | Open-code component composition and locally owned wrappers | Verify notice/license on copied source; no registry styling is authoritative | Adopt owned wrappers |
| Radix | [Accessibility overview](https://www.radix-ui.com/primitives/docs/overview/accessibility) | WAI-ARIA-aligned keyboard/focus primitive behavior | Runtime dependency license retained through package metadata | Adopt primitive foundation |
| Motion | [LazyMotion](https://motion.dev/docs/react-lazy-motion) and [MotionConfig reduced motion](https://motion.dev/docs/react-motion-config) | Feature loading and user reduced-motion behavior | Runtime dependency; no copied registry styling | Adopt one animation runtime |
| React Flow | [Accessibility](https://reactflow.dev/learn/advanced-use/accessibility), [performance](https://reactflow.dev/learn/advanced-use/performance), and [TypeScript](https://reactflow.dev/learn/advanced-use/typescript) | Optional diagram accessibility, large-flow performance, and typed nodes/edges | Runtime dependency; custom Morphism nodes/edges | Conditional Canvas-only adoption |
| Magic UI | [Repository](https://github.com/magicuidesign/magicui) and [Animated Beam](https://magicui.design/docs/components/animated-beam) | Beam/grid/file-tree/progress concepts and upstream source/license record | Copy only clearly MIT-covered source with notice; otherwise reimplement the concept | Adapt selected concepts |
| Aceternity UI | [Component index](https://ui.aceternity.com/components) and [license](https://ui.aceternity.com/licence) | Candidate availability and redistribution/use constraints | No direct source adoption for this revamp | Reject candidates |
| 21st.dev | [Terms](https://21st.dev/terms) | Marketplace terms and lack of one uniform component-level reuse guarantee | Per-author source/license would require separate verification | Research only; reject direct copy |
| TanStack Query | [React overview](https://tanstack.com/query/latest/docs/framework/react/overview) | Server-state ownership, cancellation/retry/query behavior entry point | Runtime dependency | Adopt for product server state |
| Playwright | [Projects](https://playwright.dev/docs/test-projects), [web server](https://playwright.dev/docs/test-webserver), and [accessibility testing](https://playwright.dev/docs/accessibility-testing) | Project matrices, owned server lifecycle, screenshots, and axe integration | Development dependency | Adopt; visual, accessibility, and responsive evidence recorded |

Playwright 1.61 documentation was resolved through Context7 as `/microsoft/playwright/v1.61.0` before the configuration remediation. Package versions in the ledger are read from the worktree manifest/lockfile; they are not inferred from documentation pages.

## Developer-product sources

| Product | Primary sources | Observed pattern | Morphism inference |
|---|---|---|---|
| Linear | [Select issues](https://linear.app/docs/select-issues), [Search](https://linear.app/docs/search) | Keyboard-continuous selection, navigation, contextual actions, filtered lists | Adapt stable queue position and scoped shortcuts; do not copy issue visual language |
| Vercel | [Deployments overview](https://vercel.com/docs/deployments/overview), [Managing deployments](https://vercel.com/docs/deployments/managing-deployments), [Logs](https://vercel.com/docs/logs) | Durable status, resources, logs, errors, and environment filters | Adapt persisted build/readiness evidence; never imply hosted deployment |
| Stripe | [API keys](https://docs.stripe.com/keys) | Explicit sandbox/live credential separation and key security | Adapt environment/credential/side-effect confirmation; strengthen production guard |
| GitHub | [Pull request reviews](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/reviewing-changes-in-pull-requests/about-pull-request-reviews) | Review outcomes bound to proposed changes and policy | Adapt checksum-bound version approval; omit PR controls without capability |
| Supabase | [Database overview](https://supabase.com/docs/guides/database/overview) | Stable product navigation with contextual technical depth such as Table Editor | Adapt product-level shell plus Integration-local expert tools |
| Resend | [API introduction](https://resend.com/docs/api-reference/introduction), [CLI](https://resend.com/docs/cli) | Concise authentication, standard errors, masked diagnostics, direct setup proof | Adapt short BYOK onboarding and actionable verification failure |

## Evidence limitations

- Public documentation describes capabilities and interaction semantics, not every visual detail of a current authenticated product UI.
- No competitor screenshot is bundled or treated as a Morphism design asset.
- The removed design lab used canonical Morphism content, not copied product copy or layouts; its scored decision record remains in `visual-direction-decision.md`.
- The historical pre-revamp interface was not captured and has not been reconstructed; before/after IA claims rely on the retained repository and route audits.
- Final Morphism visual and accessibility evidence is indexed in `evidence-index.md`: 114 approved snapshots passed a deterministic rerun and accessibility passed 38/38. The separate responsive matrix passed 30/30.
- The in-process provider transport is a test-only fixture. It is not a production provider, connector, live-call, or GitHub capability, and no external success may be inferred from its results.
