import { Skeleton } from '@/components/ui/skeleton';

export function FullPageLoader() {
  return (
    <div className="flex min-h-screen items-center justify-center" role="status">
      <span className="sr-only">Loading IdentityHub…</span>
      <Skeleton className="h-10 w-40" />
    </div>
  );
}
