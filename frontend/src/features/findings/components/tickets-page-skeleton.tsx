import { Skeleton } from '@/components/ui/skeleton';

export function TicketsPageSkeleton() {
  return (
    <div className="flex flex-col gap-6" role="status">
      <span className="sr-only">Loading…</span>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Skeleton className="h-14 w-full sm:max-w-md" />
        <Skeleton className="h-9 w-36" />
      </div>
      <Skeleton className="h-96" />
    </div>
  );
}
