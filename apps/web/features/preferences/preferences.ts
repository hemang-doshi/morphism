export const THEME_STORAGE_KEY = 'morphism-theme';
export const DENSITY_STORAGE_KEY = 'morphism-density';

export type ThemePreference = 'light' | 'dark' | 'system';
export type ResolvedTheme = Exclude<ThemePreference, 'system'>;
export type DensityPreference = 'comfortable' | 'compact';

export function normalizeTheme(value: unknown): ThemePreference {
  return value === 'light' || value === 'dark' || value === 'system' ? value : 'system';
}

export function normalizeDensity(value: unknown): DensityPreference {
  return value === 'compact' || value === 'comfortable' ? value : 'comfortable';
}

export function resolveTheme(theme: ThemePreference, systemPrefersDark: boolean): ResolvedTheme {
  return theme === 'system' ? (systemPrefersDark ? 'dark' : 'light') : theme;
}

export function applyPreferences(
  root: HTMLElement,
  theme: ThemePreference,
  density: DensityPreference,
  systemPrefersDark: boolean,
) {
  const resolvedTheme = resolveTheme(theme, systemPrefersDark);

  root.dataset.themePreference = theme;
  root.dataset.theme = resolvedTheme;
  root.dataset.density = density;
  root.classList.toggle('dark', resolvedTheme === 'dark');
  root.style.colorScheme = resolvedTheme;
}

export function createPreferenceInitScript() {
  return `(() => {
    try {
      const root = document.documentElement;
      const storedTheme = window.localStorage.getItem('${THEME_STORAGE_KEY}');
      const theme = storedTheme === 'light' || storedTheme === 'dark' || storedTheme === 'system'
        ? storedTheme
        : 'system';
      const storedDensity = window.localStorage.getItem('${DENSITY_STORAGE_KEY}');
      const density = storedDensity === 'compact' ? 'compact' : 'comfortable';
      const systemDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      const resolvedTheme = theme === 'system' ? (systemDark ? 'dark' : 'light') : theme;
      root.dataset.themePreference = theme;
      root.dataset.theme = resolvedTheme;
      root.dataset.density = density;
      root.classList.toggle('dark', resolvedTheme === 'dark');
      root.style.colorScheme = resolvedTheme;
    } catch (_) {
      document.documentElement.dataset.themePreference = 'system';
      document.documentElement.dataset.theme = 'light';
      document.documentElement.dataset.density = 'comfortable';
      document.documentElement.style.colorScheme = 'light';
    }
  })();`;
}
