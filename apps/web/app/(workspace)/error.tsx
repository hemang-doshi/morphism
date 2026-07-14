'use client';

import { Button } from '@/components/ui/button';

export default function WorkspaceError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <section className="mx-auto grid min-h-[60dvh] w-full max-w-2xl place-content-center gap-4 p-6 text-center">
      <p className="text-sm font-semibold text-destructive-foreground">Workspace route error</p>
      <h1 className="text-2xl font-semibold tracking-tight">This view could not be opened.</h1>
      <p className="text-sm text-muted-foreground">
        Your local Integration data is unchanged. Retry the route or return to the Integration library.
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button onClick={reset}>Try again</Button>
        <Button asChild variant="outline"><a href="/integrations">Open Integrations</a></Button>
      </div>
    </section>
  );
}
