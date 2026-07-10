# Morphism

Morphism is a local-first compiler and review system for partner data integrations. It turns CSV, TSV, XLSX, JSON, and NDJSON inputs into validated, versioned transformation contracts and portable TypeScript adapters.

Raw source files remain local by default. AI is optional and outbound context is always previewed before it is sent.

## Quick start

Requirements: Node.js 24+ and pnpm 11+.

```bash
pnpm install
pnpm dev
```

Open `http://127.0.0.1:3000`. The API health endpoint is `http://127.0.0.1:4100/health`.

Morphism starts the web interface, local API, SQLite-backed worker, migrations, and (once implemented in Milestone 3) the canonical supplier-catalogue sample project. No Docker or account is required.

## Source to target

```text
item_code       → rename                         → product.sku
"₹1,249.00"     → parse currency, rupees→paise  → pricing.listPriceMinor = 124900
```

The contract—not the generated code—is authoritative. The same deterministic runtime powers the application, CLI, and exported adapter.

## Repository

- `apps/web` — Next.js App Router interface
- `apps/api` — Fastify local API
- `apps/worker` — persistent local worker
- `apps/cli` — command-line interface (Milestone 1)
- `packages/*` — framework-independent domain packages
- `docs/` — architecture, decisions, privacy, security, and reference material

Implementation progress and verification evidence are tracked in [`docs/implementation-status.md`](docs/implementation-status.md). PRD coverage is tracked in [`docs/requirement-traceability.md`](docs/requirement-traceability.md).

## Licence

Apache License 2.0. See [`LICENSE`](LICENSE).
