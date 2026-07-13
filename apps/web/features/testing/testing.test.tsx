import '@testing-library/jest-dom/vitest';

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ExternalCallPreview } from '@morphism/domain';
import { describe, expect, it, vi } from 'vitest';

import { LiveCallGuardDialog } from './components/live-call-guard-dialog';
import { LiveVerificationPanel } from './components/live-verification-panel';
import { TestReadinessSummary, type SafeTestResult } from './components/test-readiness-summary';

const tests: SafeTestResult[] = [
  { id: 'schema', name: 'Destination schema', group: 'Contract integrity', status: 'passed', blocking: true, detail: 'All required fields are defined.' },
  { id: 'mapping', name: 'Mapping completeness', group: 'Mapping safety', status: 'failed', blocking: true, detail: 'pricing.currency is unmapped.' },
  { id: 'warning', name: 'Identifier uniqueness', group: 'Data quality', status: 'warning', blocking: false, detail: 'One sample identifier repeats.' },
];

const preview: ExternalCallPreview = {
  environment: 'staging',
  method: 'POST',
  endpoint: 'https://staging.example.test/products',
  payload: { sku: '[masked]', title: '[masked]' },
  credentialLabel: 'Staging catalogue · service account',
  credentialStorage: 'encrypted',
  sideEffect: 'Creates one disposable test product in staging.',
  confirmationToken: 'token',
  expiresAt: '2026-07-14T00:02:00.000Z',
};

describe('automatic Tests workspace', () => {
  it('collapses passing groups and opens blocking failures by default', () => {
    render(<TestReadinessSummary tests={tests} stale={false} />);
    expect(screen.getByText('1 blocking failure')).toBeInTheDocument();
    expect(screen.getByText('pricing.currency is unmapped.')).toBeVisible();
    expect(screen.getByText('All required fields are defined.')).not.toBeVisible();
    expect(screen.getByText('One sample identifier repeats.')).toBeVisible();
  });

  it('is honest when no live connector exists', () => {
    render(<LiveVerificationPanel capability={null} />);
    expect(screen.getByText(/No business API connection is configured/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /verify live/i })).not.toBeInTheDocument();
  });

  it('shows the exact staging request before allowing a live call', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    render(<LiveCallGuardDialog integrationName="Supplier catalogue" preview={preview} onConfirm={onConfirm} onCancel={() => undefined} />);
    expect(screen.getByText('staging')).toBeInTheDocument();
    expect(screen.getByText('https://staging.example.test/products')).toBeInTheDocument();
    expect(screen.getByText(/\[masked\]/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Send staging request' }));
    expect(onConfirm).toHaveBeenCalledWith('token');
  });

  it('requires stronger typed confirmation for production and supports cancellation', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(<LiveCallGuardDialog integrationName="Supplier catalogue" preview={{ ...preview, environment: 'production' }} onConfirm={onConfirm} onCancel={onCancel} />);
    expect(screen.getByRole('button', { name: 'Send production request' })).toBeDisabled();
    await user.type(screen.getByLabelText('Type Integration name to confirm'), 'Supplier catalogue');
    expect(screen.getByRole('button', { name: 'Send production request' })).toBeEnabled();
    await user.click(screen.getByRole('button', { name: 'Cancel live request' }));
    expect(onCancel).toHaveBeenCalledOnce();
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
