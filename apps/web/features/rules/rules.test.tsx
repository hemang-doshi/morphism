import '@testing-library/jest-dom/vitest';

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ExternalCallPreview, IntegrationRule } from '@morphism/domain';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';

import {
  ContextRuleComposer,
  ContextRuleLoader,
  type RuleComposerClient,
  type RuleLoaderClient,
} from './components/context-rule-composer';
import { RulesWorkspace, type RulesWorkspaceClient } from './components/rules-workspace';
import { containsSecretLikeValue } from './model/types';

const activeRule: IntegrationRule = {
  id: 'rule_1',
  integrationId: 'integration_1',
  text: 'Treat blank supplier SKUs as invalid.',
  structured: { kind: 'validation', field: 'sku', operator: 'required' },
  status: 'active',
  origin: 'user',
  sourceDecisionId: null,
  revision: 1,
  createdAt: '2026-07-14T00:00:00.000Z',
  updatedAt: '2026-07-14T00:00:00.000Z',
};

const preview: ExternalCallPreview = {
  environment: 'development',
  method: 'POST',
  endpoint: 'https://api.openai.com/v1/responses',
  payload: { purpose: 'integration_rule', text: activeRule.text },
  credentialLabel: 'OpenAI · gpt-5-mini',
  credentialStorage: 'session',
  sideEffect: 'Sends this rule to your provider and may incur provider usage charges.',
  confirmationToken: 'confirm_rule_1',
  expiresAt: '2026-07-14T00:05:00.000Z',
};

function client(overrides: Partial<RuleComposerClient> = {}): RuleComposerClient {
  return {
    preview: vi.fn().mockResolvedValue(preview),
    create: vi.fn().mockResolvedValue(activeRule),
    confirm: vi.fn().mockResolvedValue(activeRule),
    ...overrides,
  };
}

describe('Context and rules onboarding', () => {
  it('synchronizes saved rules that finish loading after the composer mounts', () => {
    const { rerender } = render(
      <ContextRuleComposer
        integrationId="integration_1"
        client={client()}
        initialRules={[]}
      />,
    );
    expect(screen.getByRole('button', { name: 'Skip for now' })).toBeInTheDocument();

    rerender(
      <ContextRuleComposer
        integrationId="integration_1"
        client={client()}
        initialRules={[activeRule]}
      />,
    );

    expect(screen.getByText(activeRule.text)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Continue with saved rule' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Skip for now' })).not.toBeInTheDocument();
  });

  it('loads recoverable saved rules before offering continuation and retries an honest failure', async () => {
    const user = userEvent.setup();
    const list = vi
      .fn<RuleLoaderClient['list']>()
      .mockRejectedValueOnce(new Error('Saved rules are temporarily unavailable.'))
      .mockResolvedValueOnce([activeRule]);
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <ContextRuleLoader
          integrationId="integration_1"
          client={{ list }}
          composerClient={client()}
        />
      </QueryClientProvider>,
    );

    expect(screen.getByRole('status')).toHaveTextContent('Loading saved context and rules');
    expect(screen.queryByRole('button', { name: 'Skip for now' })).not.toBeInTheDocument();
    expect(await screen.findByRole('alert')).toHaveTextContent('Saved rules are temporarily unavailable.');
    expect(screen.queryByRole('button', { name: 'Skip for now' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText(activeRule.text)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Continue with saved rule' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Skip for now' })).not.toBeInTheDocument();
    expect(list).toHaveBeenCalledTimes(2);
  });

  it('is optional and skips directly to build', async () => {
    const user = userEvent.setup();
    const onContinue = vi.fn();
    render(<ContextRuleComposer integrationId="integration_1" client={client()} onContinue={onContinue} />);

    await user.click(screen.getByRole('button', { name: 'Skip for now' }));
    expect(onContinue).toHaveBeenCalledWith([]);
  });

  it('surfaces creation persistence failures and restores the continue controls', async () => {
    const user = userEvent.setup();
    const onContinue = vi.fn().mockRejectedValue(new Error('Creation draft could not be saved.'));
    render(
      <ContextRuleComposer
        integrationId="integration_1"
        client={client()}
        onContinue={onContinue}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Skip for now' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Creation draft could not be saved.');
    expect(screen.getByRole('button', { name: 'Skip for now' })).toBeEnabled();
  });

  it('persists a natural-language rule and shows only its closed structured interpretation', async () => {
    const user = userEvent.setup();
    const previewRule = vi.fn().mockResolvedValue(preview);
    const create = vi.fn().mockResolvedValue(activeRule);
    render(
      <ContextRuleComposer
        integrationId="integration_1"
        client={client({ preview: previewRule, create })}
      />,
    );

    await user.type(screen.getByLabelText('Integration context or rule'), activeRule.text);
    await user.click(screen.getByRole('button', { name: 'Add rule' }));

    expect(previewRule).toHaveBeenCalledWith('integration_1', activeRule.text);
    expect(create).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Send rule to provider' }));

    expect(create).toHaveBeenCalledWith('integration_1', activeRule.text, 'confirm_rule_1');
    expect(await screen.findByText('Validation rule')).toBeInTheDocument();
    expect(screen.getByText('sku')).toBeInTheDocument();
    expect(screen.queryByText(/provider response/i)).not.toBeInTheDocument();
  });

  it('replaces Skip with a truthful saved-rule continuation after persistence', async () => {
    const user = userEvent.setup();
    const onContinue = vi.fn();
    render(
      <ContextRuleComposer
        integrationId="integration_1"
        client={client()}
        onContinue={onContinue}
      />,
    );

    await user.type(screen.getByLabelText('Integration context or rule'), activeRule.text);
    await user.click(screen.getByRole('button', { name: 'Add rule' }));
    await user.click(screen.getByRole('button', { name: 'Send rule to provider' }));

    expect(await screen.findByText(/saved to this Integration/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Skip for now' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Continue with saved rule' }));
    expect(onContinue).toHaveBeenCalledWith([activeRule]);
  });

  it('keeps persisted rules visible and restores the truthful continuation after save failure', async () => {
    const user = userEvent.setup();
    const onContinue = vi.fn().mockRejectedValue(new Error('Creation draft could not be saved.'));
    render(
      <ContextRuleComposer
        integrationId="integration_1"
        client={client()}
        onContinue={onContinue}
      />,
    );

    await user.type(screen.getByLabelText('Integration context or rule'), activeRule.text);
    await user.click(screen.getByRole('button', { name: 'Add rule' }));
    await user.click(screen.getByRole('button', { name: 'Send rule to provider' }));
    await user.click(screen.getByRole('button', { name: 'Continue with saved rule' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Creation draft could not be saved.');
    expect(screen.getByText(activeRule.text)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Continue with saved rule' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Skip for now' })).not.toBeInTheDocument();
  });

  it('requires confirmation for an ambiguous interpretation', async () => {
    const user = userEvent.setup();
    const ambiguous = {
      ...activeRule,
      id: 'rule_2',
      text: 'Use local time for dates.',
      structured: { kind: 'transform', field: 'date', timezone: null },
      status: 'needs_confirmation' as const,
    };
    const confirm = vi.fn().mockResolvedValue({ ...ambiguous, status: 'active' });
    render(<ContextRuleComposer integrationId="integration_1" client={client({ create: vi.fn().mockResolvedValue(ambiguous), confirm })} />);

    await user.type(screen.getByLabelText('Integration context or rule'), ambiguous.text);
    await user.click(screen.getByRole('button', { name: 'Add rule' }));
    await user.click(screen.getByRole('button', { name: 'Send rule to provider' }));
    expect(await screen.findByText(/needs one confirmation/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Confirm interpretation' }));
    expect(confirm).toHaveBeenCalledWith('integration_1', 'rule_2');
  });

  it('detects common credential shapes before context is sent', () => {
    expect(containsSecretLikeValue('Use timezone America/New_York')).toBe(false);
    expect(containsSecretLikeValue('Call with api_key=sk-secret-value-123456')).toBe(true);
    expect(containsSecretLikeValue('Authorization: Bearer abcdefghijklmnopqrstuvwxyz')).toBe(true);
  });
});

describe('Context and Rules workspace', () => {
  function expectDraftInvalidations(
    invalidate: { mock: { calls: Array<Parameters<QueryClient['invalidateQueries']>> } },
  ) {
    const keys = invalidate.mock.calls.map(([filters]) => filters?.queryKey);
    expect(keys).toEqual(expect.arrayContaining([
      ['integration', 'integration_1', 'detail'],
      ['integration', 'integration_1', 'decisions'],
      ['integration-tests', 'integration_1'],
      ['integration-rules', 'integration_1'],
      ['integration-versions', 'integration_1'],
      ['integration', 'integration_1', 'export-manifest'],
      ['integrations'],
    ]));
  }

  function renderWorkspace(client: RulesWorkspaceClient) {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return {
      ...render(
      <QueryClientProvider client={queryClient}>
        <RulesWorkspace integrationId="integration_1" client={client} />
      </QueryClientProvider>,
      ),
      queryClient,
    };
  }

  it('invalidates every shared Integration view after creating a rule', async () => {
    const user = userEvent.setup();
    const { queryClient } = renderWorkspace({
      list: vi.fn().mockResolvedValue([]),
      preview: vi.fn().mockResolvedValue(preview),
      create: vi.fn().mockResolvedValue(activeRule),
      confirm: vi.fn(),
      update: vi.fn(),
      archive: vi.fn(),
      remove: vi.fn(),
    });
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');

    await screen.findByText('No rules yet');
    await user.type(screen.getByLabelText('Rule text'), activeRule.text);
    await user.click(screen.getByRole('button', { name: 'Add rule' }));
    await user.click(await screen.findByRole('button', { name: 'Send rule to provider' }));

    await vi.waitFor(() => {
      expectDraftInvalidations(invalidate);
    });
  });

  it('edits an active rule with explicit draft and test impact', async () => {
    const user = userEvent.setup();
    const update = vi.fn().mockResolvedValue({ ...activeRule, text: 'Require a nonblank SKU.', revision: 2 });
    const { queryClient } = renderWorkspace({
      list: vi.fn().mockResolvedValue([activeRule]),
      preview: vi.fn().mockResolvedValue(preview),
      create: vi.fn(),
      confirm: vi.fn(),
      update,
      archive: vi.fn(),
      remove: vi.fn(),
    });
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');

    expect(await screen.findByText(activeRule.text)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: `Edit ${activeRule.text}` }));
    expect(screen.getByText(/invalidates safe tests/i)).toBeInTheDocument();
    const editor = screen.getByLabelText('Edit rule text');
    await user.clear(editor);
    await user.type(editor, 'Require a nonblank SKU.');
    await user.click(screen.getByRole('button', { name: 'Save rule' }));
    expect(update).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Send rule to provider' }));

    expect(update).toHaveBeenCalledWith('integration_1', 'rule_1', {
      text: 'Require a nonblank SKU.',
      expectedRevision: 1,
    }, 'confirm_rule_1');
    expect(await screen.findByText('Require a nonblank SKU.')).toBeInTheDocument();
    expectDraftInvalidations(invalidate);
  });

  it('invalidates every shared Integration view after deleting an unconfirmed draft rule', async () => {
    const user = userEvent.setup();
    const draftRule = { ...activeRule, status: 'draft' as const };
    const remove = vi.fn().mockResolvedValue(undefined);
    const { queryClient } = renderWorkspace({
      list: vi.fn().mockResolvedValue([draftRule]),
      preview: vi.fn().mockResolvedValue(preview),
      create: vi.fn(),
      confirm: vi.fn(),
      update: vi.fn(),
      archive: vi.fn(),
      remove,
    });
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');

    await user.click(await screen.findByRole('button', { name: `Remove ${draftRule.text}` }));

    expect(remove).toHaveBeenCalledWith('integration_1', draftRule.id);
    await waitFor(() => expectDraftInvalidations(invalidate));
    expect(screen.queryByText(draftRule.text)).not.toBeInTheDocument();
  });

  it('archives a rule without mutating published versions', async () => {
    const user = userEvent.setup();
    const archive = vi.fn().mockResolvedValue({ ...activeRule, status: 'archived' });
    renderWorkspace({
      list: vi.fn().mockResolvedValue([activeRule]),
      preview: vi.fn().mockResolvedValue(preview),
      create: vi.fn(),
      confirm: vi.fn(),
      update: vi.fn(),
      archive,
      remove: vi.fn(),
    });

    await user.click(await screen.findByRole('button', { name: `Archive ${activeRule.text}` }));
    expect(archive).toHaveBeenCalledWith('integration_1', 'rule_1', 1);
    expect(await screen.findByText(/Published versions remain immutable/i)).toBeInTheDocument();
  });
});
