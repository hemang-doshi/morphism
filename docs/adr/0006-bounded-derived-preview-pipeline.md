# ADR-0006: Bounded derived preview and shared quality pipeline

- Status: Accepted
- Date: 2026-07-10
- Deciders: Morphism maintainers

## Context

Preview, validation, reconciliation, and test results must agree with later execution while the default source-retention policy deletes uploaded bytes after profiling. Persisting an arbitrary raw sample would weaken that policy, while rebuilding each quality surface independently would create semantic drift. Large or adversarial sources also require a hard UI and compute bound.

## Decision

The profiler derives and persists at most 1,000 preview rows. It prioritizes the first 100 representative rows plus bounded failing, outlier, rare-enum, missing-identifier, and duplicate-identifier evidence. Values classified as sensitive are replaced with privacy tokens before persistence. These rows are part of the derived profile; raw source bytes remain temporary unless encrypted retention is explicitly enabled.

`@morphism/pipeline` is the shared deterministic quality boundary. It executes the closed mapping AST one mapping at a time so partial target records and lineage remain inspectable, applies target-schema and custom validation rules, classifies rows under the selected failure policy, and performs exact reconciliation over accepted rows. The same boundary drives the Test Bench, deterministic reruns, generated edge-case suggestions, and explicit golden-output acceptance.

Unapproved suggestions may be previewed, but their failures are warnings and they never satisfy publication completeness. Golden outputs are never silently created or updated: a fixture remains review-only until the user enters the exact acceptance phrase.

## Consequences

- Preview works after temporary upload deletion and remains bounded in storage, API responses, and rendering.
- Sensitive values are masked before derived sample persistence; non-sensitive sampled values are intentionally retained in the local profile for quality work.
- Preview and tests share transformation, validation, and reconciliation semantics with execution packages.
- Failure policies are explicit: invalid rows are quarantined, rejected, or block the run.
- Generated edge cases are deterministic review suggestions, not automatically accepted evidence.

## Verification

Profiler tests cover bounded selection, identifier anomalies, rare values, and masking. Pipeline tests cover the canonical invalid fixture, all three failure policies, strict calendar dates, mapping completeness, deterministic reruns, schema/custom validation, zero-tolerance count and monetary reconciliation, explicit golden acceptance, and generated edge cases. API integration and browser verification cover configuration persistence, lineage, issue filtering, paging, reconciliation, and the Test Bench.
