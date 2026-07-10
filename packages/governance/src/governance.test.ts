import { describe, expect, it } from 'vitest';

import type { Contract } from '@morphism/contract';

import {
  contractChecksum,
  detectDrift,
  diffContracts,
  exportClarificationPacket,
  recommendVersion,
  validateClarificationAnswers,
} from './index.js';

const contract = {
  spec: 'morphism.contract.v1',
  metadata: { name: 'Catalogue', version: '1.0.0', status: 'published' },
  source: {
    format: 'xlsx',
    fingerprint: 'v1',
    fields: { item_code: { type: 'string' }, tax_rate: { type: 'decimal' } },
  },
  target: { fingerprint: 'target', required_fields: ['product.sku'] },
  mappings: [
    {
      id: 'sku',
      target: 'product.sku',
      sources: ['item_code'],
      transform: { op: 'trim', input: { op: 'field', name: 'item_code' } },
      status: 'approved',
      reversible: 'full',
    },
  ],
  validations: [],
  reconciliation: [],
  tests: { fixtures: [], requirements: { deterministic_rerun: true, mapping_completeness: true } },
  approvals: { policy: 'self', records: [] },
  compatibility: {},
  provenance: { generated_by: 'morphism', application_version: '0.1.0' },
} satisfies Contract;

describe('governance', () => {
  it('uses canonical checksums and recommends semantic impact from a typed diff', () => {
    expect(contractChecksum({ b: 2, a: 1 })).toBe(contractChecksum({ a: 1, b: 2 }));
    const next = structuredClone(contract);
    next.mappings[0]!.sources = ['product_code'];
    const changes = diffContracts(contract, next);
    expect(changes).toEqual(
      expect.arrayContaining([expect.objectContaining({ kind: 'mapping', breaking: true })]),
    );
    expect(recommendVersion('1.2.3', changes)).toMatchObject({
      change: 'major',
      version: '2.0.0',
    });
    expect(recommendVersion(null, diffContracts(null, contract))).toMatchObject({
      version: '1.0.0',
    });
  });

  it('reports the complete canonical drift set without accepting likely renames', () => {
    const profile = (version: 1 | 2) => ({
      fingerprint: `v${version}`,
      rowCount: 20_000,
      fields:
        version === 1
          ? [
              field('item_code', 'string', 0, [], true),
              field('stock_status', 'string', 0, ['IN_STOCK', 'LOW', 'OUT'], false, true),
              field('tax_rate', 'decimal'),
              field('weight', 'decimal'),
              field('barcode', 'string', 0),
            ]
          : [
              field('product_code', 'string', 0, [], true),
              field(
                'stock_status',
                'string',
                0,
                ['IN_STOCK', 'LOW', 'OUT', 'BACKORDER'],
                false,
                true,
              ),
              field('weight', 'string'),
              field('barcode', 'string', 0.55),
              field('country_of_origin', 'string'),
            ],
    });
    const result = detectDrift(profile(1), profile(2), [
      'item_code',
      'stock_status',
      'tax_rate',
      'weight',
      'barcode',
    ]);
    expect(result.blocking).toBe(true);
    expect(result.findings.map((item) => item.kind)).toEqual(
      expect.arrayContaining([
        'likely_rename',
        'enum_added',
        'removed',
        'added',
        'type_changed',
        'null_rate_shift',
      ]),
    );
    expect(result.findings.find((item) => item.kind === 'likely_rename')).toMatchObject({
      field: 'item_code',
      candidate: 'product_code',
      blocking: true,
    });
  });

  it('exports offline packets and validates answer evidence without applying changes', () => {
    const items = [
      {
        id: 'price-unit',
        question: 'Is price in rupees?',
        reason: 'The unit is ambiguous.',
        mappingRuleId: 'price',
        responseSchema: { type: 'boolean' as const },
        context: { sample: '<MASKED>' },
        sensitivity: 'internal' as const,
      },
    ];
    const html = exportClarificationPacket('Catalogue questions', items, 'html');
    expect(html).toContain('<!doctype html>');
    expect(html).toContain('Export answers as JSON');
    expect(exportClarificationPacket('Catalogue questions', items, 'markdown')).toContain(
      'Is price in rupees?',
    );
    expect(
      validateClarificationAnswers(items, {
        answers: [
          {
            id: 'price-unit',
            answer: true,
            authorLabel: 'Supplier ops',
            answeredAt: '2026-07-10T00:00:00.000Z',
          },
        ],
      }),
    ).toEqual([expect.objectContaining({ answer: true, authorLabel: 'Supplier ops' })]);
  });
});

function field(
  name: string,
  inferredType: string,
  nullPercentage = 0,
  values: string[] = [],
  candidateIdentifier = false,
  candidateEnum = false,
) {
  return {
    name,
    inferredType,
    nullPercentage,
    candidateIdentifier,
    candidateEnum,
    commonValues: values.map((value) => ({ value, count: 10 })),
  };
}
