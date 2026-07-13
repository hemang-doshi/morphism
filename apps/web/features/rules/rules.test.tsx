import '@testing-library/jest-dom/vitest';

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ExternalCallPreview, IntegrationRule } from '@morphism/domain';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';

import { ContextRuleComposer, type RuleComposerClient } from './components/context-rule-composer';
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
  it('is optional and skips directly to build', async () => {
    const user = userEvent.setup();
    const onContinue = vi.fn();
    render(<ContextRuleComposer integrationId="integration_1" client={client()} onContinue={onContinue} />);

    await user.click(screen.getByRole('button', { name: 'Skip for now' }));
    expect(onContinue).toHaveBeenCalledWith([]);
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
  function renderWorkspace(client: RulesWorkspaceClient) {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
      <QueryClientProvider client={queryClient}>
        <RulesWorkspace integrationId="integration_1" client={client} />
      </QueryClientProvider>,
    );
  }

  it('edits an active rule with explicit draft and test impact', async () => {
    const user = userEvent.setup();
    const update = vi.fn().mockResolvedValue({ ...activeRule, text: 'Require a nonblank SKU.', revision: 2 });
    renderWorkspace({
      list: vi.fn().mockResolvedValue([activeRule]),
      preview: vi.fn().mockResolvedValue(preview),
      create: vi.fn(),
      confirm: vi.fn(),
      update,
      archive: vi.fn(),
      remove: vi.fn(),
    });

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
