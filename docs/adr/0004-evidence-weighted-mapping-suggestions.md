# ADR-0004: Evidence-weighted deterministic mapping suggestions

- Status: Accepted
- Date: 2026-07-10
- Deciders: Morphism maintainers

## Context

Mapping suggestions must remain useful without AI, explain every score, distinguish ambiguity from incompatibility, support 500 source and 500 target fields, and learn from approved decisions without retaining raw examples. A name-only fuzzy matcher would overstate semantic certainty and make reruns difficult to audit.

## Decision

Keep suggestion logic in the framework-independent `@morphism/matcher` package. Candidate scores combine normalized names, token and abbreviation evidence, explicit semantic pairs, type compatibility, pattern compatibility, value-domain compatibility, and target-scoped approved mapping memory. Scores are rounded deterministically and mapped to the PRD confidence states; no suggestion is automatically approved.

Mapping memory is organisation- and target-schema-scoped. It stores source names, reviewed aliases, a validated declarative transform AST, and approval count, but no raw samples. Reusing an alias rewrites only typed `field` nodes in the stored AST. The API validates every saved mapping with the portable contract mapping schema before persistence.

The Studio uses independently virtualized source and target lists plus accessible SVG connector cards. Connectors supplement labelled controls and are not the only way to create or inspect a mapping.

## Consequences

- Manual and deterministic modes work offline without a provider key.
- Suggestion evidence, assumptions, risks, reversibility, and lossiness remain inspectable and portable.
- Ambiguous mappings remain clarification items until a user decides them.
- Target-schema changes cannot silently reuse memory from another schema version.
- The closed transform AST remains the sole execution representation.

## Verification

Matcher semantic, ambiguity, memory, alias-rewrite, and deterministic 500×500 tests; repository memory idempotence test; API boundary tests; and browser verification of manual multi-source mapping, approval, lock, undo/redo, virtualization, and light/dark connector rendering.
