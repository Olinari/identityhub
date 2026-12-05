import { useSuspenseQuery } from '@tanstack/react-query';
import { findingsQueries } from '../api';
import { sortBy, type FindingsView } from '../findings-view';
import { NoTicketsEmptyState } from './no-tickets-empty-state';
import { StaleListNotice } from './stale-list-notice';
import { StatusesStaleAlert } from './statuses-stale-alert';
import { TicketsTable } from './tickets-table';

export interface LoadedTicketsProps {
  projectKey: string;
  view: FindingsView;
  onViewChange: (view: FindingsView) => void;
  isNavigating: boolean;
  refreshFailed: boolean;
  onRefresh: () => void;
  onCreateTicket: (() => void) | null;
}

export function LoadedTickets({
  projectKey,
  view,
  onViewChange,
  isNavigating,
  refreshFailed,
  onRefresh,
  onCreateTicket,
}: LoadedTicketsProps) {
  // With a list already cached, a failed refetch doesn't throw: the query keeps its data and reports the error.
  const query = useSuspenseQuery(findingsQueries.list(projectKey, view));
  const list = query.data;
  const outOfDate = refreshFailed || query.isError;

  return (
    <>
      {outOfDate ? (
        <StaleListNotice
          message="Couldn't refresh."
          receivedAt={query.dataUpdatedAt}
          onRetry={refreshFailed ? onRefresh : () => void query.refetch()}
        />
      ) : null}
      {list.statusStale ? <StatusesStaleAlert reason={list.statusStaleReason} /> : null}
      {list.total === 0 ? (
        <NoTicketsEmptyState projectKey={projectKey} onCreateTicket={onCreateTicket} />
      ) : (
        <TicketsTable
          list={list}
          projectKey={projectKey}
          onSort={(field) => onViewChange(sortBy(view, field))}
          onPageChange={(page) => onViewChange({ ...view, page })}
          dimmed={isNavigating || outOfDate}
        />
      )}
    </>
  );
}
