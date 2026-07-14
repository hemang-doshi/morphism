'use client';

import Link from 'next/link';
import { Archive, ArchiveRestore, Ellipsis, ExternalLink } from 'lucide-react';
import { useState } from 'react';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

import styles from './integration-library.module.css';

export function IntegrationOverflowMenu({
  archived,
  integrationId,
  onArchive,
}: {
  archived: boolean;
  integrationId: string;
  onArchive?: (integrationId: string, archived: boolean) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const ArchiveIcon = archived ? ArchiveRestore : Archive;

  async function changeArchiveState() {
    if (!onArchive || busy) return;
    setBusy(true);
    setError('');
    try {
      await onArchive(integrationId, !archived);
      setOpen(false);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Integration status could not be changed.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={styles.overflow}>
      <DropdownMenu open={open} onOpenChange={setOpen}>
        <DropdownMenuTrigger asChild>
          <button type="button" aria-label="More integration actions">
            <Ellipsis aria-hidden="true" size={17} />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className={styles.menu}>
          <DropdownMenuItem asChild>
            <Link href={`/integrations/${encodeURIComponent(integrationId)}/overview`}>
              <ExternalLink aria-hidden="true" size={14} /> Open overview
            </Link>
          </DropdownMenuItem>
          {onArchive ? (
            <DropdownMenuItem
              disabled={busy}
              onSelect={(event) => {
                event.preventDefault();
                void changeArchiveState();
              }}
            >
              <ArchiveIcon aria-hidden="true" size={14} /> {archived ? 'Restore integration' : 'Archive integration'}
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      {error ? <span role="alert" className="sr-only">{error}</span> : null}
    </div>
  );
}
