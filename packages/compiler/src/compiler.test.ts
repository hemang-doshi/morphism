import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseContractYaml } from '@morphism/contract';
import type { JsonValue, Row } from '@morphism/contract';
import { executeRows } from '@morphism/executor';
import { compileAdapterBundle, writeAdapterBundle } from './index.js';

describe('adapter compiler', () => {
  it('runs independently with semantic parity and the complete bundle structure', async () => {
    const contract = parseContractYaml(
      readFileSync(
        new URL('../../../examples/supplier-catalogue/contract.yaml', import.meta.url),
        'utf8',
      ),
    );
    contract.metadata.status = 'published';
    contract.metadata.version = '1.0.0';
    contract.mappings = contract.mappings.map((item) => ({ ...item, status: 'approved' }));
    const fixtureInput = JSON.parse(
      readFileSync(
        new URL('../../../examples/supplier-catalogue/fixtures/core.input.json', import.meta.url),
        'utf8',
      ),
    ) as Row[];
    contract.quality = {
      failure_policy: 'quarantine',
      fixtures: [
        {
          id: 'sample',
          name: 'Sample',
          input: fixtureInput,
          origin: 'golden',
          accepted: true,
        },
      ],
      reconciliation_exceptions: [],
    };
    const expected = JSON.parse(
      JSON.stringify(executeRows(contract, contract.quality.fixtures[0]!.input).accepted),
    ) as Array<Record<string, JsonValue>>;
    contract.quality.fixtures[0]!.expected = expected;
    const files = await compileAdapterBundle(contract);
    expect(files.map((file) => file.path)).toEqual(
      expect.arrayContaining([
        'README.md',
        'contract.yaml',
        'contract.json',
        'contract.schema.json',
        'package.json',
        'src/adapter.ts',
        'src/runner.ts',
        'src/types.ts',
        'fixtures/sample.input.json',
        'fixtures/sample.expected.json',
        'tests/adapter.test.ts',
        'reports/latest-validation.json',
        'reports/latest-validation.html',
        'provenance/checksums.json',
        'provenance/ai-provenance.json',
        '.github/workflows/test-adapter.yml',
        'dist/adapter.mjs',
      ]),
    );
    const dir = mkdtempSync(join(tmpdir(), 'morphism-compiled-'));
    try {
      writeAdapterBundle(dir, files);
      const input = join(dir, 'input.json');
      const output = join(dir, 'output.json');
      writeFileSync(input, JSON.stringify(contract.quality.fixtures[0]!.input));
      execFileSync(
        process.execPath,
        [join(dir, 'dist/adapter.mjs'), input, '--out', output, '--format', 'json'],
        { cwd: dir, stdio: 'pipe' },
      );
      expect(JSON.parse(readFileSync(output, 'utf8'))).toEqual(expected);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 30_000);
});
