# Supplier catalogue walkthrough

The canonical sample maps a 38-column, 20,000-row supplier XLSX into a 31-leaf marketplace product schema. Generate it with `pnpm benchmark:canonical`; startup seeds the matching local project.

The walkthrough demonstrates identifier mapping, localized INR currency to minor units, date/timezone handling, enum normalization, embedded-unit conversion, validation, exact row and aggregate reconciliation, golden fixtures, checksum approval, semantic publication, drift, production execution, and standalone export.

For a fast deterministic smoke without the large workbook:

```bash
pnpm morphism run examples/supplier-catalogue/fixtures/core.input.json \
  --contract examples/supplier-catalogue/contract.yaml \
  --out .morphism/exports/core.output.json --report .morphism/exports/core.report.json --json
```

Expected: 2 accepted, 0 rejected, 0 validation issues, and output equal to `core.expected.json`.
