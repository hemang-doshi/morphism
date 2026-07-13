# Visual, accessibility, and browser evidence index

Status date: 2026-07-14
Approved screenshot files currently present: **none**

This index reserves every required evidence slot without representing missing artifacts as captured or reviewed. A slot moves to “approved” only after the route uses capability-backed data, the coordinator reviews the image, and the committed file/checksum is recorded here.

## Legacy baseline capture — pending

Each legacy screen requires populated and empty coverage where applicable, light/dark, at 1440×1000 and 390×844. No baseline image was captured in the research lane.

| Legacy screen | 1440 light | 1440 dark | 390 light | 390 dark |
|---|---|---|---|---|
| Landing | Pending | Pending | Pending | Pending |
| Login | Pending | Pending | Pending | Pending |
| Dashboard/Projects | Pending | Pending | Pending | Pending |
| Project/Adapter library | Pending | Pending | Pending | Pending |
| Adapter setup/source | Pending | Pending | Pending | Pending |
| Mapping Studio | Pending | Pending | Pending | Pending |
| Quality Workbench | Pending | Pending | Pending | Pending |
| Review | Pending | Pending | Pending | Pending |
| Executions/list and detail | Pending | Pending | Pending | Pending |
| Audit | Pending | Pending | Pending | Pending |
| Privacy Console | Pending | Pending | Pending | Pending |
| Settings/team | Pending | Pending | Pending | Pending |

Baseline accessibility-tree capture and browser console inventory are also **pending**; the repository/bundle audit is not a substitute.

## Production screenshot matrix — pending

Required viewport projects are configured for:

1. 1440×1000 light comfortable;
2. 1440×1000 dark compact;
3. 1280×800 light comfortable;
4. 768×1024 light comfortable;
5. 390×844 light comfortable;
6. 390×844 dark compact.

| Major screen | Route contract | Light evidence | Dark evidence | Data/capability prerequisite |
|---|---|---|---|---|
| Landing | `/` | Pending visual review | Pending visual review | Final shell/copy |
| Provider onboarding | `/onboarding/provider` | Pending visual review | Pending visual review | Provider/error states stable |
| Integration library | `/integrations` | Pending | Pending | Deterministic Integration fixture |
| Intent | `/integrations/new` | Pending | Pending | Recoverable creation draft |
| Endpoint confirmation | `/integrations/new/confirm` | Pending | Pending | Test-only interpretation fixture |
| Source contract import | `/integrations/new/source` | Pending | Pending | Real profiling fixture |
| Destination contract import | `/integrations/new/destination` | Pending | Pending | Persisted schema fixture |
| Optional context/rules | `/integrations/new/context` | Pending | Pending | Closed rule fixture |
| Build | `/integrations/new/build` | Pending | Pending | Test-only provider transport and persistent task |
| Overview | `/integrations/[id]` | Pending | Pending | Integration/readiness fixture |
| Decisions | `/integrations/[id]/decisions` | Pending | Pending | Consequential decision fixture |
| Canvas | `/integrations/[id]/canvas` | Pending | Pending | Contract/decision fixture and semantic parity |
| Tests | `/integrations/[id]/tests` | Pending | Pending | Persisted redacted verification run |
| Context & Rules | `/integrations/[id]/rules` | Pending | Pending | Rule impact fixture |
| Versions | `/integrations/[id]/versions` | Pending | Pending | Immutable approved + substantive draft fixture |
| Export | `/integrations/[id]/export` | Pending | Pending | Approved version and real package manifest |
| Connections | `/connections` | Pending visual review | Pending visual review | Final honest capability empty state |
| Activity | `/activity` | Pending | Pending | Redacted lifecycle/audit fixtures |
| Settings | `/settings` | Pending visual review | Pending visual review | Provider/privacy/workspace parity |

`apps/web/e2e/helpers/evidence-matrix.ts` mirrors this route contract. `visual.spec.ts` registers each slot as skipped with its reason until evidence can be captured; skipped tests are pending work, not passing visual proof.

## Browser journey status

- Preference persistence: implemented in `preferences.spec.ts`; final clean run pending.
- Legacy redirects: specified in `legacy-routes.spec.ts`; activation remains gated on route parity.
- Fresh workspace, keyboard decisions, rule impact, drift, staging/production confirmation, mobile review, and provider recovery: explicitly pending safe fixtures.
- No in-process provider transport exists yet. The boundary is defined in `test-fixture-contract.md` and `apps/web/e2e/helpers/safe-fixture-contract.ts` only.

## Accessibility evidence status

- Automated axe helper and serious/critical threshold: configured.
- Console warning/error, page-error, and hydration failure guard: configured.
- Approved axe reports: none yet.
- Manual keyboard, focus, Canvas/list parity, reduced-motion, forced-colors, zoom, and touch review: pending.
