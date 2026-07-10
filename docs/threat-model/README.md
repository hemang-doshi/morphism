# Threat model

## Assets

- Raw partner files and derived samples.
- Mapping contracts, business rules, approvals, and audit history.
- BYOK provider credentials.
- Generated adapters and execution outputs.

## Trust boundaries

- Browser ↔ localhost API.
- API/worker ↔ local SQLite and filesystem.
- Local system ↔ explicitly configured AI provider.
- Untrusted uploaded files ↔ parsers.
- Exported offline packets ↔ external respondents.

## Initial threats

- Malicious spreadsheet, CSV formula injection, parser exhaustion, path traversal, and decompression bombs.
- Secret or restricted-field leakage to AI providers.
- Local cross-site request forgery and untrusted-origin access.
- Role escalation or raw-data access bypass in team mode.
- Provider response injection and unsupported transformation execution.
- Audit-chain tampering and published-contract mutation.
- Credential disclosure through logs, errors, support bundles, or exports.

Controls and verification fixtures are expanded with the owning milestone. No external telemetry is enabled by default.
