import { useId, type ReactNode } from 'react';
import { AsyncBoundary } from '@/components/async-boundary';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { FindingsView } from '../findings-view';
import { useRefreshTickets } from '../hooks/use-refresh-tickets';
import { LoadedTickets } from './loaded-tickets';
import { RefreshTicketsButton } from './refresh-tickets-button';
import { TicketsErrorFallback } from './tickets-error-fallback';
import { TicketsTableSkeleton } from './tickets-table-skeleton';

export interface RecentTicketsProps {
  projectKey: string;
  projectLabel: ReactNode;
  view: FindingsView;
  onViewChange: (view: FindingsView) => void;
  isNavigating: boolean;
  /** null when tickets can't be created right now. */
  onCreateTicket: (() => void) | null;
}

export function RecentTickets({ projectKey, projectLabel, view, onViewChange, isNavigating, onCreateTicket }: RecentTicketsProps) {
  const titleId = useId();
  const refresh = useRefreshTickets(projectKey, view);

  return (
    <Card aria-labelledby={titleId} aria-busy={isNavigating || refresh.isPending} className="min-w-0">
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <CardTitle id={titleId} className="min-w-0 break-words">
          Recent tickets · {projectLabel}
        </CardTitle>
        <RefreshTicketsButton pending={refresh.isPending} refreshed={refresh.isSuccess} onRefresh={refresh.refresh} />
      </CardHeader>
      <CardContent className="px-2">
        {/* Page, sort and project changes are transitions: React keeps the old rows on screen instead of the skeleton. */}
        <AsyncBoundary
          resetKeys={[projectKey, view.page, view.sort, view.order, refresh.data]}
          fallback={<TicketsTableSkeleton />}
          errorFallback={({ error, retry }) => <TicketsErrorFallback projectKey={projectKey} error={error} onRetry={retry} />}
        >
          <LoadedTickets
            projectKey={projectKey}
            view={view}
            onViewChange={onViewChange}
            isNavigating={isNavigating}
            refreshFailed={refresh.isError}
            onRefresh={refresh.refresh}
            onCreateTicket={onCreateTicket}
          />
        </AsyncBoundary>
      </CardContent>
    </Card>
  );
}
