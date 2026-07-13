import { Activity, Boxes, PlugZap, Settings } from 'lucide-react';
import Link from 'next/link';

import { cn } from '@/lib/utils';

export const primaryDestinations = [
  { href: '/integrations', label: 'Integrations', icon: Boxes },
  { href: '/connections', label: 'Connections', icon: PlugZap },
  { href: '/activity', label: 'Activity', icon: Activity },
  { href: '/settings', label: 'Settings', icon: Settings },
] as const;

function destinationIsCurrent(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function PrimaryNavigation({
  pathname,
  collapsed = false,
  label = 'Primary',
  onNavigate,
}: {
  pathname: string;
  collapsed?: boolean;
  label?: string;
  onNavigate?: () => void;
}) {
  return (
    <nav aria-label={label} className="product-navigation">
      {primaryDestinations.map(({ href, icon: Icon, label: destinationLabel }) => {
        const current = destinationIsCurrent(pathname, href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={current ? 'page' : undefined}
            aria-label={collapsed ? destinationLabel : undefined}
            className={cn('product-navigation__link', current && 'is-current')}
            {...(onNavigate ? { onClick: onNavigate } : {})}
          >
            <Icon aria-hidden="true" />
            <span>{destinationLabel}</span>
          </Link>
        );
      })}
    </nav>
  );
}
