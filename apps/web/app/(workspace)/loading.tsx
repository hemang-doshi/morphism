import { Skeleton } from '@/components/ui/skeleton';

export default function WorkspaceLoading() {
  return (
    <section className="mx-auto grid w-full max-w-6xl gap-4 p-4 sm:p-8" aria-busy="true">
      <span className="sr-only" role="status">Loading Morphism workspace</span>
      <Skeleton className="h-4 w-44" />
      <Skeleton className="h-10 w-96 max-w-full" />
      <Skeleton className="h-48 w-full" />
    </section>
  );
}
