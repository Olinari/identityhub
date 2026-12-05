import { RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';

export interface RefreshTicketsButtonProps {
  pending: boolean;
  refreshed: boolean;
  onRefresh: () => void;
}

export function RefreshTicketsButton({ pending, refreshed, onRefresh }: RefreshTicketsButtonProps) {
  return (
    <>
      <Button variant="ghost" size="sm" onClick={onRefresh} disabled={pending} className="-mr-2 text-primary">
        <RefreshCw className={pending ? 'animate-spin' : undefined} aria-hidden="true" />
        {pending ? 'Refreshing…' : 'Refresh'}
      </Button>
      {/* For people who can't see the spinner stop. */}
      <span className="sr-only" aria-live="polite">
        {refreshed ? 'Ticket statuses refreshed.' : ''}
      </span>
    </>
  );
}
