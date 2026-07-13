import '@testing-library/jest-dom/vitest';

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import type { SecurityStatus } from './api/providers';
import { ProviderOnboarding, type ProviderOnboardingClient } from './components/provider-onboarding';

const configuredProvider = {
  id: 'aip_1',
  provider: 'openai' as const,
  model: 'gpt-5-mini',
  endpointHost: 'api.openai.com',
  secretStatus: 'session' as const,
};
const externalCallPreview = {
  environment: 'development' as const,
  method: 'POST',
  endpoint: 'https://api.openai.com/v1/responses',
  payload: {
    purpose: 'provider_connection_test',
    integrationDataIncluded: false,
    prompt: '[fixed Morphism connection verification]',
  },
  credentialLabel: 'openai · gpt-5-mini',
  credentialStorage: 'session' as const,
  sideEffect: 'Sends a minimal connection verification request; no Integration data is included.',
  confirmationToken: 'confirmation-token',
  expiresAt: '2026-07-14T00:02:00.000Z',
};

function client(overrides: Partial<ProviderOnboardingClient> = {}): ProviderOnboardingClient {
  return {
    getSecurityStatus: vi.fn().mockResolvedValue({ mode: 'ephemeral', retentionAvailable: false }),
    saveProvider: vi.fn().mockResolvedValue(configuredProvider),
    previewProviderTest: vi.fn().mockResolvedValue(externalCallPreview),
    verifyProvider: vi.fn().mockResolvedValue({ structuredAnalysisSupported: true }),
    ...overrides,
  };
}

describe('ProviderOnboarding', () => {
  it('offers every supported provider neutrally and keeps the key write-only', async () => {
    render(
      <ProviderOnboarding
        client={client({
          getSecurityStatus: vi.fn(async (): Promise<SecurityStatus> => {
            throw new Error('Security status unavailable in this render-only test.');
          }),
        })}
      />,
    );

    for (const name of ['OpenAI', 'Anthropic', 'Gemini', 'Mistral', 'OpenAI-compatible / self-hosted']) {
      expect(screen.getByRole('radio', { name })).toBeInTheDocument();
    }
    expect(screen.getByLabelText('API key')).toHaveAttribute('type', 'password');
    expect(screen.getByText(/key is write-only in the browser/i)).toBeInTheDocument();
    expect(screen.getByText('Session-only key')).toBeInTheDocument();
  });

  it('requires custom endpoint trust and confirms the real external request before verification', async () => {
    const user = userEvent.setup();
    const saveProvider = vi.fn().mockResolvedValue({
      ...configuredProvider,
      provider: 'openai_compatible',
      model: 'local-model',
      endpointHost: 'models.example.test',
    });
    const verifyProvider = vi.fn().mockResolvedValue({ structuredAnalysisSupported: true });
    const previewProviderTest = vi.fn().mockResolvedValue({
      ...externalCallPreview,
      endpoint: 'https://models.example.test/v1/responses',
      credentialLabel: 'openai_compatible · local-model',
    });
    render(<ProviderOnboarding client={client({ saveProvider, previewProviderTest, verifyProvider })} />);

    await user.click(screen.getByRole('radio', { name: /openai-compatible/i }));
    await user.clear(screen.getByLabelText('Endpoint URL'));
    await user.type(screen.getByLabelText('Endpoint URL'), 'https://models.example.test/v1');
    await user.type(screen.getByLabelText('API key'), 'never-render-me');
    await user.click(screen.getByLabelText(/i trust this exact endpoint/i));
    await user.click(screen.getByRole('button', { name: 'Connect provider' }));

    expect(saveProvider).toHaveBeenCalled();
    expect(screen.queryByText('never-render-me')).not.toBeInTheDocument();
    expect(await screen.findByText('External request confirmation')).toBeInTheDocument();
    expect(screen.getByText('POST')).toBeInTheDocument();
    expect(previewProviderTest).toHaveBeenCalledWith('aip_1');
    expect(screen.getByText(/models.example.test/i)).toBeInTheDocument();
    expect(screen.getByText(/fixed Morphism connection verification/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Verify provider' }));
    expect(verifyProvider).toHaveBeenCalledWith('aip_1', 'confirmation-token');
    expect(await screen.findByText('Provider connected')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /continue to your first integration/i })).toHaveAttribute(
      'href',
      '/integrations/new',
    );
  });
});
