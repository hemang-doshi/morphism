# ADR-0003: Bounded streaming source parser boundary

- Status: Accepted
- Date: 2026-07-10
- Deciders: Morphism maintainers

## Context

Morphism accepts untrusted CSV, TSV, XLSX, JSON, and NDJSON files up to 100 MB and 250,000 rows. XLSX is a ZIP container and the initially implemented ExcelJS in-memory reader required roughly 240 seconds to parse/profile the canonical 20k×38 fixture, violating the 10-second requirement.

## Decision

Keep parsers in the framework-independent `@morphism/parsers` package behind typed, bounded results and errors. Text formats use a custom finite-state delimiter parser and expose an arbitrary-chunk streaming row generator. XLSX uses:

1. a lazy yauzl metadata pass with entry, per-entry, and aggregate expansion limits;
2. explicit macro-entry rejection and sheet metadata extraction;
3. ExcelJS's streaming worksheet reader with styles and hyperlinks ignored;
4. cached formula results only—never formula calculation.

The lightweight metadata pass also works around ExcelJS 4.4's workbook-entry ordering bug by supplying the already-validated sheet model before streaming rows.

## Consequences

- Canonical XLSX parse/profile time fell to roughly two seconds on the local benchmark machine.
- No archive entry is extracted to a user-controlled path.
- XLSX remains limited to 50 MB compressed and 1 GB aggregate declared expansion.
- Text streaming supports UTF-8, UTF-16LE, quoted newlines, and arbitrary chunk boundaries; streamed UTF-16BE requires bounded upload conversion.

## Verification

CSV property fuzz tests, one-character stream-chunk tests, hidden-sheet/formula XLSX tests, archive/macro/depth/size fixtures, canonical XLSX benchmark, and 100k×50 CSV benchmark.
