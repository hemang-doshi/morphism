import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import type { Contract, Row } from '@morphism/contract';
import type { TargetField } from '@morphism/schema';
import {
  acceptFixtureExpected,
  analysePreview,
  runTestBench,
  suggestEdgeCaseFixtures,
  type QualityConfig,
  type SampledRow,
} from './index.js';

const contract: Contract = {
  spec: 'morphism.contract.v1',
  metadata: { name: 'canonical-invalid-cases', version: '0.1.0', status: 'draft' },
  source: {
    format: 'json',
    fingerprint: 'sha256:source',
    fields: {
      item_code: { type: 'string' },
      mrp: { type: 'string' },
      available_on: { type: 'string' },
      barcode: { type: 'string' },
      stock_status: { type: 'string' },
      weight: { type: 'string' },
      weight_unit: { type: 'string' },
    },
  },
  target: {
    fingerprint: 'sha256:target',
    required_fields: [
      'product.sku',
      'product.barcode',
      'pricing.listPriceMinor',
      'inventory.availability',
      'shipping.weightGrams',
      'availability.startDate',
    ],
  },
  mappings: [
    {
      id: 'map_sku',
      target: 'product.sku',
      sources: ['item_code'],
      transform: { op: 'trim', input: { op: 'field', name: 'item_code' } },
      status: 'approved',
      reversible: true,
    },
    {
      id: 'map_barcode',
      target: 'product.barcode',
      sources: ['barcode'],
      transform: { op: 'identity', input: { op: 'field', name: 'barcode' } },
      status: 'approved',
      reversible: true,
    },
    {
      id: 'map_price',
      target: 'pricing.listPriceMinor',
      sources: ['mrp'],
      transform: { op: 'currency_to_minor', input: { op: 'field', name: 'mrp' }, currency: 'INR' },
      status: 'approved',
      reversible: 'partial',
    },
    {
      id: 'map_stock',
      target: 'inventory.availability',
      sources: ['stock_status'],
      transform: {
        op: 'lookup',
        input: { op: 'field', name: 'stock_status' },
        table: { IN_STOCK: 'AVAILABLE', LOW: 'LOW_STOCK', OUT: 'UNAVAILABLE' },
        on_missing: 'reject',
      },
      status: 'approved',
      reversible: 'partial',
    },
    {
      id: 'map_weight',
      target: 'shipping.weightGrams',
      sources: ['weight', 'weight_unit'],
      transform: {
        op: 'unit_convert',
        value: { op: 'field', name: 'weight' },
        unit: { op: 'field', name: 'weight_unit' },
        to: 'g',
      },
      status: 'approved',
      reversible: 'partial',
    },
    {
      id: 'map_date',
      target: 'availability.startDate',
      sources: ['available_on'],
      transform: {
        op: 'parse_date',
        input: { op: 'field', name: 'available_on' },
        formats: ['DD/MM/YYYY', 'YYYY-MM-DD'],
      },
      status: 'approved',
      reversible: 'partial',
    },
  ],
  validations: [],
  reconciliation: [],
  tests: {
    fixtures: [],
    requirements: { deterministic_rerun: true, mapping_completeness: true, target_schema: true },
  },
  approvals: { policy: 'self', records: [] },
  compatibility: {},
  provenance: { generated_by: 'morphism', application_version: '0.1.0' },
};
const fields: TargetField[] = [
  { path: 'product.sku', type: 'string', required: true, nullable: false },
  { path: 'product.barcode', type: 'string', required: true, nullable: false },
  { path: 'pricing.listPriceMinor', type: 'integer', required: true, nullable: false, minimum: 0 },
  {
    path: 'inventory.availability',
    type: 'enum',
    required: true,
    nullable: false,
    enum: ['AVAILABLE', 'LOW_STOCK', 'UNAVAILABLE'],
  },
  { path: 'shipping.weightGrams', type: 'integer', required: true, nullable: false, minimum: 0 },
  { path: 'availability.startDate', type: 'date', required: true, nullable: false },
];
const valid: Row = {
  item_code: ' SKU-001 ',
  mrp: '₹100.00',
  available_on: '10/07/2026',
  barcode: '8901000000001',
  stock_status: 'IN_STOCK',
  weight: '1.5',
  weight_unit: 'kg',
};
const config: QualityConfig = {
  failurePolicy: 'quarantine',
  validations: [
    { id: 'barcode_unique', target: 'product.barcode', rule: { op: 'unique' }, severity: 'error' },
  ],
  reconciliation: [
    {
      id: 'rows_balance',
      op: 'row_count',
      expectation: 'input_equals_accepted_plus_rejected',
      severity: 'error',
    },
    {
      id: 'accepted_price_total',
      op: 'sum',
      field: 'pricing.listPriceMinor',
      expected: 10000,
      tolerance: { type: 'absolute', value: 0 },
      severity: 'error',
    },
  ],
  fixtures: [],
};

describe('deterministic quality pipeline', () => {
  it('identifies every canonical invalid category and quarantines only invalid rows', () => {
    const rows = JSON.parse(
      readFileSync(
        new URL(
          '../../../examples/supplier-catalogue/fixtures/canonical-invalid.input.json',
          import.meta.url,
        ),
        'utf8',
      ),
    ) as Row[];
    const expected = JSON.parse(
      readFileSync(
        new URL(
          '../../../examples/supplier-catalogue/fixtures/canonical-invalid.expected-errors.json',
          import.meta.url,
        ),
        'utf8',
      ),
    ) as { accepted: number; quarantined: number; categories: string[] };
    const sampled: SampledRow[] = rows.map((values, index) => ({
      index,
      kinds: index ? ['failing'] : ['representative'],
      values: values as Record<string, string>,
    }));
    const result = analysePreview(contract, sampled, fields, config);
    expect(result.counts).toEqual({
      input: rows.length,
      accepted: expected.accepted,
      rejected: expected.quarantined,
      warnings: 0,
    });
    expect(expected.categories).toHaveLength(6);
    expect(result.issues.map((issue) => issue.code)).toEqual(
      expect.arrayContaining([
        'VALIDATION_REQUIRED',
        'VALIDATION_MINIMUM',
        'VALIDATION_UNIQUE',
        'DATE_INVALID',
        'LOOKUP_MISSING',
        'DECIMAL_INVALID',
      ]),
    );
    expect(result.reconciliation).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'rows_balance', passed: true }),
        expect.objectContaining({
          id: 'accepted_price_total',
          passed: true,
          actual: '10000',
          difference: '0',
        }),
      ]),
    );
    expect(result.rows.slice(1).every((row) => row.status === 'quarantined')).toBe(true);
    expect(
      analysePreview(contract, sampled, fields, { ...config, failurePolicy: 'reject' })
        .rows.slice(1)
        .every((row) => row.status === 'rejected'),
    ).toBe(true);
    expect(
      analysePreview(contract, sampled, fields, { ...config, failurePolicy: 'fail_job' })
        .rows.slice(1)
        .every((row) => row.status === 'blocked'),
    ).toBe(true);
    expect(result.rows[0]).toMatchObject({
      status: 'accepted',
      target: {
        product: { sku: 'SKU-OK' },
        pricing: { listPriceMinor: 10000 },
        shipping: { weightGrams: '1500' },
      },
    });
  });

  it('guards golden updates and runs completeness, schema, validation, reconciliation, and rerun checks', () => {
    const draftFixture = {
      id: 'core',
      name: 'Core golden',
      input: [valid],
      origin: 'golden' as const,
      accepted: false,
    };
    const before = runTestBench(contract, fields, { ...config, fixtures: [draftFixture] });
    expect(before).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'core_golden', status: 'needs_expected' }),
      ]),
    );
    const accepted = acceptFixtureExpected(contract, draftFixture);
    const after = runTestBench(contract, fields, { ...config, fixtures: [accepted] });
    expect(after.every((result) => result.status === 'passed')).toBe(true);
    const exception = runTestBench(contract, fields, {
      ...config,
      fixtures: [accepted],
      reconciliation: [
        {
          id: 'wrong_total',
          op: 'sum',
          field: 'pricing.listPriceMinor',
          expected: 1,
          severity: 'error',
        },
      ],
      exceptions: [
        {
          id: 'rex_test',
          reconciliation_id: 'wrong_total',
          reason: 'Supplier-provided opening balance is intentionally excluded.',
          status: 'approved',
          requested_by: 'mapper',
          requested_at: '2026-07-10T00:00:00.000Z',
          approved_by: 'reviewer',
          approved_at: '2026-07-10T01:00:00.000Z',
        },
      ],
    });
    expect(exception.find((result) => result.id === 'core_reconciliation')).toMatchObject({
      status: 'passed',
      detail: expect.stringMatching(/version-scoped approved exception/i),
    });
  });

  it('uses profile samples as automatic smoke input without fabricating a golden fixture', () => {
    const results = runTestBench(contract, fields, config, [
      { index: 0, kinds: ['representative'], values: valid as SampledRow['values'] },
    ]);

    expect(results.map((result) => result.id)).toEqual(
      expect.arrayContaining([
        'mapping_completeness',
        'sampled_preview_deterministic',
        'sampled_preview_validation',
        'sampled_preview_reconciliation',
      ]),
    );
    expect(results.some((result) => result.status === 'needs_expected')).toBe(false);
    expect(results.every((result) => result.status === 'passed')).toBe(true);
  });

  it('generates review-only deterministic edge cases from rules and transforms', () => {
    const suggestions = suggestEdgeCaseFixtures(contract, fields, valid);
    expect(suggestions.map((fixture) => fixture.name).join(' ')).toMatch(/missing/i);
    expect(suggestions.map((fixture) => fixture.name).join(' ')).toMatch(/below minimum/i);
    expect(suggestions.map((fixture) => fixture.name).join(' ')).toMatch(/unknown enum/i);
    expect(suggestions.map((fixture) => fixture.name).join(' ')).toMatch(/malformed unit/i);
    expect(
      suggestions.every((fixture) => !fixture.accepted && fixture.expected === undefined),
    ).toBe(true);
  });
});
