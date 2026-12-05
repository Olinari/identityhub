import { Skeleton } from '@/components/ui/skeleton';

export function ApiKeyListSkeleton() {
  return (
    <div className="flex flex-col divide-y" role="status">
      <span className="sr-only">Loading API keys…</span>
      {[0, 1].map((row) => (
        <div key={row} className="flex flex-col gap-2 py-3">
          <Skeleton className="h-4 w-48" />
          <Skeleton className="h-3 w-80 max-w-full" />
        </div>
      ))}
    </div>
  );
}
