# Local API reference

Morphism exposes a versioned Fastify API at `http://127.0.0.1:4100/api/v1`. Health is available at `GET /health`, and the generated OpenAPI document is available at `GET /api/v1/openapi.json`.

The API is a loopback control plane, not a hosted multi-tenant service. Do not expose it directly to an untrusted network. Browser mutations are accepted only from `MORPHISM_UI_ORIGINS` when an `Origin` header is present. Team mode also requires the `HttpOnly`, `SameSite=Strict` local session cookie. Every error response includes a trace ID:

```json
{
  "error": {
    "code": "REQUEST_INVALID",
    "message": "Human-readable recovery guidance.",
    "details": { "traceId": "trc_…" }
  }
}
```

## Public identity and compatibility

`Integration` is the browser-facing product object. It is an additive façade over the existing compiler and persistence model:

- `integrationId === adapter.id`;
- `Project` remains available internally and through legacy APIs, while the new UI presents it as an optional Collection filter;
- existing adapter, source, target, contract-version, execution, audit, provider, portability, and support-bundle routes remain available;
- approved versions remain immutable contract-version rows;
- Integration version actions delegate to existing governance endpoints with an HTTP `307` redirect;
- no database table was renamed or destructively migrated.

Runtime-validated public Integration schemas are exported from `@morphism/domain`: `IntegrationSummary`, `IntegrationDetail`, `IntegrationReadiness`, `IntegrationEndpointSummary`, `OnboardingStatus`, `IntegrationCreationDraft`, `IntegrationDecision`, `DecisionResolution`, `IntegrationRule`, `VerificationRun`, `IntegrationActivityItem`, `IntegrationCapabilities`, `ExternalCallPreview`, `ExportManifest`, and `PackageResponse`.

## Onboarding and Integration façade

| Method and path | Purpose | Important behavior |
|---|---|---|
| `GET /onboarding/status` | Resolve the next onboarding route | A provider counts as configured only when a usable current secret and a successful connection test match the current provider configuration revision. |
| `GET /integrations?collection=:projectId` | List Integration summaries | Returns adapters across active Collections. The optional filter uses the retained project ID. Status and next action are derived server-side. |
| `POST /integrations` | Create an Integration and recoverable creation draft | Requires a verified BYOK provider. Creates an adapter in the hidden default Collection unless a project is supplied internally. |
| `GET /integrations/:integrationId` | Read Integration detail | Returns summary, readiness, endpoint summaries, and capability registry. |
| `PATCH /integrations/:integrationId` | Rename, update purpose, archive, or restore | `setupCompleted` cannot be supplied; readiness is derived from acquired contracts and persisted work. |
| `DELETE /integrations/:integrationId` | Permanently remove a draft-only Integration | Body must contain `{ "confirmation": "DELETE" }`. Published/superseded versions, executions, active AI work, or unsafe file cleanup produce `409`; archive remains available. |
| `GET /integrations/:integrationId/creation-draft` | Resume setup | Returns goal, endpoint descriptors, selected source/target IDs, optional context rules, and current step. |
| `PATCH /integrations/:integrationId/creation-draft` | Save setup progress | Source and target IDs are checked against the same Integration. Steps are `intent`, `confirm`, `source`, `destination`, `context`, or `build`. |
| `DELETE /integrations/:integrationId/creation-draft` | Remove recoverable setup metadata | Does not delete the Integration itself. |

Hard deletion first moves runtime-owned retained/temp files to durable tombstone names inside Morphism-owned directories, commits the database deletion, and removes the tombstones. Startup reconciliation restores tombstones still referenced by rolled-back data and deletes unreferenced tombstones left after a committed deletion.

## Explicit provider calls

Intent and rule interpretation use a two-request confirmation protocol. Preview responses use `ExternalCallPreview` and include environment, method, endpoint, fixed or masked payload, credential label and storage mode, side effect, short-lived token, and expiry.

| Method and path | Purpose |
|---|---|
| `POST /integrations/:integrationId/interpret-intent/preview` | Save the bounded goal, reject detected secrets, and issue a confirmation bound to actor, Integration, provider configuration/revision, operation, and request fingerprint. |
| `POST /integrations/:integrationId/interpret-intent` | Consume the one-use token, call the verified provider, persist conclusions and clarifications, and record fingerprint-only provenance. |
| `POST /integrations/:integrationId/rules/preview` | Preview an external call for new or edited natural-language rule text. |
| `POST /integrations/:integrationId/rules` | Interpret and create a rule after confirmation. |
| `PATCH /integrations/:integrationId/rules/:ruleId` | Interpret an edit with `expectedRevision`, confirm an ambiguous closed interpretation, or archive a rule. Revision races return `409 RULE_REVISION_CONFLICT`. |
| `DELETE /integrations/:integrationId/rules/:ruleId` | Permanently delete only an unconfirmed draft/pending rule; otherwise archive it. |

Confirmation tokens expire after two minutes, are single-use, and become invalid if their actor, Integration, provider, provider revision, operation, or request fingerprint changes. Provider keys never appear in previews or public provider responses. Intent/rule call records retain provider/model/template/context/response fingerprints and usage metadata, not prompts, raw responses, credentials, or hidden reasoning.

## Contract acquisition and build

The Integration UI reuses the existing capability-bearing routes instead of duplicating compiler state:

| Method and path | Purpose |
|---|---|
| `POST /adapters/:integrationId/sources` | Multipart CSV, TSV, XLSX, JSON, or NDJSON upload. Pasted representative source JSON is wrapped as a local JSON file and follows this same profiling pipeline. |
| `GET /sources/:sourceId` | Read profiling status through the centralized browser presenter. |
| `PATCH /sources/:sourceId/fields/:fieldName` | Persist reviewed type, description, sensitivity, and never-shareable overrides. |
| `POST /target-schema/normalize` | Normalize `json_schema`, `sample`, or `visual` destination input. |
| `POST /adapters/:integrationId/target-schema` | Save and attach the normalized destination schema to the active draft. |
| `POST /adapters/:integrationId/suggestions/ai/preview` | Build the exact minimized Privacy Preview and fingerprint used by the Integration build. |
| `POST /integrations/:integrationId/build` | Queue a persistent AI analysis task after the caller approves the exact current Privacy Preview fingerprint. |
| `GET /ai/tasks/:taskId` | Read persistent task state and result. |
| `POST /ai/tasks/:taskId/cancel` | Request cancellation. |

Build application is checksum-guarded. Existing approved or locked mappings are not overwritten. Provider-derived proposals remain `suggested` or `needs_clarification`, and consequential provider clarifications become persisted decision items. A successful build also persists a checksum-bound local verification run.

## Exception-first workspace

| Method and path | Purpose | Concurrency and side effects |
|---|---|---|
| `GET /integrations/:integrationId/readiness` | Return derived status and next action | Precedence is archived → drafting → needs review → tests failing → update available → ready for live verification → ready. |
| `GET /integrations/:integrationId/decisions` | Return open mapping, required-target, and clarification decisions plus draft checksum | Restricted clarification content is redacted for actors without raw-data access. |
| `PATCH /integrations/:integrationId/decisions/:decisionId` | Resolve, correct, answer, or defer a decision | Requires `expectedDraftChecksum`. A stale mutation returns `409 DRAFT_CHECKSUM_CONFLICT` with sanitized current state and the attempted resolution. Applied changes write through to mappings/clarifications and trigger local verification when contracts are ready. |
| `GET /integrations/:integrationId/rules` | List non-archived Integration rules | Rules are revisioned and materialize only into the closed transform/validation schemas. |
| `GET /integrations/:integrationId/verification?current=true` | Read persisted verification without running it | `current=true` restricts results to the active contract ID and checksum. |
| `POST /integrations/:integrationId/verification` | Run and persist safe deterministic tests | This is a local test bench run, never a live business API verification. |
| `GET /integrations/:integrationId/activity` | Return Integration-scoped audit, execution, verification, and AI metadata | Browser summaries exclude raw rows, provider responses, secrets, hidden reasoning, and filesystem paths. |
| `GET /integrations/:integrationId/capabilities` | Return honest capability registry | Current production values are `githubPullRequest: false`, `liveVerification: false`, and `packageDownload: true`. |

The optional Canvas has no mutation API. It derives its graph and complete semantic table from the same Integration detail and decision responses.

## Versions and delivery

| Method and path | Delegates to / behavior |
|---|---|
| `POST /integrations/:integrationId/versions/request-approval` | `307` to `/contracts/:activeDraftId/request-approval`. |
| `POST /integrations/:integrationId/versions/approve` | `307` to `/contracts/:activeDraftId/approve`. |
| `POST /integrations/:integrationId/versions/publish` | `307` to `/contracts/:activeDraftId/publish`. Publication rechecks approval policy, checksum, semantic version, blocking tests, mappings, and clarifications. |
| `GET /integrations/:integrationId/export/manifest` | Compile the latest published TypeScript package and return normalized relative paths plus per-file checksums. |
| `POST /integrations/:integrationId/export/download` | Stream `application/zip`, return `X-Content-Checksum`, audit the download, and remove the runtime-owned temporary ZIP. |

Package export requires a published version. The default browser package is sanitized. `?includeValues=true` is accepted only for an actor with raw-data permission. Generated paths reject absolute paths, drive prefixes, backslashes, repeated separators, `.` segments, and `..` segments. No absolute local output path is returned.

GitHub pull-request creation and live business-API verification are not production API capabilities in this release. Test-only browser fixtures may exercise the confirmation component, but production capability responses remain false and no production live routes are registered.

## Retained legacy capability groups

The following API families remain supported and authoritative:

- `/projects`, `/projects/:projectId`, project import/export, and `/projects/:projectId/adapters`;
- `/adapters/:adapterId`, source acquisition/profiling, target schemas, mappings, matcher suggestions, quality, reconciliation exceptions, and versions;
- `/contracts/:contractId` approval, publication, clarification packets/import, drift, execution, and loopback/CLI export;
- `/executions` lifecycle, cancellation, failed-row rerun, artifact download, expiry, and deletion;
- `/ai/providers`, provider test preview/confirmation, metadata-only AI call history, and history deletion;
- `/workspace`, local roles/raw-data access/approval policy, `/audit`, and the sanitized `/support-bundle`.

Production execution remains multipart `POST /contracts/:contractId/execute`. `Idempotency-Key` safely reuses a prior job. Existing CLI and loopback export behavior is unchanged by the browser ZIP façade.

## Privacy presenters and permissions

Browser responses pass through centralized presenters for sources/profiles, targets, contracts, clarifications, tests, and executions.

- Filesystem paths are removed from browser execution and source objects for every actor.
- Sensitive and never-shareable profile `commonValues` are tokenized during profiling.
- Without raw-data access, profiles omit common values, samples, preview rows, and numeric distribution values; contracts omit value-bearing fixtures and sensitive drift details; JSON Schema examples/defaults are removed; restricted clarifications use neutral copy and empty context.
- Project export is sanitized by default. Value-bearing project export and Integration package export require raw-data permission.
- Drift computation remains raw-data-permission-gated through the legacy route; embedded drift presentation is sanitized.
- Provider credentials are write-only. Replacing a secret changes the provider revision and invalidates prior verification.

Role enforcement is server-side. Integration GETs are available to authenticated workspace roles. Mutations default to owner/admin/mapper, approvals to owner/admin/reviewer, publication to owner/admin, export to owner/admin/operator, and permanent Integration deletion to owner/admin.

## Related references

- [Architecture overview](architecture/overview.md)
- [Threat model](threat-model/README.md)
- [Implementation status](implementation-status.md)
- [UI revamp evidence](MORPHISM_UI_REVAMP_EVIDENCE.md)
