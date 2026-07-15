import { Button } from '@/components/ui/button';

export default function NotFound() {
  return (
    <main className="mx-auto grid min-h-dvh w-full max-w-2xl place-content-center gap-4 p-6 text-center">
      <p className="font-mono text-xs font-semibold uppercase tracking-widest text-compiler">404</p>
      <h1 className="text-3xl font-semibold tracking-tight">This Morphism route does not exist.</h1>
      <p className="text-sm text-muted-foreground">
        Open your Integration library to continue from the current local workspace state.
      </p>
      <Button asChild><a href="/integrations">Open Integrations</a></Button>
    </main>
  );
}
