import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { parseContractYaml, type Row } from '@morphism/contract';

import { partitionRows, validateRows } from './index.js';

const contract = parseContractYaml(
  readFileSync(
    new URL('../../../examples/supplier-catalogue/contract.yaml', import.meta.url),
    'utf8',
  ),
);

describe('validation runtime', () => {
  it('reports required, minimum, enum, and uniqueness failures with masking', () => {
    const rows: Row[] = [
      {
        product: { sku: 'A' },
        pricing: { listPriceMinor: 100 },
        inventory: { availability: 'AVAILABLE' },
      },
      {
        product: { sku: 'A' },
        pricing: { listPriceMinor: -1 },
        inventory: { availability: 'UNKNOWN' },
      },
      {
        product: { sku: '' },
        pricing: { listPriceMinor: 1 },
        inventory: { availability: 'AVAILABLE' },
      },
    ];
    const result = validateRows(contract, rows, { sensitiveFields: new Set(['product.sku']) });
    expect(result.valid).toBe(false);
    expect(result.issues.map((issue) => issue.ruleId)).toEqual(
      expect.arrayContaining([
        'val_sku_unique',
        'val_price_positive',
        'val_stock_enum',
        'val_sku_required',
      ]),
    );
    expect(result.issues.find((issue) => issue.ruleId === 'val_sku_unique')?.rawValue).toBe(
      '[MASKED]',
    );
    expect(partitionRows(rows, result.invalidRows)).toMatchObject({
      accepted: [rows[0]],
      rejected: [{ row: 2 }, { row: 3 }],
    });
  });

  it('reveals a sensitive value only with raw-data permission', () => {
    const rows: Row[] = [{ product: { sku: 'A' } }, { product: { sku: 'A' } }];
    const issue = validateRows(contract, rows, {
      rawDataPermission: true,
      sensitiveFields: new Set(['product.sku']),
    }).issues.find((candidate) => candidate.ruleId === 'val_sku_unique');
    expect(issue?.rawValue).toBe('A');
  });

  it('rejects impossible calendar dates and unsafe validation patterns', () => {
    const guarded = {
      ...contract,
      validations: [
        {
          id: 'date',
          target: 'date',
          rule: { op: 'type' as const, type: 'date' as const },
          severity: 'error' as const,
        },
        {
          id: 'pattern',
          target: 'text',
          rule: { op: 'pattern' as const, pattern: '(a+)+$' },
          severity: 'error' as const,
        },
      ],
    };
    const result = validateRows(guarded, [{ date: '2026-02-31', text: 'aaaaaaaa' }]);
    expect(result.issues.map((issue) => issue.ruleId)).toEqual(['date', 'pattern']);
  });
});
