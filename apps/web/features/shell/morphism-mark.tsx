import { cn } from '@/lib/utils';

export function MorphismMark({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={cn('morphism-mark', className)}
      viewBox="0 0 28 28"
      fill="none"
    >
      <path d="M3 6.5h7.5v5H3z" fill="currentColor" opacity=".72" />
      <path d="M17.5 16.5H25v5h-7.5z" fill="currentColor" opacity=".72" />
      <path
        d="M10.5 9h2.25c3.45 0 2.05 10 5.5 10h.25"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path d="M11.5 11.25 14 14l-2.5 2.75L9 14z" fill="var(--compiler-cyan)" />
    </svg>
  );
}
