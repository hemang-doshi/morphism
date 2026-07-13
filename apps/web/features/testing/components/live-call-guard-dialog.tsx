'use client';

import type { ExternalCallPreview } from '@morphism/domain';
import { AlertOctagon, ShieldCheck } from 'lucide-react';
import { useState } from 'react';

import styles from './testing.module.css';

export function LiveCallGuardDialog({
  integrationName,
  preview,
  onConfirm,
  onCancel,
}: {
  integrationName: string;
  preview: ExternalCallPreview;
  onConfirm: (confirmationToken: string) => void;
  onCancel: () => void;
}) {
  const production = preview.environment === 'production';
  const [confirmation, setConfirmation] = useState('');
  const allowed = !production || confirmation === integrationName;
  return (
    <section className={styles.liveDialog} role="dialog" aria-modal="true" aria-labelledby="live-call-title" data-environment={preview.environment}>
      <header>{production ? <AlertOctagon aria-hidden="true" /> : <ShieldCheck aria-hidden="true" />}<div><p>{production ? 'Production changes real data' : 'Explicit live request'}</p><h2 id="live-call-title">Confirm {preview.environment} verification</h2></div></header>
      <dl>
        <div><dt>Environment</dt><dd>{preview.environment}</dd></div>
        <div><dt>Method</dt><dd><code>{preview.method}</code></dd></div>
        <div><dt>Endpoint</dt><dd>{preview.endpoint}</dd></div>
        <div><dt>Credential</dt><dd>{preview.credentialLabel} · {preview.credentialStorage}</dd></div>
        <div><dt>Payload</dt><dd><code>{JSON.stringify(preview.payload)}</code></dd></div>
        <div><dt>Side effect</dt><dd>{preview.sideEffect}</dd></div>
      </dl>
      {production ? <label>Type Integration name to confirm<input value={confirmation} onChange={(event) => setConfirmation(event.target.value)} autoComplete="off" /></label> : null}
      <footer><button type="button" onClick={onCancel}>Cancel live request</button><button type="button" disabled={!allowed} onClick={() => onConfirm(preview.confirmationToken)}>Send {preview.environment} request</button></footer>
    </section>
  );
}
