import { Skeleton } from '@/components/ui/skeleton';

export default function ProductFlowLoading() {
  return (
    <main className="mx-auto grid min-h-dvh w-full max-w-3xl place-content-center gap-4 p-6" aria-busy="true">
      <span className="sr-only" role="status">Restoring Integration creation progress</span>
      <Skeleton className="h-4 w-40" />
      <Skeleton className="h-12 w-[32rem] max-w-full" />
      <Skeleton className="h-56 w-full" />
    </main>
  );
}
