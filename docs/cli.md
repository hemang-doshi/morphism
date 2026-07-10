# CLI reference

All commands share the same contract, parser, executor, and compiler packages as the API, worker, and exported adapter. AI is never invoked by these commands.

```bash
pnpm morphism doctor --json
pnpm morphism profile path/to/source.csv --json
pnpm morphism validate-contract examples/supplier-catalogue/contract.yaml
pnpm morphism validate input.csv --contract contract.yaml --json
pnpm morphism run input.xlsx --sheet Products --contract contract.yaml --format ndjson --out output.ndjson --report report.json --lineage lineage.ndjson
pnpm morphism compile published-contract.yaml --target typescript --out generated-adapter
pnpm morphism diff previous.csv current.csv --contract contract.yaml --json
pnpm morphism test examples/supplier-catalogue/contract.yaml
pnpm morphism project-export prj_ID --out project.morphism.json
pnpm morphism project-import project.morphism.json
```

`run` and `validate` accept CSV, TSV, XLSX, JSON, and NDJSON. Output can be JSON, NDJSON, or formula-neutralized CSV. Published contracts produce production output; drafts are explicitly non-production. `compile` accepts published contracts only and emits a self-contained Node 24+ TypeScript adapter bundle.

Exit codes: `0` success, `2` invalid usage, `3` validation/drift failure, `4` execution or input failure. `--json` produces one machine-readable result suitable for CI.
