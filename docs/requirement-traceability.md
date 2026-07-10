# Requirement traceability

This document is the verification index for `MORPHISM_PRODUCT_SPEC_v0.1.md`. The PRD remains authoritative. Detailed one-row-per-requirement coverage is populated as each owning milestone begins, so a requirement is never marked implemented on architectural intent alone.

| PRD area | Requirement IDs | Owning milestone | Implementation | Verification | Status |
|---|---|---:|---|---|---|
| Projects and adapters | FR-PROJ-001…006 | 3 | — | — | Planned |
| Source ingestion | FR-SRC-001…012 | 2–3 | — | — | Planned |
| Target schema | FR-TGT-001…007 | 3 | — | — | Planned |
| Mapping suggestions | FR-MAP-001…010 | 4–5 | — | — | Planned |
| Transformations | FR-TRN-001…010 | 1, 4 | — | — | Planned |
| Preview | FR-PRV-001…006 | 6 | — | — | Planned |
| Validation | FR-VAL-001…005 | 1, 6 | — | — | Planned |
| Reconciliation | FR-REC-001…003 | 1, 6 | — | — | Planned |
| Test generation | FR-TST-001…006 | 6 | — | — | Planned |
| Execution | FR-EXE-001…010 | 8 | — | — | Planned |
| Versioning and drift | FR-VER-001…011 | 7 | — | — | Planned |
| Roles and approvals | FR-RBAC-001…009 | 7 | — | — | Planned |
| Clarification | FR-CLR-001…007 | 4, 7 | — | — | Planned |
| Auditability | FR-AUD-001…005 | 7 | — | — | Planned |
| Canonical acceptance | AC-001…026 | 0–9 | — | — | Planned |

## Foundation evidence

| Criterion | Implementation | Verification | Status |
|---|---|---|---|
| AC-001 fresh start foundation | `package.json`, `pnpm-workspace.yaml`, `turbo.json`, `apps/*`, `packages/database` | `migrations.test.ts`, `app.test.ts`; install/build/dev/live health smoke 2026-07-10 | Foundation verified; sample seeding due M3 |
| AC-026 designed landing and empty dashboard | `apps/web/app/page.tsx`, `apps/web/app/dashboard/page.tsx`, `theme-toggle.tsx`, `styles.css` | Playwright semantic snapshot and visual inspection, light/dark, zero final console errors 2026-07-10 | Foundation states verified; all V1 pages due later milestones |

Every functional requirement and acceptance criterion will have at least one Given/When/Then automated or documented manual test before V1 completion.
