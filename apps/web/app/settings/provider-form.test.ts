import { describe, expect, it } from 'vitest';

import { providerPayload } from './provider-form';

describe('providerPayload', () => {
  it('omits hidden advanced settings so the API applies safe defaults', () => {
    const form = new FormData();
    form.set('model', 'gemini-3.5-flash');
    form.set('apiKey', 'test-key');
    form.set('privacyAcknowledged', 'on');
    form.set('retentionWarning', 'Review the configured provider retention policy before sending.');

    const payload = providerPayload('gemini', form);

    expect(payload).not.toHaveProperty('maxTokens');
    expect(payload).not.toHaveProperty('timeoutMs');
    expect(payload).toMatchObject({ provider: 'gemini', privacyAcknowledged: true });
  });
});
