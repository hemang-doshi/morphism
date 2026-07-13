'use client';

import { Menu, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { PreferencesControls } from '@/features/preferences/preferences-controls';

import { LocalTrustIndicator } from './local-trust-indicator';
import { MorphismMark } from './morphism-mark';
import { PrimaryNavigation } from './navigation';

const NAVIGATION_COLLAPSED_KEY = 'morphism-navigation-collapsed';

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link className="product-brand" href="/integrations" aria-label={compact ? 'Morphism' : undefined}>
      <MorphismMark />
      {compact ? null : <span>Morphism</span>}
    </Link>
  );
}

export function ProductShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    try {
      setCollapsed(window.localStorage.getItem(NAVIGATION_COLLAPSED_KEY) === 'true');
    } catch {
      // Keep the default expanded navigation when browser storage is unavailable.
    }
  }, []);

  function toggleCollapsed() {
    setCollapsed((current) => {
      const next = !current;
      try {
        window.localStorage.setItem(NAVIGATION_COLLAPSED_KEY, String(next));
      } catch {
        // The control still works for this session when persistence is denied.
      }
      return next;
    });
  }

  return (
    <div className="product-shell" data-navigation-collapsed={collapsed ? 'true' : 'false'}>
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>

      <aside
        className="product-sidebar"
        data-collapsed={collapsed ? 'true' : 'false'}
        data-testid="desktop-navigation"
      >
        <div className="product-sidebar__brand-row">
          <Brand compact={collapsed} />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="product-sidebar__collapse"
            aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'}
            onClick={toggleCollapsed}
          >
            {collapsed ? <PanelLeftOpen aria-hidden="true" /> : <PanelLeftClose aria-hidden="true" />}
          </Button>
        </div>
        <PrimaryNavigation pathname={pathname} collapsed={collapsed} />
        <div className="product-sidebar__footer">
          <PreferencesControls collapsed={collapsed} />
          <LocalTrustIndicator compact={collapsed} />
        </div>
      </aside>

      <header className="product-mobile-header">
        <Brand />
        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetTrigger asChild>
            <Button type="button" variant="outline" size="icon" aria-label="Open navigation">
              <Menu aria-hidden="true" />
            </Button>
          </SheetTrigger>
          <SheetContent
            side="left"
            closeLabel="Close navigation"
            aria-describedby="mobile-navigation-description"
          >
            <SheetHeader>
              <SheetTitle>Morphism navigation</SheetTitle>
              <SheetDescription id="mobile-navigation-description">
                Move between your Integrations and workspace controls.
              </SheetDescription>
            </SheetHeader>
            <PrimaryNavigation
              pathname={pathname}
              label="Mobile primary"
              onNavigate={() => setMobileOpen(false)}
            />
            <SheetFooter>
              <PreferencesControls />
              <LocalTrustIndicator />
            </SheetFooter>
          </SheetContent>
        </Sheet>
      </header>

      <main id="main-content" className="product-main" tabIndex={-1}>
        {children}
      </main>
    </div>
  );
}
