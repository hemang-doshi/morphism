# Safe browser fixture contract

Implementation state: **executable, test-only provider and presentation fixtures**

Browser tests run against an isolated `MORPHISM_HOME`, one worker until worker-level isolation exists, and fresh owned API, worker, and web processes. The deterministic provider transport and seeded presentation layer now satisfy the activation rules below; they do not register a production connector or grant production capability.

## Activation boundary

- Available only when the API is running under explicit test configuration.
- Requires an explicit test-fixture flag in addition to `NODE_ENV=test`.
- Production startup must not register the transport; the module's dual gate cannot activate outside test mode.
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

## Enforced behavior

1. Provider success, retryable failure, terminal failure, cancellation, and session-restart recovery are deterministic and test-addressable.
2. External-call previews remain server-generated and confirmation tokens expire/are single-use.
3. The staging fixture records no side effect; the production-cancel journey proves no request is sent.
4. Logs, API responses, screenshots, traces, videos, and support artifacts pass secret/path/raw-value scanning.
5. The fixture cannot be activated by a browser-supplied header or query parameter alone.
6. A production build/test proves the transport registry is absent.

The typed mirror lives at `apps/web/e2e/helpers/safe-fixture-contract.ts`; the dual-gated transport lives at `apps/api/src/test-provider-transport.ts`; and the production-harness seed/presentation behavior lives under `apps/web/e2e/`. API tests prove the transport returns `undefined` unless both gates are present and remains disabled when the feature flag is supplied outside `NODE_ENV=test`.

Successful fixture results are evidence only for requests actually handled inside the in-process test transport or the explicit test-only staging capability. They are not evidence of an external provider, production live call, business connector, GitHub pull request, monitoring state, or deployed environment.
