import { describe, expect, it } from 'vitest';

import { safeNextPath } from './next';

describe('safeNextPath', () => {
  it.each([
    ['/integrations', '/integrations'],
    ['/integrations/integration_1/decisions?mode=one', '/integrations/integration_1/decisions?mode=one'],
    ['/settings#providers', '/settings#providers'],
  ])('accepts a local application path', (value, expected) => {
    expect(safeNextPath(value)).toBe(expected);
  });

  it.each([
    'https://evil.example/steal',
    '//evil.example/steal',
    '/\\evil.example/steal',
    'javascript:alert(1)',
    'integrations',
    '',
    null,
  ])('rejects an external or malformed continuation: %s', (value) => {
    expect(safeNextPath(value)).toBeNull();
  });
});
