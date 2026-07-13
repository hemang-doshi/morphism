# Generated adapter guide

Compile a published contract with `morphism compile contract.yaml --target typescript --out adapter`. The directory embeds the immutable contract and bundled runtime plus types, fixtures, reports, provenance, tests, and GitHub Actions.

Run it with:

```bash
node dist/adapter.mjs input.xlsx --out output.json --format json --report report.json --lineage lineage.ndjson
```

Inputs: CSV, TSV, XLSX, JSON, NDJSON. Outputs: JSON, NDJSON, formula-neutralized CSV. Runtime requires Node 24+, but no Morphism server, model provider, key, or network. Exit codes are 0 success, 2 usage, 4 execution failure, and 5 cancellation. Verify with `pnpm install --no-frozen-lockfile && pnpm test && pnpm typecheck`, then commit the generated lockfile.
