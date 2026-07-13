'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

import styles from './workspace.module.css';

const destinations = [
  ['overview', 'Overview'],
  ['decisions', 'Decisions'],
  ['canvas', 'Canvas'],
  ['tests', 'Tests'],
  ['context-rules', 'Context & Rules'],
  ['versions', 'Versions'],
  ['export', 'Export'],
] as const;

export function IntegrationLocalNav({ integrationId }: { integrationId: string }) {
  const pathname = usePathname();
  const base = `/integrations/${encodeURIComponent(integrationId)}`;

  return (
    <nav aria-label="Integration" className={styles.localNav}>
      <div className={styles.localNavScroll}>
        {destinations.map(([slug, label]) => {
          const href = `${base}/${slug}`;
          const current = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              aria-current={current ? 'page' : undefined}
              className={styles.localNavLink}
              data-current={current || undefined}
              href={href}
              key={slug}
            >
              {label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
