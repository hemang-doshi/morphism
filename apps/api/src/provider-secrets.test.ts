import { afterEach, describe, expect, it } from 'vitest';

import { environmentProviderSecret } from './provider-secrets.js';

afterEach(() => {
  delete process.env.MORPHISM_MISTRAL_API_KEY;
});

describe('environmentProviderSecret', () => {
  it('loads Mistral credentials from the provider-specific environment variable', () => {
    process.env.MORPHISM_MISTRAL_API_KEY = 'test-mistral-key';

    expect(environmentProviderSecret('mistral')).toBe('test-mistral-key');
  });
});
