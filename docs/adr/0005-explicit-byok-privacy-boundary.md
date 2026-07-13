# ADR-0005: Explicit BYOK privacy and provider boundary

- Status: Accepted
- Date: 2026-07-10
- Deciders: Morphism maintainers

## Context

Model-assisted mapping can improve semantic suggestions, but source profiles may contain partner identifiers, personal data, secrets, and contract details. Provider SDKs differ, custom endpoints introduce SSRF risk, model output is untrusted, and a model proposal must never become a contract decision without a user action.

## Decision

Keep all provider traffic behind the local `@morphism/provider-sdk` boundary. OpenAI, Anthropic, Gemini, Mistral, and OpenAI-compatible models use direct AI SDK adapters and one strict structured-response schema. Custom endpoints require an explicit acknowledgement, HTTPS unless loopback, public DNS resolution, and redirect rejection.

Every mapping request is a two-step operation. The API derives a minimized outbound payload, replaces all sample values with safe type or privacy tokens, excludes secret, restricted, and never-shareable fields, and returns a stable context fingerprint. The browser shows readable and raw forms and allows fields or samples to be removed. The send endpoint reconstructs the payload and rejects a stale fingerprint.

Provider keys are write-only to browser JavaScript. They may live in server memory, come from environment variables, or use a domain-separated AES-256-GCM envelope when `MORPHISM_MASTER_KEY` is available. Logs and audit events store no key, prompt, or raw response.

Model responses are schema-validated against known source/target fields and the closed transformation AST before display. The model contribution is capped at 20% of combined confidence. Responses enter a separate review state; adding proposals to the draft is a distinct user action, and proposals remain unapproved.

## Consequences

- Manual and deterministic operation remain available without a provider.
- The user can inspect the exact provider, host, fields, tokens, cost estimate, and retention warning before transmission.
- Provider failures do not trigger fallback and expose only redacted diagnostics.
- AI history is a metadata ledger that can be deleted independently; audit history still records that calls occurred.
- Default samples provide type and privacy signals without transmitting raw source values.

## Verification

Provider unit tests cover minimized payloads, strict structured output, unsupported transforms, unknown fields, mocked generation, connection pings, and custom-endpoint rejection. API integration tests cover write-only secrets, stale fingerprints, exclusion of secret/never-share fields, model-score capping, metadata history, and the absence of automatic contract mutation. Browser verification covers provider settings, the exact Privacy Preview, removable context, stale-approval disabling, Privacy Console, and light/dark layouts.
