import {
  generateCanonicalDriftWorkbook,
  generateCanonicalWorkbook,
} from '../examples/supplier-catalogue/generate.js';
import { detectDrift } from '../packages/governance/src/index.js';
import { parseSource } from '../packages/parsers/src/index.js';
import { profileDataset } from '../packages/profiler/src/index.js';

async function profile(version: 1 | 2) {
  const bytes =
    version === 1
      ? await generateCanonicalWorkbook(5_000)
      : await generateCanonicalDriftWorkbook(5_000);
  return profileDataset(
    await parseSource(bytes, {
      fileName: `supplier_catalogue_v${version}.xlsx`,
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      selectedSheet: 'Products',
    }),
  );
}

async function main() {
  const before = await profile(1);
  const after = await profile(2);
  const report = detectDrift(before, after, [
    'item_code',
    'stock_status',
    'tax_rate',
    'weight',
    'barcode',
  ]);
  const kinds = new Set<string>(report.findings.map((item) => item.kind));
  const expected = [
    'likely_rename',
    'enum_added',
    'removed',
    'added',
    'type_changed',
    'null_rate_shift',
  ];
  console.log(
    JSON.stringify({
      before: before.fingerprint,
      after: after.fingerprint,
      blocking: report.blocking,
      findings: report.findings,
    }),
  );
  if (!report.blocking || expected.some((kind) => !kinds.has(kind))) process.exitCode = 2;
}

void main();
