# Architecture overview

Morphism is a TypeScript monorepo with independent local processes and a framework-independent deterministic core.

```mermaid
flowchart LR
  Browser --> Web[Next.js web]
  Web --> API[Fastify API]
  API --> DB[(SQLite metadata and queue)]
  API --> Files[(local encrypted or temporary files)]
  DB --> Worker[local worker]
  Worker --> Core[deterministic packages]
  CLI --> Core
  Core --> Bundle[self-contained adapter bundle]
  API -->|approved minimized context only| Provider[optional BYOK provider]
```

The contract is authoritative. UI, API, CLI, worker execution, and exported adapters consume the same executor semantics. Durable jobs keep metadata in SQLite, temporary input and generated artifacts in `.morphism`, and immutable contract references in every execution. Export bundles embed the contract and runtime, require no Morphism service or model provider, and include fixtures, reports, provenance, declarations, and CI.
