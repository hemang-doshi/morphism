// @vitest-environment jsdom
// @vitest-environment-options { "url": "http://localhost/" }

import '@testing-library/jest-dom/vitest';

import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PreferencesProvider } from '@/features/preferences/preferences-provider';
import { TooltipProvider } from '@/components/ui/tooltip';

import { ProductShell } from './product-shell';

let pathname = '/activity';

vi.mock('next/navigation', () => ({
  usePathname: () => pathname,
}));

function Wrapper({ children }: { children: ReactNode }) {
  return (
    <PreferencesProvider>
      <TooltipProvider>{children}</TooltipProvider>
    </PreferencesProvider>
  );
}

describe('ProductShell', () => {
  beforeEach(() => {
    pathname = '/activity';
    const values = new Map<string, string>();
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      value: {
        clear: () => values.clear(),
        getItem: (key: string) => values.get(key) ?? null,
        key: (index: number) => [...values.keys()][index] ?? null,
        get length() {
          return values.size;
        },
        removeItem: (key: string) => values.delete(key),
        setItem: (key: string, value: string) => values.set(key, value),
      } satisfies Storage,
    });
    window.matchMedia = vi.fn().mockReturnValue({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
    vi.stubGlobal(
      'ResizeObserver',
      class ResizeObserver {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('renders the exact primary navigation and marks the current destination', () => {
    render(<ProductShell><p>Activity content</p></ProductShell>, { wrapper: Wrapper });

    const navigation = screen.getByRole('navigation', { name: 'Primary' });
    expect(within(navigation).getAllByRole('link').map((link) => link.textContent?.trim())).toEqual([
      'Integrations',
      'Connections',
      'Activity',
      'Settings',
    ]);
    expect(within(navigation).getByRole('link', { name: 'Activity' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main-content');
    expect(screen.getByRole('link', { name: 'Skip to content' })).toHaveAttribute(
      'href',
      '#main-content',
    );
    expect(screen.getByText('Local workspace')).toBeInTheDocument();
  });

  it('opens mobile navigation and restores focus to its trigger when closed', async () => {
    const user = userEvent.setup();
    render(<ProductShell><p>Activity content</p></ProductShell>, { wrapper: Wrapper });
    const trigger = screen.getByRole('button', { name: 'Open navigation' });

    await user.click(trigger);
    const dialog = screen.getByRole('dialog', { name: 'Morphism navigation' });
    expect(within(dialog).getByRole('link', { name: 'Integrations' })).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Close navigation' }));
    expect(trigger).toHaveFocus();
  });

  it('keeps one Escape available to dismiss expanded mobile navigation', async () => {
    const user = userEvent.setup();
    render(<ProductShell><p>Activity content</p></ProductShell>, { wrapper: Wrapper });
    const trigger = screen.getByRole('button', { name: 'Open navigation' });

    await user.click(trigger);
    const dialog = screen.getByRole('dialog', { name: 'Morphism navigation' });
    await user.hover(within(dialog).getByRole('button', { name: /Theme:/ }));

    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Morphism navigation' })).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it('persists a collapsed desktop navigation without hiding link names', async () => {
    const user = userEvent.setup();
    render(<ProductShell><p>Activity content</p></ProductShell>, { wrapper: Wrapper });

    await user.click(screen.getByRole('button', { name: 'Collapse navigation' }));

    expect(screen.getByTestId('desktop-navigation')).toHaveAttribute('data-collapsed', 'true');
    expect(window.localStorage.getItem('morphism-navigation-collapsed')).toBe('true');
    const integrationsLink = within(
      screen.getByRole('navigation', { name: 'Primary' }),
    ).getByRole('link', {
        name: 'Integrations',
      });
    expect(integrationsLink).toBeInTheDocument();
    await user.hover(integrationsLink);
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Integrations');
  });

  it('keeps navigation usable when browser storage is denied', async () => {
    const deniedStorage = {
      clear: () => undefined,
      getItem: () => {
        throw new DOMException('Storage denied', 'SecurityError');
      },
      key: () => null,
      length: 0,
      removeItem: () => undefined,
      setItem: () => {
        throw new DOMException('Storage denied', 'SecurityError');
      },
    } satisfies Storage;
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      value: deniedStorage,
    });
    const user = userEvent.setup();

    expect(() =>
      render(<ProductShell><p>Activity content</p></ProductShell>, { wrapper: Wrapper }),
    ).not.toThrow();
    await user.click(screen.getByRole('button', { name: 'Collapse navigation' }));
    expect(screen.getByTestId('desktop-navigation')).toHaveAttribute('data-collapsed', 'true');
  });
});
