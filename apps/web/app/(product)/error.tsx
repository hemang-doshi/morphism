'use client';

import { Button } from '@/components/ui/button';

export default function ProductFlowError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="mx-auto grid min-h-dvh w-full max-w-2xl place-content-center gap-4 p-6 text-center">
      <p className="text-sm font-semibold text-destructive-foreground">Creation flow error</p>
      <h1 className="text-2xl font-semibold tracking-tight">Your saved progress is still available.</h1>
      <p className="text-sm text-muted-foreground">
        Retry this step. If the local API remains unavailable, return to Integrations and resume later.
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button onClick={reset}>Retry step</Button>
        <Button asChild variant="outline"><a href="/integrations">Open Integrations</a></Button>
      </div>
    </main>
  );
}
