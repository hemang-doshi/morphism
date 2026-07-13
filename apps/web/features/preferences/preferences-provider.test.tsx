// @vitest-environment jsdom

import { act, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DENSITY_STORAGE_KEY, THEME_STORAGE_KEY } from './preferences';
import { PreferencesProvider, usePreferences } from './preferences-provider';

function PreferenceProbe() {
  const { density, theme } = usePreferences();
  return <span>{`${theme}:${density}`}</span>;
}

describe('PreferencesProvider', () => {
  beforeEach(() => {
    window.matchMedia = vi.fn().mockReturnValue({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
  });

  it('hydrates prepainted preferences without overwriting them with defaults', async () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    window.localStorage.setItem(DENSITY_STORAGE_KEY, 'compact');
    document.documentElement.dataset.themePreference = 'dark';
    document.documentElement.dataset.theme = 'dark';
    document.documentElement.dataset.density = 'compact';
    const setItem = vi.spyOn(window.localStorage, 'setItem');

    render(
      <PreferencesProvider>
        <PreferenceProbe />
      </PreferencesProvider>,
    );

    expect(await screen.findByText('dark:compact')).toBeInTheDocument();
    expect(setItem).not.toHaveBeenCalledWith(THEME_STORAGE_KEY, 'system');
    expect(setItem).not.toHaveBeenCalledWith(DENSITY_STORAGE_KEY, 'comfortable');
  });

  it('tracks system color-scheme changes when the theme preference is system', async () => {
    let onChange: (() => void) | undefined;
    const media = {
      matches: false,
      addEventListener: vi.fn((_event: string, listener: () => void) => {
        onChange = listener;
      }),
      removeEventListener: vi.fn(),
    };
    window.matchMedia = vi.fn().mockReturnValue(media);
    document.documentElement.dataset.themePreference = 'system';
    document.documentElement.dataset.theme = 'light';
    document.documentElement.dataset.density = 'comfortable';

    render(
      <PreferencesProvider>
        <PreferenceProbe />
      </PreferencesProvider>,
    );
    expect(await screen.findByText('system:comfortable')).toBeInTheDocument();

    media.matches = true;
    act(() => onChange?.());
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement.classList).toContain('dark');
  });

  it('keeps in-memory preferences usable when browser storage is denied', async () => {
    const denied = new DOMException('Storage denied', 'SecurityError');
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw denied;
    });
    document.documentElement.dataset.themePreference = 'dark';
    document.documentElement.dataset.theme = 'dark';
    document.documentElement.dataset.density = 'compact';

    expect(() =>
      render(
        <PreferencesProvider>
          <PreferenceProbe />
        </PreferencesProvider>,
      ),
    ).not.toThrow();
    expect(await screen.findByText('dark:compact')).toBeInTheDocument();
  });
});
