# Morphism

Morphism is a local-first compiler and review system for partner data integrations. It turns CSV, TSV, XLSX, JSON, and NDJSON inputs into validated, versioned transformation contracts and portable TypeScript adapters.

Raw source files remain local by default. AI is optional and outbound context is always previewed before it is sent.

## Quick start

Requirements: Node.js 24+ and pnpm 11+.

```bash
pnpm install --frozen-lockfile
pnpm dev
```

Open `http://127.0.0.1:3000`. The API health endpoint is `http://127.0.0.1:4100/health`.

Morphism starts the web interface, local API, SQLite-backed worker, migrations, and the canonical supplier-catalogue sample project. No Docker or account is required.

## Optional BYOK AI

Open **Settings** to configure OpenAI, Anthropic, Gemini, Mistral, or an explicitly trusted OpenAI-compatible endpoint. Keys are session-only unless a 32-byte hex or base64 `MORPHISM_MASTER_KEY` enables AES-256-GCM persistence. Provider keys may instead be supplied to the API process through:

- `MORPHISM_OPENAI_API_KEY`
- `MORPHISM_ANTHROPIC_API_KEY`
- `MORPHISM_GEMINI_API_KEY`
- `MORPHISM_MISTRAL_API_KEY`
- `MORPHISM_COMPATIBLE_API_KEY`

Environment keys still require a provider/model configuration in Settings. Every mapping request shows an exact Privacy Preview; samples are tokenized and secret, restricted, or never-shareable fields are excluded by default. No paid provider call is made by setup, startup, or automated tests.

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
- `apps/cli` — complete local and CI command-line interface
- `packages/*` — framework-independent domain packages
- `docs/` — architecture, decisions, privacy, security, and reference material

Implementation progress and verification evidence are tracked in [`docs/implementation-status.md`](docs/implementation-status.md). PRD coverage is tracked in [`docs/requirement-traceability.md`](docs/requirement-traceability.md).

Start with the [five-minute quick start](docs/quick-start.md). Reference documentation covers the [CLI](docs/cli.md), [API](docs/api.md), [generated adapters](docs/generated-adapters.md), [sample integration](docs/sample-integration.md), [security](SECURITY.md), [retention](docs/data-retention.md), and [hosted boundary](docs/hosted-boundary.md). Contributors should read [CONTRIBUTING.md](CONTRIBUTING.md).

## Licence

Apache License 2.0. See [`LICENSE`](LICENSE).
