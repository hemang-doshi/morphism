import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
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

  it('rejects generated fixture paths that collide after package normalization', async () => {
    const contract = parseContractYaml(
      readFileSync(
        new URL('../../../examples/supplier-catalogue/contract.yaml', import.meta.url),
        'utf8',
      ),
    );
    contract.metadata.status = 'published';
    contract.metadata.version = '1.0.0';
    contract.mappings = contract.mappings.map((item) => ({ ...item, status: 'approved' }));
    contract.quality = {
      failure_policy: 'quarantine',
      fixtures: [
        { id: 'Sample', name: 'Uppercase', input: [], origin: 'golden', accepted: false },
        { id: 'sample', name: 'Lowercase', input: [], origin: 'golden', accepted: false },
      ],
      reconciliation_exceptions: [],
    };

    await expect(compileAdapterBundle(contract)).rejects.toThrow(/duplicate package path/i);
  });

  it.each([
    {
      name: 'exact duplicates',
      paths: ['README.md', 'README.md'],
      message: /duplicate package path/i,
    },
    {
      name: 'case-folded duplicates',
      paths: ['README.md', 'readme.md'],
      message: /case-folded package path/i,
    },
    {
      name: 'Unicode-normalized duplicates',
      paths: ['fixtures/caf\u00e9.json', 'fixtures/cafe\u0301.json'],
      message: /Unicode-normalized package path/i,
    },
  ])('rejects $name before writing any package file', ({ paths, message }) => {
    const directory = mkdtempSync(join(tmpdir(), 'morphism-path-collision-'));
    try {
      expect(() =>
        writeAdapterBundle(
          directory,
          paths.map((path) => ({ path, contents: Buffer.from(path) })),
        ),
      ).toThrow(message);
      expect(readdirSync(directory)).toEqual([]);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});
