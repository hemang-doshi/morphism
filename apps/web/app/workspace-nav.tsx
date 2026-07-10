'use client';

import { ThemeToggle } from './theme-toggle';

export function WorkspaceNav({
  active = 'projects',
}: {
  active?: 'projects' | 'executions' | 'audit' | 'privacy' | 'settings';
}) {
  return (
    <aside className="sidebar">
      <a className="brand" href="/">
        <span className="brand-mark">
          <i />
          <i />
          <i />
        </span>
        <span>Morphism</span>
      </a>
      <nav aria-label="Workspace">
        <a className={active === 'projects' ? 'active' : ''} href="/dashboard">
          <span>⌂</span> Projects
        </a>
        <a className={active === 'executions' ? 'active' : ''} href="/executions">
          <span>⌘</span> Executions
        </a>
        <a className={active === 'audit' ? 'active' : ''} href="/audit">
          <span>◇</span> Audit
        </a>
      </nav>
      <div className="sidebar-bottom">
        <ThemeToggle />
        <a className={active === 'privacy' ? 'active' : ''} href="/privacy">
          <span>◉</span> Privacy console
        </a>
        <a className={active === 'settings' ? 'active' : ''} href="/settings">
          <span>⚙</span> Settings
        </a>
        <span className="local-badge">
          <i /> Local mode · offline ready
        </span>
      </div>
    </aside>
  );
}
