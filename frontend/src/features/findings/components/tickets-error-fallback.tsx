import { useQueryClient } from '@tanstack/react-query';
import { ErrorFallback } from '@/components/error-fallback';
import { isApiError } from '@/lib/api';
import { findLatestCachedList } from '../api';
import { StaleListNotice } from './stale-list-notice';
import { TicketsTable } from './tickets-table';

export interface TicketsErrorFallbackProps {
  projectKey: string;
  error: unknown;
  onRetry: () => void;
}

/** A view that never loaded falls back to the newest list cached for the project, marked stale. */
export function TicketsErrorFallback({ projectKey, error, onRetry }: TicketsErrorFallbackProps) {
  const client = useQueryClient();
  const previous = findLatestCachedList(client, projectKey);

  if (!previous) {
    return (
      <div className="px-3">
        <ErrorFallback error={error} onRetry={onRetry} title="Couldn't load tickets" />
      </div>
    );
  }

  return (
    <>
      <StaleListNotice
        message={`Couldn't load that view${isApiError(error) ? `: ${error.message}` : '.'}`}
        receivedAt={previous.receivedAt}
        onRetry={onRetry}
      />
      {/* The rows belong to the previous view, so its sorting and paging are switched off. */}
      <TicketsTable
        list={previous.list}
        projectKey={projectKey}
        onSort={() => {}}
        onPageChange={() => {}}
        dimmed
        disabled
      />
    </>
  );
}
