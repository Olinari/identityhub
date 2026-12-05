import { Skeleton } from '@/components/ui/skeleton';

export function ProjectResultsSkeleton() {
  return (
    <div className="flex flex-col gap-2 p-2" role="status">
      <span className="sr-only">Loading projects…</span>
      <Skeleton className="h-7 w-full" />
      <Skeleton className="h-7 w-5/6" />
      <Skeleton className="h-7 w-4/6" />
    </div>
  );
}
