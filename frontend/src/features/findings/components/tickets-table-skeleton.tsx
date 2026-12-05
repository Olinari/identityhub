import { FINDINGS_PAGE_SIZE } from '@identityhub/contract';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { SORT_LABELS } from '../findings-view';

export function TicketsTableSkeleton({ rows = Math.min(5, FINDINGS_PAGE_SIZE) }: { rows?: number }) {
  return (
    <div role="status">
      <span className="sr-only">Loading tickets…</span>
      <Table className="min-w-[44rem]" aria-hidden="true">
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>{SORT_LABELS.severity}</TableHead>
            <TableHead className="w-full">Title</TableHead>
            <TableHead>{SORT_LABELS.created}</TableHead>
            <TableHead>{SORT_LABELS.status}</TableHead>
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {Array.from({ length: rows }, (_, row) => (
            <TableRow key={row} className="hover:bg-transparent">
              <TableCell>
                <Skeleton className="h-5 w-16 rounded-full" />
              </TableCell>
              <TableCell className="min-w-56">
                <Skeleton className="h-4 w-4/5" />
                <Skeleton className="mt-1.5 h-3 w-16" />
              </TableCell>
              <TableCell>
                <Skeleton className="h-4 w-24" />
              </TableCell>
              <TableCell>
                <Skeleton className="h-5 w-20 rounded-full" />
              </TableCell>
              <TableCell>
                <Skeleton className="h-4 w-24" />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
