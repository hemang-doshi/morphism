import { performance } from 'node:perf_hooks';

import { parseSource } from '../packages/parsers/src/index.js';
import { profileDataset } from '../packages/profiler/src/index.js';

async function main() {
  const rowCount = Number(process.env.MORPHISM_BENCHMARK_ROWS ?? 100_000);
  const fieldCount = Number(process.env.MORPHISM_BENCHMARK_FIELDS ?? 50);
  const headers = Array.from({ length: fieldCount }, (_, index) => index === 0 ? 'record_id' : `metric_${index}`);
  const lines = new Array<string>(rowCount + 1); lines[0] = headers.join(',');
  for (let row = 0; row < rowCount; row += 1) {
    lines[row + 1] = headers.map((_, column) => column === 0 ? `ROW-${row}` : String((row * (column + 1)) % 10_000)).join(',');
  }
  const source = Buffer.from(lines.join('\n')); const started = performance.now();
  const parsed = await parseSource(source, { fileName: 'benchmark.csv', mimeType: 'text/csv' });
  const profile = profileDataset(parsed); const elapsedMs = performance.now() - started;
  const result = { rows: profile.rowCount, fields: profile.fieldCount, bytes: source.length, elapsedMs: Math.round(elapsedMs), heapUsedMb: Math.round(process.memoryUsage().heapUsed / 1024 / 1024) };
  console.log(JSON.stringify(result));
  if (profile.rowCount !== rowCount || profile.fieldCount !== fieldCount) process.exitCode = 1;
  if (process.env.MORPHISM_ENFORCE_BENCHMARK === '1' && elapsedMs > 10_000) process.exitCode = 2;
}

void main();
