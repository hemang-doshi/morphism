# ADR-0007: Checksum-bound publication governance

- Status: Accepted
- Date: 2026-07-10
- Deciders: Morphism maintainers

## Context

Morphism drafts are edited continuously, while reviewers and operators need a stable statement of exactly what was approved. Personal mode must remain frictionless, team mode needs real server-enforced separation of duties, and published contracts must survive later source drift and draft changes without mutation. Clarification answers and reconciliation exceptions also carry semantic authority and cannot be applied implicitly.

## Decision

Every approval records the canonical SHA-256 checksum of the assembled draft. Any source, target, mapping, transformation, validation, fixture, exception, or metadata change produces a different checksum and makes the approval stale. Publication re-runs the blocking Test Bench, requires approved required mappings, rejects open clarifications, enforces the workspace approval policy, confirms semantic-version impact, writes one immutable published row with its checksum, and creates a separate mutable draft.

Personal mode uses the implicit local owner and visibly marks self-approval. Team mode uses local salted-scrypt passwords, random session tokens stored only as SHA-256 hashes, `HttpOnly` and `SameSite=Strict` cookies, server-side role checks, and an independent raw-data permission. One-reviewer and four-eyes policies require an approver other than the draft author.

Clarification imports retain question, selected context, answer, author label, and timestamp as evidence and produce suggestions only. Reconciliation exceptions require a reason and a separate decision; approved exceptions are embedded in the published quality configuration and cleared from the next draft.

Manual drift compares a new profile with the published source profile. Removed mapped fields, mapped type changes, closed-enum additions, and likely mapped renames block review. Likely renames remain suggestions. Detection creates a new draft and never changes the published row.

Audit events are append-only rows chained in SQLite insertion order. The API recomputes the entire chain before reporting it valid and exports value-neutral JSON or spreadsheet-safe CSV.

## Consequences

- Review decisions are invalidated automatically by semantic draft changes without deleting historical approval evidence.
- Published checksums include inline quality fixtures and approved version-scoped exceptions.
- Old versions remain addressable and immutable while a new active draft evolves.
- Team mode requires an explicit owner account before activation; personal mode remains accountless.
- Accountless hosted clarification links remain out of scope; exported HTML works fully offline.

## Verification

Governance unit tests cover canonical checksums, typed diffs, semantic-version recommendations, the canonical drift set, and offline packet validation. Repository tests cover immutable publication, new-draft creation, approval/clarification evidence, session lookup, and audit-chain verification. API acceptance covers personal self-publication, mapper/reviewer/owner team publication, raw-data and provider-role denial, clarification export/import, version-scoped reconciliation exceptions, publication gates, drift-created drafts, and unchanged published checksums. Browser verification covers Review & Publish, versions, team settings, and the audit timeline in light and dark themes.
