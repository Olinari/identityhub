import { Button } from '@/components/ui/button';

export interface TicketsPagerProps {
  page: number;
  pageCount: number;
  disabled: boolean;
  onPageChange: (page: number) => void;
}

export function TicketsPager({ page, pageCount, disabled, onPageChange }: TicketsPagerProps) {
  return (
    <nav aria-label="Pages of tickets" className="flex gap-2">
      <Button variant="outline" size="sm" disabled={disabled || page <= 1} onClick={() => onPageChange(Math.min(page - 1, pageCount))}>
        Previous
      </Button>
      <Button variant="outline" size="sm" disabled={disabled || page >= pageCount} onClick={() => onPageChange(page + 1)}>
        Next
      </Button>
    </nav>
  );
}
