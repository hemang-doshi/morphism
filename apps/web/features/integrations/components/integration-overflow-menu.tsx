'use client';

import Link from 'next/link';
import { Archive, Ellipsis, ExternalLink } from 'lucide-react';
import { useState } from 'react';

import styles from './integration-library.module.css';

export function IntegrationOverflowMenu({ integrationId }: { integrationId: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={styles.overflow}>
      <button
        type="button"
        aria-label="More integration actions"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <Ellipsis aria-hidden="true" size={17} />
      </button>
      {open ? (
        <div className={styles.menu} role="menu">
          <Link role="menuitem" href={`/integrations/${encodeURIComponent(integrationId)}/overview`}>
            <ExternalLink aria-hidden="true" size={14} /> Open overview
          </Link>
          <button type="button" role="menuitem">
            <Archive aria-hidden="true" size={14} /> Archive integration
          </button>
        </div>
      ) : null}
    </div>
  );
}
