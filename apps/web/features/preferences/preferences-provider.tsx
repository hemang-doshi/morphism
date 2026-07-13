'use client';

import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

import {
  applyPreferences,
  DENSITY_STORAGE_KEY,
  type DensityPreference,
  normalizeDensity,
  normalizeTheme,
  THEME_STORAGE_KEY,
  type ThemePreference,
} from './preferences';

interface PreferencesContextValue {
  theme: ThemePreference;
  density: DensityPreference;
  setTheme: (theme: ThemePreference) => void;
  setDensity: (density: DensityPreference) => void;
}

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<ThemePreference>('system');
  const [density, setDensity] = useState<DensityPreference>('comfortable');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    setTheme(normalizeTheme(root.dataset.themePreference));
    setDensity(normalizeDensity(root.dataset.density));
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;

    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const sync = () => applyPreferences(document.documentElement, theme, density, media.matches);

    sync();
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
      window.localStorage.setItem(DENSITY_STORAGE_KEY, density);
    } catch {
      // Storage can be denied in hardened/private browser contexts. The applied
      // in-memory preference remains valid for the current session.
    }
    if (typeof media.addEventListener === 'function') {
      media.addEventListener('change', sync);
      return () => media.removeEventListener('change', sync);
    }
    media.addListener?.(sync);
    return () => media.removeListener?.(sync);
  }, [density, ready, theme]);

  const value = useMemo(
    () => ({ theme, density, setTheme, setDensity }),
    [density, theme],
  );

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function usePreferences() {
  const preferences = useContext(PreferencesContext);
  if (!preferences) {
    throw new Error('usePreferences must be used within PreferencesProvider');
  }
  return preferences;
}
