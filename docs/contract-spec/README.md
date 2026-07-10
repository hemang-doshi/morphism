# Morphism contract v1

`morphism.contract.v1` is the authoritative portable definition of one source-record-to-target-record adapter. YAML is the human-authored representation; canonical JSON is the machine representation. Both are validated by the same Zod schema, and `contractJsonSchema()` exports JSON Schema draft 2020-12.

Required top-level sections are `spec`, `metadata`, `source`, `target`, `mappings`, `validations`, `reconciliation`, `tests`, `approvals`, `compatibility`, and `provenance`.

The optional `quality` section carries inline reviewed fixtures, the explicit invalid-row policy, and approved/requested reconciliation exceptions. Each exception includes its rule ID, reason, decision state, requester, timestamps, and decision evidence. Published contracts retain the section; a newly created draft never inherits an approved exception.

## Guarantees

- Unknown contract keys and unsupported operation names are rejected.
- YAML duplicate keys and aliases are rejected.
- Published semantic versions use `major.minor.patch`.
- Source and target fingerprints use the `sha256:` namespace.
- The AST contains no arbitrary code or network operation.
- Runtime recursion, operation count, string size, and regex shape are bounded.
- Decimal and monetary arithmetic never uses binary floating-point.
- Canonical JSON key ordering gives approvals and published versions a stable SHA-256 checksum.

The complete canonical example is [`examples/supplier-catalogue/contract.yaml`](../../examples/supplier-catalogue/contract.yaml). Parser, serializer, JSON Schema exporter, and types live in `packages/contract`.
