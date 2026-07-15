import { describe, expect, it } from 'vitest';

import { suggestMappings, type MatchSourceField } from './index.js';

const source = (
  name: string,
  inferredType = 'string',
  overrides: Partial<MatchSourceField> = {},
): MatchSourceField => ({
  name,
  inferredType,
  candidateEnum: false,
  candidateIdentifier: /code/.test(name),
  commonValues: [],
  patterns: [],
  ...overrides,
});

describe('deterministic mapping matcher', () => {
  it('marks only a unique compatible direct rename as matcher-owned auto-approvable', () => {
    const [result] = suggestMappings(
      [source('item_code')],
      [{ path: 'product.sku', type: 'string', required: true, nullable: false }],
    );

    expect(result).toMatchObject({
      sources: ['item_code'],
      transform: { op: 'identity', input: { op: 'field', name: 'item_code' } },
      confidenceState: 'safe',
      reversible: 'full',
      lossy: false,
      autoApprovable: true,
    });
  });

  it('does not auto-approve a sensitive direct mapping', () => {
    const [result] = suggestMappings(
      [source('email', 'string', { sensitiveKinds: ['email'] })],
      [{ path: 'email', type: 'string', required: true, nullable: false }],
    );

    expect(result).toMatchObject({ confidenceState: 'safe', autoApprovable: false });
  });

  it('does not auto-approve an ambiguous direct mapping', () => {
    const [result] = suggestMappings(
      [source('sku'), source('SKU')],
      [{ path: 'sku', type: 'string', required: true, nullable: false }],
    );

    expect(result).toMatchObject({
      confidenceState: 'clarification',
      autoApprovable: false,
    });
    expect(result?.risks[0]).toMatch(/ambiguous/i);
  });

  it('does not auto-approve a lossy or assumption-bearing transformation', () => {
    const [result] = suggestMappings(
      [source('mrp')],
      [{ path: 'pricing.listPriceMinor', type: 'integer', required: true, nullable: false }],
    );

    expect(result).toMatchObject({
      sources: ['mrp'],
      mappingType: 'transformed',
      lossy: true,
      autoApprovable: false,
    });
    expect(result?.assumptions).not.toHaveLength(0);
  });

  it('emits only date formats supported by the transform runtime for timestamps', () => {
    const [result] = suggestMappings(
      [source('created_at', 'date')],
      [{ path: 'createdAt', type: 'timestamp', required: true, nullable: false }],
    );

    expect(result?.transform).toMatchObject({
      op: 'parse_date',
      formats: ['ISO_8601', 'YYYY-MM-DD'],
    });
  });

  it('does not auto-approve approved memory with a consequential transform', () => {
    const transform = {
      op: 'trim' as const,
      input: { op: 'field' as const, name: 'legacy_code' },
    };
    const [result] = suggestMappings(
      [source('legacy_code')],
      [{ path: 'product.sku', type: 'string', required: true, nullable: false }],
      [
        {
          targetPath: 'product.sku',
          sourceNames: ['legacy_code'],
          transform,
          aliases: ['sku'],
          approvals: 3,
        },
      ],
    );

    expect(result).toMatchObject({
      combinedConfidence: 0.995,
      evidence: ['Approved mapping memory (3 approvals)'],
      autoApprovable: false,
    });
  });

  it('reuses an approved alias while rewriting field references in the stored transform', () => {
    const transform = {
      op: 'trim' as const,
      input: { op: 'field' as const, name: 'legacy_code' },
    };
    const [result] = suggestMappings(
      [source('vendor_sku')],
      [{ path: 'product.sku', type: 'string', required: true, nullable: false }],
      [
        {
          targetPath: 'product.sku',
          sourceNames: ['legacy_code'],
          transform,
          aliases: ['vendor_sku'],
          approvals: 1,
        },
      ],
    );

    expect(result).toMatchObject({
      sources: ['vendor_sku'],
      combinedConfidence: 0.98,
      transform: { op: 'trim', input: { op: 'field', name: 'vendor_sku' } },
      autoApprovable: false,
    });
  });

  it('scores the V1 maximum 500 by 500 field workspace deterministically', () => {
    const sources = Array.from({ length: 500 }, (_, index) => source(`field_${index}`));
    const targets = Array.from({ length: 500 }, (_, index) => ({
      path: `field_${index}`,
      type: 'string' as const,
      required: index < 20,
      nullable: false,
    }));
    const first = suggestMappings(sources, targets);
    const second = suggestMappings(sources, targets);

    expect(first).toHaveLength(500);
    expect(second).toEqual(first);
    expect(first[499]).toMatchObject({
      sources: ['field_499'],
      deterministicScore: 0.97,
      autoApprovable: true,
    });
  }, 30_000);
});
