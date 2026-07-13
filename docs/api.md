# Local API reference

The versioned Fastify API is at `http://127.0.0.1:4100/api/v1`. Its generated OpenAPI document is available at `/api/v1/openapi.json`; health is `/health`. Requests receive a trace ID and structured errors. Team-mode authorization and raw-data permissions are enforced server-side.

Primary groups cover projects/adapters, sources/targets, mappings/quality, providers/privacy, clarifications/drift/approvals/publication, executions/artifacts, portable exports, audit, and the redacted support bundle (`GET /api/v1/support-bundle`). Production execution is multipart `POST /api/v1/contracts/:contractId/execute`; `Idempotency-Key` safely reuses a prior job.

Do not expose the local API directly to an untrusted network. The OpenAPI document is authoritative for request schemas.
