import { describe, expect, it } from 'vitest';
import type { Contract } from '@morphism/contract';
import { executeRows, serializeOutput } from './index.js';

const contract = {
  spec: 'morphism.contract.v1',
  metadata: { name: 'test', version: '1.0.0', status: 'published' },
  source: { format: 'json', fingerprint: 'sha256:source', fields: { sku: { type: 'string' } } },
  target: { fingerprint: 'sha256:target', required_fields: ['product.sku'] },
  mappings: [
    {
      id: 'sku',
      target: 'product.sku',
      sources: ['sku'],
      transform: { op: 'trim', input: { op: 'field', name: 'sku' } },
      status: 'approved',
      reversible: 'full',
    },
  ],
  validations: [
    { id: 'required', target: 'product.sku', rule: { op: 'required' }, severity: 'error' },
  ],
  reconciliation: [
    {
      id: 'balance',
      op: 'row_count',
      expectation: 'input_equals_accepted_plus_rejected',
      severity: 'error',
    },
  ],
  tests: { fixtures: [], requirements: { deterministic_rerun: true, mapping_completeness: true } },
  quality: { failure_policy: 'quarantine', fixtures: [], reconciliation_exceptions: [] },
  approvals: { policy: 'self', records: [] },
  compatibility: { runtime_major: 1 },
  provenance: { generated_by: 'morphism', application_version: '0.1.0' },
} satisfies Contract;

describe('execution runtime', () => {
  it('preserves accepted order, partitions invalid rows, emits sidecar lineage, and reconciles', () => {
    const result = executeRows(contract, [{ sku: ' B ' }, { sku: '' }, { sku: 'A' }]);
    expect(result.accepted).toEqual([{ product: { sku: 'B' } }, { product: { sku: 'A' } }]);
    expect(result.rejected).toMatchObject([{ index: 2, input: { sku: '' } }]);
    expect(result.lineage.map((item) => item.row)).toEqual([1, 3]);
    expect(result.reconciliation).toEqual([
      expect.objectContaining({ id: 'balance', passed: true }),
    ]);
    expect(result.report).toMatchObject({
      acceptedRows: 2,
      rejectedRows: 1,
      deterministicRerun: true,
    });
  });
  it('neutralizes spreadsheet formulas and supports cancellation', () => {
    expect(serializeOutput([{ sku: '=CMD()' }], 'csv').toString()).toContain("'=CMD()");
    expect(executeRows(contract, [{ sku: 'A' }], { shouldCancel: () => true }).status).toBe(
      'cancelled',
    );
  });
});
