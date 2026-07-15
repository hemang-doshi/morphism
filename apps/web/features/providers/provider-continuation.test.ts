import { describe, expect, it } from 'vitest';

import { safeProviderContinuation } from './components/provider-onboarding';

describe('safeProviderContinuation', () => {
  it('keeps only same-origin local application paths', () => {
    expect(
      safeProviderContinuation('/integrations/new/build?integrationId=integration_1'),
    ).toBe('/integrations/new/build?integrationId=integration_1');
    expect(safeProviderContinuation('https://attacker.example/collect')).toBe('/integrations/new');
    expect(safeProviderContinuation('//attacker.example/collect')).toBe('/integrations/new');
    expect(safeProviderContinuation('/\\attacker.example/collect')).toBe('/integrations/new');
    expect(safeProviderContinuation('/%2Fattacker.example/collect')).toBe('/integrations/new');
    expect(safeProviderContinuation('/onboarding/provider?next=%2Fintegrations')).toBe(
      '/integrations/new',
    );
  });
});
