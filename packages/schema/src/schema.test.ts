import { describe, expect, it } from 'vitest';
import { buildTargetFromFields, importJsonSchema, inferTargetFromSample } from './index.js';

describe('target schema normalization', () => {
  it('imports nested constraints and rejects arrays', () => {
    const result = importJsonSchema({ type: 'object', required: ['product'], properties: { product: { type: 'object', required: ['sku'], properties: { sku: { type: 'string', pattern: '^[A-Z]+$', description: 'SKU', examples: ['ABC'] } } }, price: { type: ['number', 'null'], minimum: 0 } } });
    expect(result.fields).toEqual(expect.arrayContaining([expect.objectContaining({ path: 'product.sku', required: true, pattern: '^[A-Z]+$' }), expect.objectContaining({ path: 'price', type: 'decimal', nullable: true, minimum: 0 })]));
    expect(() => importJsonSchema({ type: 'object', properties: { tags: { type: 'array', items: { type: 'string' } } } })).toThrow(/arrays/);
  });
  it('infers samples and round-trips visual fields', () => {
    expect(inferTargetFromSample({ sku: 'A', active: true, created: '2026-07-10' }).fields).toEqual(expect.arrayContaining([expect.objectContaining({ path: 'created', type: 'date' })]));
    const built = buildTargetFromFields([{ path: 'pricing.amount', type: 'decimal', required: true, nullable: false, minimum: 0, privacy: 'financial' }]);
    expect(built.fields).toEqual(expect.arrayContaining([expect.objectContaining({ path: 'pricing.amount', privacy: 'financial' })]));
  });
  it('rejects recursive local references with a typed schema error', () => {
    const recursive = {
      type: 'object',
      properties: { node: { $ref: '#/$defs/node' } },
      $defs: {
        node: {
          type: 'object',
          properties: { child: { $ref: '#/$defs/node' } },
        },
      },
    };

    expect(() => importJsonSchema(recursive)).toThrow(
      expect.objectContaining({ code: 'CYCLIC_SCHEMA_UNSUPPORTED' }),
    );
  });
});
