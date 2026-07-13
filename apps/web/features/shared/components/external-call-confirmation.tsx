'use client';

import type { ExternalCallPreview } from '@morphism/domain';
import { Server, ShieldCheck } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export function ExternalCallConfirmation({
  preview,
  confirmLabel,
  pending = false,
  onConfirm,
  onCancel,
}: {
  preview: ExternalCallPreview;
  confirmLabel: string;
  pending?: boolean;
  onConfirm: (confirmationToken: string) => void;
  onCancel: () => void;
}) {
  return (
    <Dialog open onOpenChange={(open) => { if (!open && !pending) onCancel(); }}>
      <DialogContent
        className="max-h-[calc(100dvh-2rem)] max-w-2xl overflow-y-auto"
        showCloseButton={false}
      >
        <DialogHeader>
          <div className="mb-1 flex size-10 items-center justify-center rounded-lg bg-[var(--compiler-subtle)] text-[var(--compiler)]">
            <Server aria-hidden="true" className="size-5" />
          </div>
          <DialogTitle>Confirm provider request</DialogTitle>
          <DialogDescription>
            Review exactly what leaves Morphism. Nothing is sent until you confirm this request.
          </DialogDescription>
        </DialogHeader>
        <dl className="grid gap-2 rounded-xl border border-border bg-muted/35 p-4 text-sm sm:grid-cols-2">
          <div className="grid gap-1">
            <dt className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">Environment</dt>
            <dd className="m-0 font-medium capitalize">{preview.environment}</dd>
          </div>
          <div className="grid gap-1">
            <dt className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">Method</dt>
            <dd className="m-0"><code>{preview.method}</code></dd>
          </div>
          <div className="grid gap-1 sm:col-span-2">
            <dt className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">Endpoint</dt>
            <dd className="m-0 break-all">{preview.endpoint}</dd>
          </div>
          <div className="grid gap-1 sm:col-span-2">
            <dt className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">Payload</dt>
            <dd className="m-0 overflow-x-auto rounded-md bg-background p-3 font-mono text-xs">
              {JSON.stringify(preview.payload, null, 2)}
            </dd>
          </div>
          <div className="grid gap-1 sm:col-span-2">
            <dt className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">Credential</dt>
            <dd className="m-0">{preview.credentialLabel} · {preview.credentialStorage}</dd>
          </div>
          <div className="grid gap-1 sm:col-span-2">
            <dt className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">Side effect</dt>
            <dd className="m-0">{preview.sideEffect}</dd>
          </div>
        </dl>
        <p className="m-0 flex items-start gap-2 text-xs leading-5 text-muted-foreground">
          <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[var(--compiler)]" />
          This short-lived confirmation is bound to the Integration, provider configuration, and displayed payload.
        </p>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={pending} onClick={onCancel}>
            Cancel provider request
          </Button>
          <Button
            type="button"
            disabled={pending}
            onClick={() => onConfirm(preview.confirmationToken)}
          >
            {pending ? 'Sending securely…' : confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
