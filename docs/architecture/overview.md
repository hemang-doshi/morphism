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
  API -->|approved minimized context only| Provider[optional BYOK provider]
```

The contract is authoritative. UI, API, CLI, internal execution, and exported adapters consume the same contract types and deterministic semantics.
