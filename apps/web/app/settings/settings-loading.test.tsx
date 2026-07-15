// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest';

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { api } from '../lib/api';
import PrivacyConsole from '../privacy/page';
import ProviderSettings from './page';
import TeamSettings from './team/page';

vi.mock('../lib/api', () => ({ api: vi.fn() }));
vi.mock('@/features/shell/product-providers', () => ({
  ProductProviders: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock('@/features/shell/product-shell', () => ({
  ProductShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/features/settings/settings-section-nav', () => ({
  SettingsSectionNav: () => <nav aria-label="Settings" />,
}));

const mockedApi = vi.mocked(api);

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, reject, resolve };
}

describe('settings loading truthfulness', () => {
  beforeEach(() => {
    mockedApi.mockReset();
  });

  it('does not present provider or security defaults as loaded facts', async () => {
    const providers = deferred<unknown>();
    const security = deferred<unknown>();
    mockedApi.mockImplementation((path) => {
      if (path === '/api/v1/ai/providers') return providers.promise as never;
      if (path === '/api/v1/security/status') return security.promise as never;
      throw new Error(`Unexpected request: ${path}`);
    });

    render(<ProviderSettings />);

    expect(screen.getByRole('status')).toHaveTextContent('Loading provider settings');
    expect(screen.queryByText('Ephemeral key mode')).not.toBeInTheDocument();
    expect(screen.queryByText('No provider configured')).not.toBeInTheDocument();

    providers.resolve([]);
    security.resolve({ mode: 'ephemeral', retentionAvailable: false });

    expect(await screen.findByText('Ephemeral key mode')).toBeInTheDocument();
    expect(screen.getByText('No provider configured')).toBeInTheDocument();
  });

  it('shows a retryable provider-settings error without fallback security claims', async () => {
    const user = userEvent.setup();
    mockedApi
      .mockRejectedValueOnce(new Error('Local provider API unavailable.'))
      .mockRejectedValueOnce(new Error('Local provider API unavailable.'))
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce({ mode: 'ephemeral', retentionAvailable: false });

    render(<ProviderSettings />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Local provider API unavailable.');
    expect(screen.queryByText('Ephemeral key mode')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Retry loading settings' }));
    expect(await screen.findByText('Ephemeral key mode')).toBeInTheDocument();
  });

  it('does not report an empty privacy ledger before its three requests resolve', async () => {
    const history = deferred<unknown>();
    const providers = deferred<unknown>();
    const security = deferred<unknown>();
    mockedApi.mockImplementation((path) => {
      if (path === '/api/v1/ai/calls') return history.promise as never;
      if (path === '/api/v1/ai/providers') return providers.promise as never;
      if (path === '/api/v1/security/status') return security.promise as never;
      throw new Error(`Unexpected request: ${path}`);
    });

    render(<PrivacyConsole />);

    expect(screen.getByRole('status')).toHaveTextContent('Loading privacy settings');
    expect(screen.queryByText(/No external AI calls recorded/i)).not.toBeInTheDocument();
    expect(screen.queryByText('ephemeral')).not.toBeInTheDocument();

    history.resolve([]);
    providers.resolve([]);
    security.resolve({
      mode: 'ephemeral',
      retentionAvailable: false,
      rawPersistenceDefault: false,
    });

    expect(await screen.findByText(/No external AI calls recorded/i)).toBeInTheDocument();
    expect(screen.getByText('ephemeral')).toBeInTheDocument();
  });

  it('keeps privacy facts hidden after an error and recovers through an explicit retry', async () => {
    const user = userEvent.setup();
    let failing = true;
    mockedApi.mockImplementation((path) => {
      if (failing) return Promise.reject(new Error('Privacy API unavailable.')) as never;
      if (path === '/api/v1/ai/calls') return Promise.resolve([]) as never;
      if (path === '/api/v1/ai/providers') return Promise.resolve([]) as never;
      if (path === '/api/v1/security/status') {
        return Promise.resolve({
          mode: 'ephemeral',
          retentionAvailable: false,
          rawPersistenceDefault: false,
        }) as never;
      }
      throw new Error(`Unexpected request: ${path}`);
    });

    render(<PrivacyConsole />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Privacy API unavailable.');
    expect(screen.queryByText(/No external AI calls recorded/i)).not.toBeInTheDocument();
    expect(screen.queryByText('ephemeral')).not.toBeInTheDocument();

    failing = false;
    await user.click(screen.getByRole('button', { name: 'Retry loading privacy settings' }));

    expect(await screen.findByText(/No external AI calls recorded/i)).toBeInTheDocument();
    expect(screen.getByText('ephemeral')).toBeInTheDocument();
  });

  it('keeps workspace settings in an explicit retryable error state', async () => {
    const user = userEvent.setup();
    mockedApi
      .mockRejectedValueOnce(new Error('Workspace policy unavailable.'))
      .mockResolvedValueOnce({
        workspace: { name: 'Morphism', mode: 'personal', policy: { approval: 'self' } },
        members: [],
      });

    render(<TeamSettings />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Workspace policy unavailable.');
    expect(screen.queryByRole('heading', { name: 'Workspace policy' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Retry loading workspace settings' }));
    expect(await screen.findByRole('heading', { name: 'Workspace policy' })).toBeInTheDocument();
  });
});
