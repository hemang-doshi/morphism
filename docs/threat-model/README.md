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

## BYOK AI boundary controls

| Threat | Control | Verification |
|---|---|---|
| Provider-key disclosure | Browser submits keys once over localhost; public responses expose status only. Session keys remain in API memory, environment keys remain outside SQLite, and persisted keys use a provider-key domain-separated AES-256-GCM envelope. Fastify redacts authorization/cookie headers; audits contain no secret material. | Security round-trip/tamper test and API assertion that the submitted key never appears in the response. |
| Secret, restricted, or raw-value transmission | Privacy preparation excludes detected secrets, `restricted`, and `neverShareable` fields. All default samples become type/privacy tokens. The UI shows readable and exact raw JSON, and each field/sample can be removed. | Provider and API integration tests assert blocked field names and secret values are absent; browser snapshot shows `raw values off`. |
| Approval confused-deputy or TOCTOU | Preview payloads have a stable SHA-256 context fingerprint. The send endpoint rebuilds the payload and rejects any stale fingerprint. | API stale-fingerprint test and browser removal flow where send is disabled until refresh. |
| SSRF through OpenAI-compatible endpoints | Exact endpoint acknowledgement, URL credential rejection, HTTP only for loopback, DNS/IP private and link-local rejection, and redirect rejection on the provider fetch path. | Provider endpoint unit tests. DNS rebinding remains a residual risk for long-lived requests and is rechecked on every resolved request URL. |
| Prompt or provider-response injection | The provider receives a closed task payload and supported-transform identifier. Responses must pass a strict Zod schema, known-field checks, and the portable closed transform AST before display. AI text is rendered through the maintained AI Elements response component. | Unsupported `javascript`, unknown target/source, and mocked structured-output tests. |
| Automatic semantic authority | Model confidence contributes at most 20%. AI may return only suggested/clarification/invalid proposals. The response is held outside the contract until a distinct user action, and it can never create an approved mapping. | Ambiguous-price API acceptance test verifies `needs_clarification` and unchanged draft. |
| Silent fallback or uncontrolled spend | Provider, model, endpoint host, maximum tokens, timeout, configured pricing estimate, and retention warning are shown before send. Failures do not fall back. | Unit/API failure paths and Privacy Preview browser evidence. |
| Sensitive prompt/response history | The AI ledger retains fingerprints, counts, token/cost metadata, status, and provider provenance only. Raw prompts and raw responses are not stored. AI history has an independent explicit deletion control. | Repository/API inspection and Privacy Console browser evidence. |

## Governance and local identity controls

| Threat | Control | Verification |
|---|---|---|
| Draft changed after approval | Approval records bind to the canonical assembled-contract checksum; publication accepts only current-checksum decisions and re-runs all blocking gates. | API team and personal publication tests. |
| Published-contract mutation | Publication writes a checksummed immutable row and creates a distinct active draft; prior published rows are never updated. All draft repository mutations resolve through the adapter's active draft ID. | Repository immutability test and drift API acceptance. |
| Role or raw-data bypass | Team sessions resolve role and raw-data permission in the API pre-handler. Provider, mapping, review, publication, execution/export, and workspace administration have explicit server-side role sets. Source, quality, and AI sample paths require raw-data permission. | Mapper provider denial, mapper publication denial, and reviewer raw-source denial tests. |
| Password or session disclosure | Salted scrypt password hashes, 256-bit tokens, token hashes at rest, 12-hour expiry, `HttpOnly` and `SameSite=Strict` cookies, and redacted cookie logs. | Login/session repository and API tests. |
| Silent clarification authority | Offline answers are type/enum validated, retain author/timestamp evidence, and return review-only suggestions without mapping mutation. HTML packets perform no network request. | Governance packet and API import tests. |
| Permanent reconciliation bypass | Exception reason and decision are audited and stored in the published version; publication clears exceptions from the next draft. | Pipeline and personal-publication API tests. |
| Audit tampering or spreadsheet injection | Each event hashes its predecessor and immutable content. Reads recompute the full insertion-order chain. CSV cells are quoted and formula-prefixed values are neutralized. | Repository chain test, API audit inspection, and browser Valid indicator. |
