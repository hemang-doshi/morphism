import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import type { TransformNode } from '@morphism/contract';

import { executeTransform, TransformError } from './index.js';

const field = (name: string): TransformNode => ({ op: 'field', name });

describe('deterministic transformations', () => {
  it('executes the complete V1 operation vocabulary', () => {
    const row = { a: '  hello WORLD  ', b: 'fallback', amount: '₹1,249.50', date: '10/07/2026', unit: 'kg', weight: '1.25', flag: 'YES' };
    const cases: Array<[TransformNode, unknown]> = [
      [field('b'), 'fallback'], [{ op: 'literal', value: 'x' }, 'x'], [{ op: 'identity', input: field('b') }, 'fallback'], [{ op: 'rename', input: field('b') }, 'fallback'],
      [{ op: 'cast', input: { op: 'literal', value: '42' }, to: 'integer' }, 42], [{ op: 'trim', input: field('a') }, 'hello WORLD'], [{ op: 'uppercase', input: field('b') }, 'FALLBACK'], [{ op: 'lowercase', input: field('a') }, '  hello world  '], [{ op: 'title_case', input: field('a') }, '  Hello World  '],
      [{ op: 'null_normalize', input: { op: 'literal', value: 'N/A' }, values: ['N/A'] }, null], [{ op: 'default', input: { op: 'literal', value: null }, value: 'default' }, 'default'], [{ op: 'conditional_default', input: { op: 'literal', value: null }, when: { op: 'literal', value: true }, value: 'conditional' }, 'conditional'],
      [{ op: 'concatenate', inputs: [field('b'), { op: 'literal', value: 'x' }], separator: '-' }, 'fallback-x'], [{ op: 'split', input: { op: 'literal', value: 'a|b' }, separator: '|', index: 1 }, 'b'], [{ op: 'substring', input: field('b'), start: 0, length: 4 }, 'fall'],
      [{ op: 'regex_extract', input: { op: 'literal', value: 'SKU-42' }, pattern: 'SKU-(\\d+)', group: 1 }, '42'], [{ op: 'regex_replace', input: { op: 'literal', value: 'a-b' }, pattern: '-', replacement: '_' }, 'a_b'], [{ op: 'lookup', input: field('flag'), table: { YES: 'Y' }, on_missing: 'reject' }, 'Y'],
      [{ op: 'parse_date', input: field('date'), formats: ['DD/MM/YYYY'] }, '2026-07-10'], [{ op: 'format_date', input: { op: 'literal', value: '2026-07-10' }, format: 'DD/MM/YYYY' }, '10/07/2026'],
      [{ op: 'parse_decimal', input: { op: 'literal', value: '1.249,50' }, decimal_separator: ',', thousands_separator: '.' }, '1249.5'], [{ op: 'parse_currency', input: field('amount'), currency: 'INR' }, '1249.5'], [{ op: 'currency_to_minor', input: field('amount'), currency: 'INR' }, 124950],
      [{ op: 'unit_convert', value: field('weight'), unit: field('unit'), to: 'g' }, '1250'], [{ op: 'arithmetic', operator: 'add', left: { op: 'literal', value: '0.1' }, right: { op: 'literal', value: '0.2' } }, '0.3'],
      [{ op: 'boolean_normalize', input: field('flag'), true_values: ['YES'], false_values: ['NO'] }, true], [{ op: 'conditional', condition: { op: 'literal', value: true }, then: field('b'), else: { op: 'literal', value: 'no' } }, 'fallback'], [{ op: 'coalesce', inputs: [{ op: 'literal', value: null }, field('b')] }, 'fallback'],
      [{ op: 'nested_object', fields: { nested: field('b') } }, { nested: 'fallback' }], [{ op: 'expression', operator: 'eq', args: [field('flag'), { op: 'literal', value: 'YES' }] }, true],
    ];
    for (const [node, expected] of cases) expect(executeTransform(node, row), node.op).toEqual(expected);
    expect(executeTransform({ op: 'timezone_convert', input: { op: 'literal', value: '2026-07-10T10:00:00' }, from: 'UTC', to: 'Asia/Kolkata' }, row)).toBe('2026-07-10T15:30:00[Asia/Kolkata]');
  });

  it('preserves exact decimal addition and trim idempotence under generated inputs', () => {
    fc.assert(fc.property(fc.integer({ min: -1_000_000, max: 1_000_000 }), fc.integer({ min: -1_000_000, max: 1_000_000 }), (a, b) => {
      const add = (left: number, right: number) => executeTransform({ op: 'arithmetic', operator: 'add', left: { op: 'literal', value: String(left) }, right: { op: 'literal', value: String(right) } }, {});
      expect(add(a, b)).toBe(add(b, a));
    }));
    fc.assert(fc.property(fc.string(), (value) => {
      const once = executeTransform({ op: 'trim', input: { op: 'literal', value } }, {});
      expect(executeTransform({ op: 'trim', input: { op: 'literal', value: once ?? null } }, {})).toBe(once);
    }));
  });

  it('rejects impossible dates, unknown lookups, unsafe regex, and exhausted budgets', () => {
    expect(() => executeTransform({ op: 'parse_date', input: { op: 'literal', value: '31/02/2026' }, formats: ['DD/MM/YYYY'] }, {})).toThrow(TransformError);
    expect(() => executeTransform({ op: 'lookup', input: { op: 'literal', value: 'X' }, table: {}, on_missing: 'reject' }, {})).toThrow(/Lookup/);
    expect(() => executeTransform({ op: 'regex_extract', input: { op: 'literal', value: 'aaaa' }, pattern: '(a+)+', group: 0 }, {})).toThrow(/safe/);
    expect(() => executeTransform({ op: 'identity', input: { op: 'literal', value: 1 } }, {}, { maxOperations: 1 })).toThrow(/budget/);
  });
});
