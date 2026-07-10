# CLI reference

Milestone 1 commands share the same contract and deterministic packages as the API and future compiler.

```bash
pnpm morphism doctor --json
pnpm morphism profile path/to/source.csv --json
pnpm morphism validate-contract examples/supplier-catalogue/contract.yaml
pnpm morphism run examples/supplier-catalogue/fixtures/core.input.json --contract examples/supplier-catalogue/contract.yaml --out .morphism/exports/core.output.json
pnpm morphism test examples/supplier-catalogue/contract.yaml
```

Exit codes: `0` success, `2` invalid usage, `3` validation failure, `4` execution or input failure. `--json` produces one machine-readable result. AI is never invoked by these commands.

`profile`, full source formats, `diff`, and `compile` are added by their owning PRD milestones rather than exposed as inert commands.
