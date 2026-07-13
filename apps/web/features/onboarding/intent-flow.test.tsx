import '@testing-library/jest-dom/vitest';

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { IntegrationCreationDraft } from '@morphism/domain';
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

function intentClient(overrides: Partial<IntentComposerClient> = {}): IntentComposerClient {
  return {
    create: vi.fn().mockResolvedValue({ integrationId: 'integration_1' }),
    interpret: vi.fn().mockResolvedValue(draft),
    ...overrides,
  };
}

describe('Integration intent flow', () => {
  it('persists the goal before interpretation and continues with the same recoverable draft', async () => {
    const user = userEvent.setup();
    const create = vi.fn().mockResolvedValue({ integrationId: 'integration_1' });
    const interpret = vi.fn().mockResolvedValue(draft);
    const onInterpreted = vi.fn();
    render(<IntentComposer client={intentClient({ create, interpret })} onInterpreted={onInterpreted} />);

    const goal = 'Take supplier product data from their API into our catalogue API.';
    await user.type(screen.getByLabelText('Integration description'), goal);
    await user.click(screen.getByRole('button', { name: 'Understand this integration' }));

    expect(create).toHaveBeenCalledWith(goal);
    expect(interpret).toHaveBeenCalledWith('integration_1', goal);
    expect(onInterpreted).toHaveBeenCalledWith(draft);
  });

  it('preserves the input and retries interpretation without creating a duplicate Integration', async () => {
    const user = userEvent.setup();
    const create = vi.fn().mockResolvedValue({ integrationId: 'integration_1' });
    const interpret = vi
      .fn()
      .mockRejectedValueOnce(new Error('Provider timed out before returning a proposal.'))
      .mockResolvedValueOnce(draft);
    render(<IntentComposer client={intentClient({ create, interpret })} />);

    const input = screen.getByLabelText('Integration description');
    await user.type(input, draft.goal);
    await user.click(screen.getByRole('button', { name: 'Understand this integration' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Provider timed out');
    expect(input).toHaveValue(draft.goal);
    await user.click(screen.getByRole('button', { name: 'Retry understanding' }));

    expect(create).toHaveBeenCalledTimes(1);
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
