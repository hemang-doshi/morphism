# ADR-0008: Shared executor and self-contained adapter bundles

Status: Accepted  
Date: 2026-07-11

## Context

Morphism must execute immutable contracts in the worker, CLI, and exported adapter with equivalent results. Exported adapters must work without a Morphism server, provider key, model call, or network access. Execution also needs durable progress, cancellation, retention, reports, lineage, and audit evidence without placing raw row data in SQLite.

## Decision

`@morphism/executor` is the single execution boundary. It filters to approved mappings, applies the closed deterministic AST, validates, enforces failure policy and approved reconciliation exceptions, preserves accepted row order, and generates output plus reports and optional lineage. The worker stores only job/execution metadata and artifact paths in SQLite; bytes live in restricted local files with explicit expiry and deletion.

`@morphism/compiler` embeds an immutable published contract and bundles the executor and its dependencies into one Node ESM runtime with esbuild. The export includes contract source, schema, declarations, fixtures, reports, provenance, tests, and CI. Compiler tests invoke that runtime in a separate Node process and compare it with internal execution.

## Consequences

- Runtime semantics cannot diverge between worker, CLI, and export without failing shared/parity tests.
- Export bundles are larger because parser and XLSX support are included, but they remain independently runnable and support every V1 input format.
- Draft execution remains possible but is explicitly non-production; compiler export requires a published contract.
- Lineage stays a separate opt-in artifact so normal output does not disclose source evidence.
