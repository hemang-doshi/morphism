import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { parseContractYaml, type Row } from '@morphism/contract';

import { reconcile } from './index.js';

const contract = parseContractYaml(readFileSync(new URL('../../../examples/supplier-catalogue/contract.yaml', import.meta.url), 'utf8'));

describe('reconciliation runtime', () => {
  it('uses exact decimal sums and count conservation', () => {
    const rows: Row[] = [{ pricing: { listPriceMinor: 124900 } }, { pricing: { listPriceMinor: 124900 } }];
    const results = reconcile(contract, { input: 2, accepted: 2, rejected: 0 }, rows);
    expect(results).toHaveLength(2);
    expect(results.every((result) => result.passed)).toBe(true);
    expect(results.find((result) => result.id === 'rec_price_sum')?.actual).toBe('249800');
  });

  it('fails a broken input classification invariant', () => {
    const [result] = reconcile({ ...contract, reconciliation: [contract.reconciliation[0]!] }, { input: 4, accepted: 2, rejected: 1 }, []);
    expect(result).toMatchObject({ passed: false, difference: '-1' });
  });
});
