import { performance } from 'node:perf_hooks';

import { generateCanonicalWorkbook } from '../examples/supplier-catalogue/generate.js';
import { parseSource } from '../packages/parsers/src/index.js';
import { profileDataset } from '../packages/profiler/src/index.js';

async function main() {
  const bytes = await generateCanonicalWorkbook(); const started = performance.now();
  const parsed = await parseSource(bytes, { fileName: 'supplier_catalogue_v1.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', selectedSheet: 'Products' });
  const profile = profileDataset(parsed); const elapsedMs = performance.now() - started;
  const result = { rows: profile.rowCount, fields: profile.fieldCount, bytes: bytes.length, elapsedMs: Math.round(elapsedMs), heapUsedMb: Math.round(process.memoryUsage().heapUsed / 1024 / 1024), hiddenSheets: parsed.sheets?.filter((sheet) => sheet.state !== 'visible').length, piiFields: profile.fields.filter((field) => field.sensitiveKinds.length).length, outlierRows: profile.outlierRows.length, failingRows: profile.failingRows.length };
  console.log(JSON.stringify(result));
  if (profile.rowCount !== 20_000 || profile.fieldCount !== 38 || elapsedMs > 10_000) process.exitCode = 2;
}

void main();
