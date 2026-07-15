import Link from 'next/link';

import styles from './settings.module.css';

const sections = [
  { id: 'providers', href: '/settings', label: 'Providers' },
  { id: 'privacy', href: '/settings/privacy', label: 'Privacy' },
  { id: 'workspace', href: '/settings/workspace', label: 'Workspace & approvals' },
  { id: 'portability', href: '/settings/portability', label: 'Portability & support' },
] as const;

export function SettingsSectionNav({
  current,
}: {
  current: (typeof sections)[number]['id'];
}) {
  return (
    <nav aria-label="Settings" className={styles.sectionNav}>
      {sections.map((section) => (
        <Link
          aria-current={section.id === current ? 'page' : undefined}
          data-current={section.id === current || undefined}
          href={section.href}
          key={section.id}
        >
          {section.label}
        </Link>
      ))}
    </nav>
  );
}
