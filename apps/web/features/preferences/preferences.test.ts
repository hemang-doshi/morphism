// @vitest-environment jsdom
// @vitest-environment-options { "url": "http://localhost/" }

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  DENSITY_STORAGE_KEY,
  THEME_STORAGE_KEY,
  applyPreferences,
  createPreferenceInitScript,
  normalizeDensity,
  normalizeTheme,
} from './preferences';

describe('preferences', () => {
  beforeEach(() => {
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
  });

  afterEach(() => {
    window.localStorage.clear();
    document.documentElement.className = '';
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.removeAttribute('data-theme-preference');
    document.documentElement.removeAttribute('data-density');
    document.documentElement.style.colorScheme = '';
    vi.unstubAllGlobals();
  });

  it('normalizes persisted preferences without accepting arbitrary values', () => {
    expect(normalizeTheme('dark')).toBe('dark');
    expect(normalizeTheme('sepia')).toBe('system');
    expect(normalizeDensity('compact')).toBe('compact');
    expect(normalizeDensity('dense')).toBe('comfortable');
  });

  it('applies a resolved system theme and density to the document root', () => {
    applyPreferences(document.documentElement, 'system', 'compact', true);

    expect(document.documentElement.dataset.themePreference).toBe('system');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement.dataset.density).toBe('compact');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.style.colorScheme).toBe('dark');
  });

  it('prepaints persisted preferences before React hydrates', () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    window.localStorage.setItem(DENSITY_STORAGE_KEY, 'compact');
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false })));

    window.eval(createPreferenceInitScript());

    expect(document.documentElement.dataset.themePreference).toBe('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement.dataset.density).toBe('compact');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });
});
