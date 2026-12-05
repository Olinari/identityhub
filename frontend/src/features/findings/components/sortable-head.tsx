import type { FindingSortField, SortOrder } from '@identityhub/contract';
import { ChevronsUpDown } from 'lucide-react';
import { TableHead } from '@/components/ui/table';
import { cn } from '@/lib/cn';
import { SORT_LABELS } from '../findings-view';
import { SortArrow } from './sort-arrow';

export interface SortableHeadProps {
  field: FindingSortField;
  sort: FindingSortField;
  order: SortOrder;
  onSort: (field: FindingSortField) => void;
  disabled: boolean;
}

export function SortableHead({ field, sort, order, onSort, disabled }: SortableHeadProps) {
  const active = sort === field;
  return (
    <TableHead aria-sort={active ? (order === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button
        type="button"
        onClick={() => onSort(field)}
        disabled={disabled}
        className={cn(
          '-mx-2 inline-flex items-center gap-1 rounded-sm px-2 py-1 hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-60',
          active && 'text-foreground',
        )}
      >
        {SORT_LABELS[field]}
        {active ? (
          <SortArrow ascending={order === 'asc'} />
        ) : (
          <ChevronsUpDown className="size-3.5 opacity-50" aria-hidden="true" />
        )}
      </button>
    </TableHead>
  );
}
