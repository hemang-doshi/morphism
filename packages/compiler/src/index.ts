import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { build } from 'esbuild';

import {
  contractJsonSchema,
  contractToJson,
  contractToYaml,
  type Contract,
} from '@morphism/contract';
import { executeRows, renderExecutionReport } from '@morphism/executor';
import { contractChecksum } from '@morphism/governance';

export type BundleFile = { path: string; contents: Buffer };

export async function compileAdapterBundle(contract: Contract): Promise<BundleFile[]> {
  if (contract.metadata.status !== 'published')
    throw new Error('Only a published contract can compile a production adapter.');
  const embedded = JSON.stringify(contract);
  const executorEntry = JSON.stringify(fileURLToPath(import.meta.resolve('@morphism/executor')));
  const source = `import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { executeBuffer as executeBytes, executeRows as executeRecords } from ${executorEntry};
export const contract = ${embedded};
export function executeRows(rows, options={}) { return executeRecords(contract, rows, options); }
export async function executeBuffer(bytes, input, options) { return executeBytes(contract, bytes, input, options); }
const invoked = process.argv[1] && realpathSync(fileURLToPath(import.meta.url)) === realpathSync(resolve(process.argv[1]));
if (invoked) {
  const args=process.argv.slice(2); const input=args[0];
  if(!input){ console.error('Usage: node dist/adapter.mjs <input> [--out output.json] [--format json|ndjson|csv] [--report report.json] [--lineage lineage.ndjson]'); process.exitCode=2; }
  else { const flag=(name)=>{const i=args.indexOf(name);return i>=0?args[i+1]:undefined}; const format=flag('--format')||'json'; const extension=extname(input).toLowerCase(); const mime={'.csv':'text/csv','.tsv':'text/tab-separated-values','.xlsx':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','.json':'application/json','.ndjson':'application/x-ndjson'}[extension]||'application/octet-stream';
    try { const result=await executeBuffer(readFileSync(resolve(input)),{fileName:input,mimeType:mime},{outputFormat:format,includeLineage:Boolean(flag('--lineage'))}); const out=flag('--out'); if(out)writeFileSync(resolve(out),result.output); else process.stdout.write(result.output); const report=flag('--report'); if(report)writeFileSync(resolve(report),result.reportJson); const lineage=flag('--lineage'); if(lineage&&result.lineageSidecar)writeFileSync(resolve(lineage),result.lineageSidecar); console.error(JSON.stringify({status:result.status,accepted:result.report.acceptedRows,rejected:result.report.rejectedRows,contractChecksum:result.report.contractChecksum,outputChecksum:result.report.outputChecksum})); process.exitCode=result.status==='completed'?0:result.status==='cancelled'?5:4; }
    catch(error){console.error(error instanceof Error?error.message:'Execution failed.');process.exitCode=4;}
  }
}`;
  const built = await build({
    stdin: {
      contents: source,
      loader: 'js',
      resolveDir: process.cwd(),
      sourcefile: 'generated-adapter.mjs',
    },
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node24',
    packages: 'bundle',
    write: false,
    sourcemap: false,
    legalComments: 'none',
    banner: {
      js: "import { createRequire as __morphismCreateRequire } from 'node:module'; const require = __morphismCreateRequire(import.meta.url);",
    },
  });
  const runtime = built.outputFiles[0]?.contents;
  if (!runtime) throw new Error('Adapter bundling produced no runtime.');
  const fixtures = contract.quality?.fixtures ?? [];
  const files: BundleFile[] = [
    text('README.md', readme(contract)),
    text('contract.yaml', contractToYaml(contract)),
    text('contract.json', contractToJson(contract)),
    text('contract.schema.json', `${JSON.stringify(contractJsonSchema(), null, 2)}\n`),
    text('package.json', `${JSON.stringify(packageManifest(contract), null, 2)}\n`),
    text(
      'tsconfig.json',
      `${JSON.stringify({ compilerOptions: { target: 'ES2023', module: 'NodeNext', moduleResolution: 'NodeNext', strict: true, noEmit: true, types: ['node', 'vitest/globals'] }, include: ['src', 'tests'] }, null, 2)}\n`,
    ),
    text(
      'src/types.ts',
      `export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };\nexport type Row = Record<string, JsonValue | undefined>;\n`,
    ),
    text(
      'src/adapter.ts',
      `import type { Row } from './types.js';\nimport { contract, executeRows as runtimeExecuteRows } from '../dist/adapter.mjs';\nexport { contract };\nexport function executeRows(rows: Row[]) { return runtimeExecuteRows(rows); }\n`,
    ),
    text('src/runner.ts', `export { executeRows } from './adapter.js';\n`),
    { path: 'dist/adapter.mjs', contents: Buffer.from(runtime) },
    text(
      'dist/adapter.d.mts',
      `import type { Row } from '../src/types.js';\nexport declare const contract: unknown;\nexport declare function executeRows(rows: Row[], options?: Record<string, unknown>): { accepted: Row[]; rejected: unknown[]; report: Record<string, unknown> };\nexport declare function executeBuffer(bytes: Buffer, input: { fileName: string; mimeType: string; selectedSheet?: string }, options: { outputFormat: 'json'|'ndjson'|'csv'; includeLineage?: boolean }): Promise<Record<string, unknown>>;\n`,
    ),
    text('tests/adapter.test.ts', generatedTest(contract)),
    text('.github/workflows/test-adapter.yml', githubWorkflow()),
    text(
      'provenance/checksums.json',
      `${JSON.stringify({ contract: contractChecksum(contract), generatedRuntime: checksum(runtime), source: contract.source.fingerprint, target: contract.target.fingerprint }, null, 2)}\n`,
    ),
    text(
      'provenance/ai-provenance.json',
      `${JSON.stringify(contract.provenance.ai ?? { suggestions_used: false, calls: [] }, null, 2)}\n`,
    ),
  ];
  for (const fixture of fixtures) {
    files.push(
      text(
        `fixtures/${safe(fixture.id)}.input.json`,
        `${JSON.stringify(fixture.input, null, 2)}\n`,
      ),
    );
    if (fixture.expected)
      files.push(
        text(
          `fixtures/${safe(fixture.id)}.expected.json`,
          `${JSON.stringify(fixture.expected, null, 2)}\n`,
        ),
      );
  }
  const acceptedFixture = fixtures.find((item) => item.accepted && item.expected);
  if (acceptedFixture) {
    const result = executeRows(contract, acceptedFixture.input);
    files.push(
      text(
        'reports/latest-validation.json',
        `${JSON.stringify({ report: result.report, validation: result.validation, reconciliation: result.reconciliation }, null, 2)}\n`,
      ),
    );
    files.push(text('reports/latest-validation.html', renderExecutionReport(contract, result)));
  }
  assertUniqueBundlePaths(files);
  return files;
}

export function writeAdapterBundle(directory: string, files: BundleFile[]): void {
  assertUniqueBundlePaths(files);
  for (const file of files) {
    const path = resolve(directory, file.path);
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    writeFileSync(path, file.contents, { mode: 0o600 });
  }
}

function assertUniqueBundlePaths(files: BundleFile[]): void {
  const exact = new Set<string>();
  const unicodeNormalized = new Set<string>();
  const caseFolded = new Set<string>();
  for (const file of files) {
    if (exact.has(file.path)) throw new Error(`Duplicate package path "${file.path}".`);
    exact.add(file.path);

    const normalized = file.path.normalize('NFC');
    if (unicodeNormalized.has(normalized))
      throw new Error(`Unicode-normalized package path collision at "${file.path}".`);
    unicodeNormalized.add(normalized);

    const folded = normalized.normalize('NFKC').toLocaleLowerCase('en-US');
    if (caseFolded.has(folded))
      throw new Error(`Case-folded package path collision at "${file.path}".`);
    caseFolded.add(folded);
  }
}

function packageManifest(contract: Contract) {
  return {
    name: safe(contract.metadata.name),
    version: contract.metadata.version,
    private: true,
    type: 'module',
    engines: { node: '>=24' },
    scripts: { run: 'node dist/adapter.mjs', test: 'vitest run', typecheck: 'tsc --noEmit' },
    devDependencies: { '@types/node': '24.10.1', typescript: '5.9.3', vitest: '4.1.10' },
  };
}
function generatedTest(contract: Contract): string {
  const fixtures =
    contract.quality?.fixtures.filter((item) => item.accepted && item.expected) ?? [];
  return `import { describe, expect, it } from 'vitest';\nimport { executeRows } from '../dist/adapter.mjs';\nconst fixtures=${JSON.stringify(fixtures)};\ndescribe('generated adapter',()=>{ for(const fixture of fixtures) it(fixture.name,()=>{ const first=executeRows(fixture.input); const second=executeRows(fixture.input); expect(first.accepted).toEqual(fixture.expected); expect(second.accepted).toEqual(first.accepted); expect(first.report.deterministicRerun).toBe(true); }); });\n`;
}
function readme(contract: Contract): string {
  return `# ${contract.metadata.name}\n\nGenerated by Morphism from immutable contract **${contract.metadata.version}**. Runtime execution requires Node 24+, no Morphism server, no model provider, and no network access.\n\n## Run\n\n\`\`\`sh\nnode dist/adapter.mjs fixtures/sample.input.json --out output.json --format json --report report.json --lineage lineage.ndjson\n\`\`\`\n\nSupported inputs: CSV, TSV, XLSX, JSON, NDJSON. Supported outputs: CSV, JSON, NDJSON. Exit codes: 0 success, 2 usage, 4 execution failure, 5 cancelled.\n\n## Verify\n\n\`pnpm install --no-frozen-lockfile && pnpm test && pnpm typecheck\`. Commit the resulting lockfile for deterministic installs. Source fingerprint: \`${contract.source.fingerprint}\`. Target fingerprint: \`${contract.target.fingerprint}\`. Contract checksum: \`${contractChecksum(contract)}\`.\n`;
}
function githubWorkflow(): string {
  return `name: adapter\non: [push, pull_request]\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - uses: pnpm/action-setup@v4\n        with: { version: 11.11.0 }\n      - uses: actions/setup-node@v4\n        with: { node-version: 24, cache: pnpm }\n      - run: pnpm install --no-frozen-lockfile\n      - run: pnpm test\n      - run: pnpm typecheck\n`;
}
function text(path: string, contents: string): BundleFile {
  return { path, contents: Buffer.from(contents) };
}
function checksum(value: Uint8Array): string {
  return `sha256:${createHash('sha256').update(value).digest('hex')}`;
}
function safe(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'morphism-adapter'
  );
}
