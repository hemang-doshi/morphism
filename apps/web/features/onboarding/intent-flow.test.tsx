import '@testing-library/jest-dom/vitest';

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ExternalCallPreview, IntegrationCreationDraft } from '@morphism/domain';
import { describe, expect, it, vi } from 'vitest';

import { IntentComposer, type IntentComposerClient } from './components/intent-composer';
import { SourceDestinationConfirmation } from './components/source-destination-confirmation';

const draft: IntegrationCreationDraft = {
  id: 'draft_1',
  goal: 'Take supplier product data and send it to our catalogue API.',
  sourceDescriptor: {
    label: 'Supplier Products API',
    kind: 'documentation',
    format: 'API documentation',
  },
  destinationDescriptor: {
    label: 'Internal Catalogue API',
    kind: 'live_api',
    operation: 'Create product',
  },
  sourceArtifactId: null,
  targetSchemaId: null,
  contextRules: [],
  currentStep: 'confirm',
  createdIntegrationId: 'integration_1',
  updatedAt: '2026-07-14T00:00:00.000Z',
};

const preview: ExternalCallPreview = {
  environment: 'development',
  method: 'POST',
  endpoint: 'https://api.openai.com/v1/responses',
  payload: { purpose: 'integration_intent', description: draft.goal },
  credentialLabel: 'OpenAI · gpt-5-mini',
  credentialStorage: 'session',
  sideEffect: 'Sends this description to your provider and may incur provider usage charges.',
  confirmationToken: 'confirm_intent_1',
  expiresAt: '2026-07-14T00:05:00.000Z',
};

function intentClient(overrides: Partial<IntentComposerClient> = {}): IntentComposerClient {
  return {
    create: vi.fn().mockResolvedValue({ integrationId: 'integration_1' }),
    previewInterpretation: vi.fn().mockResolvedValue(preview),
    interpret: vi.fn().mockResolvedValue(draft),
    ...overrides,
  };
}

describe('Integration intent flow', () => {
  it('persists the goal, previews the provider request, and interprets only after confirmation', async () => {
    const user = userEvent.setup();
    const create = vi.fn().mockResolvedValue({ integrationId: 'integration_1' });
    const previewInterpretation = vi.fn().mockResolvedValue(preview);
    const interpret = vi.fn().mockResolvedValue(draft);
    const onInterpreted = vi.fn();
    render(
      <IntentComposer
        client={intentClient({ create, previewInterpretation, interpret })}
        onInterpreted={onInterpreted}
      />,
    );

    const goal = 'Take supplier product data from their API into our catalogue API.';
    await user.type(screen.getByLabelText('Integration description'), goal);
    await user.click(screen.getByRole('button', { name: 'Understand this integration' }));

    expect(create).toHaveBeenCalledWith(goal);
    expect(previewInterpretation).toHaveBeenCalledWith('integration_1', goal);
    expect(interpret).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'Confirm provider request' })).toBeInTheDocument();
    expect(screen.getByText('https://api.openai.com/v1/responses')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Send description to provider' }));

    expect(interpret).toHaveBeenCalledWith('integration_1', goal, 'confirm_intent_1');
    expect(onInterpreted).toHaveBeenCalledWith(draft);
  });

  it('does not call the provider when external request confirmation is cancelled', async () => {
    const user = userEvent.setup();
    const interpret = vi.fn().mockResolvedValue(draft);
    render(<IntentComposer client={intentClient({ interpret })} />);

    await user.type(screen.getByLabelText('Integration description'), draft.goal);
    await user.click(screen.getByRole('button', { name: 'Understand this integration' }));
    await user.click(screen.getByRole('button', { name: 'Cancel provider request' }));

    expect(interpret).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('preserves the input and retries interpretation without creating a duplicate Integration', async () => {
    const user = userEvent.setup();
    const create = vi.fn().mockResolvedValue({ integrationId: 'integration_1' });
    const previewInterpretation = vi.fn().mockResolvedValue(preview);
    const interpret = vi
      .fn()
      .mockRejectedValueOnce(new Error('Provider timed out before returning a proposal.'))
      .mockResolvedValueOnce(draft);
    render(<IntentComposer client={intentClient({ create, previewInterpretation, interpret })} />);

    const input = screen.getByLabelText('Integration description');
    await user.type(input, draft.goal);
    await user.click(screen.getByRole('button', { name: 'Understand this integration' }));
    await user.click(screen.getByRole('button', { name: 'Send description to provider' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Provider timed out');
    expect(input).toHaveValue(draft.goal);
    await user.click(screen.getByRole('button', { name: 'Retry understanding' }));
    await user.click(screen.getByRole('button', { name: 'Send description to provider' }));

    expect(create).toHaveBeenCalledTimes(1);
    expect(previewInterpretation).toHaveBeenCalledTimes(2);
    expect(interpret).toHaveBeenCalledTimes(2);
  });

  it('treats interpretation as editable, supports swapping, and explains unsupported inputs', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    render(<SourceDestinationConfirmation draft={draft} onConfirm={onConfirm} />);

    expect(screen.getByRole('heading', { name: 'Morphism understood this as' })).toBeInTheDocument();
    expect(screen.getByText(/API documentation is not imported directly yet/i)).toBeInTheDocument();
    expect(screen.getByText(/Live API is not connected directly yet/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Swap source and destination' }));
    expect(screen.getByLabelText('Source label')).toHaveValue('Internal Catalogue API');
    expect(screen.getByLabelText('Destination label')).toHaveValue('Supplier Products API');
    await user.clear(screen.getByLabelText('Source label'));
    await user.type(screen.getByLabelText('Source label'), 'Catalogue request');
    await user.click(screen.getByRole('button', { name: 'Confirm and provide contracts' }));

    expect(onConfirm).toHaveBeenCalledWith(
      expect.objectContaining({
        sourceDescriptor: expect.objectContaining({ label: 'Catalogue request' }),
        destinationDescriptor: expect.objectContaining({ label: 'Supplier Products API' }),
      }),
    );
  });
});
