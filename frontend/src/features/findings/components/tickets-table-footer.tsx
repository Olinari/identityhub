import type { FindingListResponse } from '@identityhub/contract';
import { pluralize } from '@/lib/format';
import { TicketsPager } from './tickets-pager';

export interface TicketsTableFooterProps {
  list: FindingListResponse;
  sorted: string;
  disabled: boolean;
  onPageChange: (page: number) => void;
}

export function TicketsTableFooter({ list, sorted, disabled, onPageChange }: TicketsTableFooterProps) {
  const { findings, total, page, pageSize } = list;
  const firstRow = (page - 1) * pageSize + 1;
  const lastRow = firstRow + findings.length - 1;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-3 pt-3">
      <p className="text-xs text-muted-foreground">
        {findings.length > 0
          ? `Rows ${firstRow}–${lastRow} of ${total}`
          : `No rows on page ${page} (${total} ${pluralize(total, 'ticket')} in all)`}{' '}
        · sorted by {sorted}
      </p>
      {total > pageSize || page > 1 ? (
        <TicketsPager
          page={page}
          pageCount={Math.max(1, Math.ceil(total / pageSize))}
          disabled={disabled}
          onPageChange={onPageChange}
        />
      ) : null}
    </div>
  );
}
