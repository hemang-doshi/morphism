'use client';

import type { ExternalCallPreview } from '@morphism/domain';
import { AlertOctagon, ShieldCheck } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

import styles from './testing.module.css';

export function LiveCallGuardDialog({
  integrationName,
  preview,
  pending = false,
  onConfirm,
  onCancel,
}: {
  integrationName: string;
  preview: ExternalCallPreview;
  pending?: boolean;
  onConfirm: (confirmationToken: string) => void;
  onCancel: () => void;
}) {
  const production = preview.environment === 'production';
  const [confirmation, setConfirmation] = useState('');
  const allowed = !production || confirmation === integrationName;
  return (
    <Dialog open onOpenChange={(open) => { if (!open && !pending) onCancel(); }}>
      <DialogContent
        className={styles.liveDialog}
        data-environment={preview.environment}
        showCloseButton={false}
      >
        <DialogHeader>
          <div className={styles.liveDialogHeading}>
            {production ? <AlertOctagon aria-hidden="true" /> : <ShieldCheck aria-hidden="true" />}
            <div>
              <p>{production ? 'Production changes real data' : 'Explicit live request'}</p>
              <DialogTitle>Confirm {preview.environment} verification</DialogTitle>
            </div>
          </div>
          <DialogDescription>
            Review the exact environment, endpoint, payload, credential, and side effect before anything is sent.
          </DialogDescription>
        </DialogHeader>
        <dl>
          <div><dt>Environment</dt><dd>{preview.environment}</dd></div>
          <div><dt>Method</dt><dd><code>{preview.method}</code></dd></div>
          <div><dt>Endpoint</dt><dd>{preview.endpoint}</dd></div>
          <div><dt>Credential</dt><dd>{preview.credentialLabel} · {preview.credentialStorage}</dd></div>
          <div><dt>Payload</dt><dd><code>{JSON.stringify(preview.payload)}</code></dd></div>
          <div><dt>Side effect</dt><dd>{preview.sideEffect}</dd></div>
        </dl>
        {production ? (
          <label>
            Type Integration name to confirm
            <input
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
              autoComplete="off"
            />
          </label>
        ) : null}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={pending} onClick={onCancel}>
            Cancel live request
          </Button>
          <Button
            type="button"
            disabled={!allowed || pending}
            onClick={() => onConfirm(preview.confirmationToken)}
          >
            {pending ? 'Sending request…' : `Send ${preview.environment} request`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
