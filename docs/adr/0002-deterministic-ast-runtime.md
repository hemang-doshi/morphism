# ADR-0002: Typed AST with exact decimal and bounded evaluation

- Status: Accepted
- Date: 2026-07-10
- Deciders: Morphism maintainers

## Context

The contract must be portable, deterministic, safe to execute on untrusted partner data, and compilable to a standalone TypeScript adapter. V1 prohibits arbitrary code and requires exact financial arithmetic.

## Decision

Represent every transformation and safe expression as a discriminated, recursively validated AST in `@morphism/contract`. Evaluate it in `@morphism/transform` with explicit node-count, depth, string, regex, lookup, unit, and date constraints. Use Decimal.js configured to precision 40 and explicit rounding; decimal outputs remain strings unless the contract operation requires an integer that is safely representable.

Dates accept only configured formats. Timezone conversion interprets naive date-times in the contract's explicit source IANA zone and emits a target-zone-qualified representation. Runtime operations have no filesystem, process, dynamic-code, SQL, or network capability.

## Consequences

- The same AST can power UI, API, CLI, worker, and generated adapters.
- Contract evolution requires schema, runtime, compiler, test, and documentation changes together.
- The expression language is intentionally less flexible than JavaScript.
- Exact numeric strings require target serializers to apply explicit output-type policy.

## Verification

Complete-operation tests, fast-check properties, malicious-operation rejection, resource-limit tests, contract round-trip tests, golden fixtures, and compile-versus-runtime equivalence in Milestone 8.
