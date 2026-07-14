'use client';

import { AlignJustify, MoonStar, Sun, SunMoon } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

import { type ThemePreference } from './preferences';
import { usePreferences } from './preferences-provider';

const nextTheme: Record<ThemePreference, ThemePreference> = {
  system: 'light',
  light: 'dark',
  dark: 'system',
};

function ThemeIcon({ theme }: { theme: ThemePreference }) {
  if (theme === 'light') return <Sun aria-hidden="true" />;
  if (theme === 'dark') return <MoonStar aria-hidden="true" />;
  return <SunMoon aria-hidden="true" />;
}

export function PreferencesControls({ collapsed = false }: { collapsed?: boolean }) {
  const { density, setDensity, setTheme, theme } = usePreferences();
  const themeLabel = theme === 'system' ? 'System' : theme === 'light' ? 'Light' : 'Dark';
  const densityLabel = density === 'compact' ? 'Compact' : 'Comfortable';
  const themeControl = (
    <Button
      type="button"
      variant="ghost"
      size={collapsed ? 'icon' : 'default'}
      className="preference-controls__button"
      aria-label={`Theme: ${themeLabel}. Change theme`}
      onClick={() => setTheme(nextTheme[theme])}
    >
      <ThemeIcon theme={theme} />
      {collapsed ? null : <span>{themeLabel} theme</span>}
    </Button>
  );
  const densityControl = (
    <Button
      type="button"
      variant="ghost"
      size={collapsed ? 'icon' : 'default'}
      className="preference-controls__button"
      aria-label={`Density: ${densityLabel}. Change density`}
      onClick={() => setDensity(density === 'compact' ? 'comfortable' : 'compact')}
    >
      <AlignJustify aria-hidden="true" />
      {collapsed ? null : <span>{densityLabel} density</span>}
    </Button>
  );

  return (
    <div className="preference-controls" data-collapsed={collapsed ? 'true' : 'false'}>
      {collapsed ? (
        <Tooltip>
          <TooltipTrigger asChild>{themeControl}</TooltipTrigger>
          <TooltipContent side="right">Theme: {themeLabel}</TooltipContent>
        </Tooltip>
      ) : (
        themeControl
      )}
      {collapsed ? (
        <Tooltip>
          <TooltipTrigger asChild>{densityControl}</TooltipTrigger>
          <TooltipContent side="right">Density: {densityLabel}</TooltipContent>
        </Tooltip>
      ) : (
        densityControl
      )}
    </div>
  );
}
