import type { FindingListResponse, FindingSortField } from '@identityhub/contract';
import { Table, TableBody, TableCaption, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/cn';
import { describeSort } from '../findings-view';
import { SortableHead } from './sortable-head';
import { TicketRow } from './ticket-row';
import { TicketsTableFooter } from './tickets-table-footer';

export interface TicketsTableProps {
  list: FindingListResponse;
  projectKey: string;
  onSort: (field: FindingSortField) => void;
  onPageChange: (page: number) => void;
  dimmed?: boolean;
  disabled?: boolean;
}

export function TicketsTable({ list, projectKey, onSort, onPageChange, dimmed = false, disabled = false }: TicketsTableProps) {
  const sorted = describeSort(list.sort, list.order);
  const sortProps = { sort: list.sort, order: list.order, onSort, disabled };

  return (
    <div className={cn('transition-opacity', dimmed && 'opacity-60')}>
      <Table className="min-w-[44rem]">
        <TableCaption className="sr-only">
          Tickets created from IdentityHub in {projectKey}, sorted by {sorted}
        </TableCaption>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <SortableHead field="severity" {...sortProps} />
            <TableHead className="w-full">Title</TableHead>
            <SortableHead field="created" {...sortProps} />
            <SortableHead field="status" {...sortProps} />
            <TableHead>
              <span className="sr-only">Open in Jira</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {list.findings.map((finding) => (
            <TicketRow key={finding.id} finding={finding} />
          ))}
        </TableBody>
      </Table>
      <TicketsTableFooter list={list} sorted={sorted} disabled={disabled} onPageChange={onPageChange} />
    </div>
  );
}
