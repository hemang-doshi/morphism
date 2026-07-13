# Safe browser fixture contract

Implementation state: **contract only — no provider transport or connector fixture exists yet**

Browser tests must run against an isolated `MORPHISM_HOME`, one worker until worker-level isolation exists, and a fresh owned web server. Data-dependent journeys remain skipped until a transport and seed satisfy all rules below.

## Activation boundary

- Available only when the API is running under explicit test configuration.
- Requires an explicit test-fixture flag in addition to `NODE_ENV=test`.
- Production modules must not import or register the transport.
- Startup logs must identify the transport as test-only without printing payloads or secrets.

## Permitted fixture data

- synthetic contract names, types, and field shapes;
- deterministic checksums generated inside the isolated runtime;
- redacted provider/model/template metadata;
- staging and production confirmation previews that never leave the in-process transport;
- package-relative artifact paths.

## Forbidden fixture data or claims

- real API keys, customer data, raw values, or production endpoints;
- raw prompts, provider responses, hidden reasoning, samples, or absolute filesystem paths;
- successful provider verification unless the in-process transport actually handled the request;
- successful local/live tests unless the real deterministic test service persisted the run;
- any live-call, mutation, GitHub pull request, monitoring, or environment success unsupported by a registered test capability.

## Required behavior before activation

1. Provider success, retryable failure, terminal failure, cancellation, and session-restart recovery are deterministic and test-addressable.
2. External-call previews remain server-generated and confirmation tokens expire/are single-use.
3. The staging fixture records no side effect; the production-cancel journey proves no request is sent.
4. Logs, API responses, screenshots, traces, videos, and support artifacts pass secret/path/raw-value scanning.
5. The fixture cannot be activated by a browser-supplied header or query parameter alone.
6. A production build/test proves the transport registry is absent.

The typed mirror lives at `apps/web/e2e/helpers/safe-fixture-contract.ts`. That object is a boundary declaration, not an implementation and not evidence of a successful provider, connector, test, or delivery.
