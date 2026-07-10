import { readFileSync } from 'node:fs';
import { Writable } from 'node:stream';
import { describe, expect, it } from 'vitest';

import { parseContractYaml, type Row } from '@morphism/contract';

import { executeCli, runContract } from './index.js';

class BufferWriter extends Writable { value = ''; override _write(chunk: Buffer, _encoding: BufferEncoding, callback: () => void) { this.value += chunk.toString(); callback(); } }
const contractPath = new URL('../../../examples/supplier-catalogue/contract.yaml', import.meta.url);
const contract = parseContractYaml(readFileSync(contractPath, 'utf8'));
const input = JSON.parse(readFileSync(new URL('../../../examples/supplier-catalogue/fixtures/core.input.json', import.meta.url), 'utf8')) as Row[];
const expected = JSON.parse(readFileSync(new URL('../../../examples/supplier-catalogue/fixtures/core.expected.json', import.meta.url), 'utf8')) as Row[];

describe('CLI deterministic core', () => {
  it('runs the hand-authored canonical contract and reconciles exact output', () => {
    const first = runContract(contract, input); const second = runContract(contract, input);
    expect(first.accepted).toEqual(expected);
    expect(second).toEqual(first);
    expect(first.reconciliation.every((result) => result.passed)).toBe(true);
  });

  it('has deterministic JSON output and exit codes', async () => {
    const stdout = new BufferWriter(); const stderr = new BufferWriter();
    expect(await executeCli(['doctor', '--json'], stdout, stderr)).toBe(0);
    expect(JSON.parse(stdout.value)).toMatchObject({ status: 'ok', ai: 'disabled unless explicitly requested' });
    expect(await executeCli(['unknown'], stdout, stderr)).toBe(2);
  });
});
