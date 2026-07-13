'use client';

import { Activity, Boxes, PlugZap, Settings } from 'lucide-react';
import Link from 'next/link';

import { MorphismMark } from '@/features/shell/morphism-mark';
import { PreferencesControls } from '@/features/preferences/preferences-controls';
import { PreferencesProvider } from '@/features/preferences/preferences-provider';
import { TooltipProvider } from '@/components/ui/tooltip';

export function WorkspaceNav({
  active = 'projects',
}: {
  active?:
    | 'projects'
    | 'executions'
    | 'audit'
    | 'privacy'
    | 'integrations'
    | 'connections'
    | 'activity'
    | 'settings';
}) {
  const current =
    active === 'projects' || active === 'integrations'
      ? 'integrations'
      : active === 'connections'
        ? 'connections'
        : active === 'executions' || active === 'audit' || active === 'activity'
          ? 'activity'
          : 'settings';

  const destinations = [
    { id: 'integrations', href: '/integrations', label: 'Integrations', icon: Boxes },
    { id: 'connections', href: '/connections', label: 'Connections', icon: PlugZap },
    { id: 'activity', href: '/activity', label: 'Activity', icon: Activity },
    { id: 'settings', href: '/settings', label: 'Settings', icon: Settings },
  ] as const;

  return (
    <aside className="sidebar">
      <Link className="brand" href="/integrations">
        <MorphismMark />
        <span>Morphism</span>
      </Link>
      <nav aria-label="Workspace">
        {destinations.map(({ id, href, icon: Icon, label }) => (
          <Link
            key={id}
            className={current === id ? 'active' : ''}
            href={href}
            aria-current={current === id ? 'page' : undefined}
          >
            <Icon aria-hidden="true" />
            <span>{label}</span>
          </Link>
        ))}
      </nav>
      <div className="sidebar-bottom">
        <PreferencesProvider>
          <TooltipProvider>
            <PreferencesControls />
          </TooltipProvider>
        </PreferencesProvider>
        <span className="local-badge">
          <i /> Local mode · offline ready
        </span>
      </div>
    </aside>
  );
}
