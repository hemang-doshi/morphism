# Visual-direction decision: Morphism Precision Compiler

Status: Selected
Decision date: 2026-07-14
Development lab: `/design-lab` in development only; production resolves it with `notFound()`

## Shared comparison content

Each lab direction consumes one typed fixture (`features/design-lab/fixture.ts`) so visual hierarchy—not different copy or a fabricated success state—drives the comparison. The fixture covers the landing hero, provider onboarding, Integration library, intent composer, contract import, build progress, decision queue/inspector, read-only Canvas, test readiness, version impact, and delivery. It explicitly marks provider status as representative, keeps tests blocked rather than passed, keeps the version as an unapproved draft, and reports GitHub pull requests as unsupported.

The lab also shows light comfortable, dark comfortable, light compact, and dark compact/reduced-motion variants. It is directly loadable only in development and has no production navigation link. It is design evidence, not runtime/provider/test/delivery evidence.

## Directions

### A. Precision Ledger

An editorial, sequential evidence ledger with restrained surfaces and strong ordinal rhythm. It is highly scannable and accessible, but understates Morphism’s compiler identity and feels too close to the existing document-oriented visual language.

### B. Compiler Atlas

A dark, topology-led workspace with nodes, grid structure, and luminous paths. It communicates transformation architecture strongly, but makes daily decisions feel like system operations, biases the whole product dark, and creates unnecessary responsive and motion pressure.

### C. Morphism Precision Compiler

A calm precision workspace for daily operation, with focused violet/cyan compiler intelligence at onboarding, build progress, empty states, and milestones. Contract blocks, transformation paths, compiler core, verified destination, and production-ready Integration form a recognizable Morphism motif without turning the product into a graph editor.

## Required weighted scorecard

Raw score: 1 weak, 5 strong. Weighted contribution is `(raw score ÷ 5) × criterion weight`; totals are out of 100. These are the exact seven canonical factors—no substitute criteria or unweighted totals.

| Canonical criterion | Weight | Precision Ledger raw | Weighted | Compiler Atlas raw | Weighted | Morphism Precision Compiler raw | Weighted |
|---|---:|---:|---:|---:|---:|---:|---:|
| Product clarity | 25% | 4 | 20 | 3 | 15 | 5 | 25 |
| Daily-use calmness | 20% | 5 | 20 | 2 | 8 | 5 | 20 |
| Developer credibility | 15% | 4 | 12 | 4 | 12 | 5 | 15 |
| Distinctive Morphism identity | 15% | 2 | 6 | 5 | 15 | 5 | 15 |
| Accessibility | 10% | 5 | 10 | 3 | 6 | 5 | 10 |
| Performance | 10% | 5 | 10 | 3 | 6 | 4 | 8 |
| Implementation maintainability | 5% | 5 | 5 | 3 | 3 | 4 | 4 |
| **Weighted total** | **100%** |  | **83** |  | **65** |  | **97** |

The hybrid wins by preserving maximum clarity and daily calm while making the compiler motif distinctive at the moments where it improves orientation. Its small performance/maintainability tradeoff is limited to one owned motif and route-isolated Canvas code.

## Selected production grammar

- **Typography:** Geist Sans for interface and conclusions; Geist Mono for contracts, paths, versions, methods, checksums, and artifacts. No active Georgia display treatment.
- **Color:** neutral precision surfaces; violet indicates compiler intelligence or selected focus; cyan indicates verified movement/completion; amber and red remain consequence/risk states. No generic blue SaaS palette or cyberpunk neon.
- **Shape:** compact contract blocks, thin paths, explicit compiler core, verified destination block, and a quiet Integration-ready conclusion.
- **Depth:** borders and tonal grouping first; restrained shadow only for overlays and selected milestone cards. Avoid gratuitous glassmorphism.
- **Motion:** CSS for hover/focus; Motion for state-linked layout/presence and one-shot compiler-path progress. Reduced motion swaps paths for static state changes and preserves every conclusion.
- **Density:** comfortable is default; compact reduces spacing and row height without reducing target size, type legibility, or information.
- **Diagram use:** the compiler motif explains state; React Flow appears only in the optional Canvas inspection view.

## Application by context

| Context | Visual intensity |
|---|---|
| Landing and first onboarding | Full compiler motif, restrained one-shot path movement |
| Intent confirmation and contract import | Quiet contract blocks and clear relationship labels |
| Persistent build | Compiler core and stage transitions tied to server state |
| Integration library and Decisions | Low-motion precision workspace; violet only for focus/intelligence |
| Canvas | Diagram-rich but read-only and secondary |
| Tests, Versions, Activity, Settings | Evidence-first neutral surfaces; status color has text/icon equivalents |
| Approval and export milestones | Brief compiler-to-artifact confirmation, never confetti or looping effects |

## Rejection and cleanup rule

Precision Ledger and Compiler Atlas remain isolated development references only until the production direction is validated. Before handoff, rejected lab code is deleted; until then the entire lab is dev-only, returns `notFound()` in production, and has no production import or navigation link. No design-lab component may become a user-facing success state or replace capability-backed data.
